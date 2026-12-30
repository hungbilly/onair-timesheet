import { useCallback, useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import DeleteConfirmationDialog from "@/components/DeleteConfirmationDialog";
import { supabase } from "@/integrations/supabase/client";
import type { ExpenseEntry } from "@/types";
import { getMonthDateRange } from "@/utils/dateUtils";
import { dayLabel, daysAgo, money, plural, today } from "@/lib/timesheet";
import { ExpenseEntryForm } from "./ExpenseEntryForm";
import { isLate } from "@/lib/payroll";
import { ListState, MonthBar, Notice, primaryButton, SectionHead, type Review } from "./fields";

export const ExpensesTab = ({ userId, review }: { userId: string; review?: Review }) => {
  const [ownMonth, setOwnMonth] = useState(today().slice(0, 7));
  const month = review?.month ?? ownMonth;
  const setMonth = review?.onMonth ?? setOwnMonth;
  const [expenses, setExpenses] = useState<ExpenseEntry[]>([]);
  const [recent, setRecent] = useState<ExpenseEntry[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ExpenseEntry | null>(null);
  const latest = useRef(0); // a slow answer for a month already left behind is ignored

  const load = useCallback(async () => {
    const ask = ++latest.current;
    const { startDate, endDate } = getMonthDateRange(month);
    const { data, error } = await supabase.from("expenses").select("*").eq("user_id", userId)
      .gte("date", startDate).lte("date", endDate).order("date", { ascending: false }).order("created_at", { ascending: false });
    if (ask !== latest.current) return;
    if (error) {
      console.error("Error fetching expenses:", error);
      return setState("failed");
    }
    setExpenses(data || []);
    setState("ready");
  }, [month, userId]);

  // The last four months, only to suggest the usual descriptions.
  const loadRecent = useCallback(async () => {
    const { data } = await supabase.from("expenses").select("*").eq("user_id", userId)
      .gte("date", daysAgo(120)).order("created_at", { ascending: false }).limit(200);
    setRecent(data || []);
  }, [userId]);

  useEffect(() => {
    setState("loading");
    setExpenses([]);
    load();
  }, [load]);
  useEffect(() => { loadRecent(); }, [loadRecent]);

  const saved = (day: string, keepOpen: boolean) => {
    if (!keepOpen) { setAdding(false); setEditing(null); }
    loadRecent();
    review?.onChanged();
    if (day.slice(0, 7) === month) load();
    else setMonth(day.slice(0, 7));
  };
  const remove = async () => {
    if (!deleting) return;
    const { error } = await supabase.from("expenses").delete().eq("id", deleting.id);
    if (!error && deleting.receipt_path) await supabase.storage.from("receipts").remove([deleting.receipt_path]);
    setDeleting(null);
    if (error) return toast.error("刪除唔到，請再試。");
    toast.success("Deleted");
    review?.onChanged();
    load();
    loadRecent();
  };

  const total = expenses.reduce((n, e) => n + Number(e.amount || 0), 0);
  const missing = expenses.filter((e) => !e.receipt_path).length;
  const summary = [money(total), plural(expenses.length, "expense"), missing && `${missing} without receipt`].filter(Boolean).join(" · ");

  return (
    <div className="space-y-5">
      {adding ? (
        <ExpenseEntryForm userId={userId} recent={recent} onSaved={saved} onCancel={() => setAdding(false)} />
      ) : review ? (
        <SectionHead title="Expense" summary={state === "ready" ? summary : " "}
          action={<Button variant="outline" className="h-11" onClick={() => { setAdding(true); setEditing(null); }}><Plus /> Add</Button>} />
      ) : (
        <Button className={primaryButton} onClick={() => { setAdding(true); setEditing(null); }}>
          <Plus /> Add expense
        </Button>
      )}

      <section className="space-y-2">
        {!review && <MonthBar month={month} summary={state === "ready" ? summary : " "} onChange={(m) => { setMonth(m); setEditing(null); }} />}
        {state !== "ready" || !expenses.length ? (
          <ListState failed={state === "failed"} loading={state === "loading"} empty="呢個月未有 expense。" onRetry={() => { setState("loading"); load(); }} />
        ) : (
          <ul className="space-y-2">
            {expenses.map((expense) => editing === expense.id ? (
              <li key={expense.id}><ExpenseEntryForm userId={userId} recent={recent} expense={expense} onSaved={saved} onCancel={() => setEditing(null)} /></li>
            ) : (
              <li key={expense.id} className="rounded-xl border bg-card px-4 pb-1 pt-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">{dayLabel(expense.date)}</p>
                    <p className="break-words font-medium">{expense.description}</p>
                    {review && isLate(expense.created_at, review.approvedAt) && <Notice>Approve 之後先入</Notice>}
                  </div>
                  <p className="shrink-0 text-lg font-medium">{money(expense.amount)}</p>
                </div>
                <div className="-mx-2 flex items-center">
                  {expense.receipt_path ? (
                    <a href={supabase.storage.from("receipts").getPublicUrl(expense.receipt_path).data.publicUrl} target="_blank" rel="noopener noreferrer" className="flex h-11 items-center px-3 text-sm text-[#1b3a6b] underline underline-offset-4">View receipt</a>
                  ) : <span className="px-3 text-sm text-amber-800">No receipt</span>}
                  <button type="button" className="ml-auto h-11 px-3 text-sm text-[#1b3a6b]" onClick={() => { setEditing(expense.id); setAdding(false); }}>Edit</button>
                  <button type="button" className="h-11 px-3 text-sm text-red-700" onClick={() => setDeleting(expense)}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <DeleteConfirmationDialog
        open={!!deleting}
        onOpenChange={(open) => { if (!open) setDeleting(null); }}
        onConfirm={remove}
        title="Delete 呢筆 expense？"
        description={deleting ? `${dayLabel(deleting.date)} ${deleting.description}，${money(deleting.amount)}。刪咗攞唔返。` : ""}
        cancelText="Cancel"
        confirmText="Delete"
      />
    </div>
  );
};
