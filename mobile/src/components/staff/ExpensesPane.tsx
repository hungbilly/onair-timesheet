import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import type { Refresh } from "@/components/page";
import { useToast } from "@/components/toast";
import { Button, color, confirm, ListState, MonthBar, Notice, s, Sheet, Small, T, TextButton } from "@/components/ui";
import { supabase } from "@/integrations/supabase/client";
import { isLate } from "@/lib/payroll";
import { dayLabel, daysAgo, money, plural, today } from "@/lib/timesheet";
import { receiptUrl } from "@/lib/uploadReceipt";
import type { ExpenseEntry } from "@/types";
import { getMonthDateRange } from "@/utils/dateUtils";
import { ExpenseForm } from "./ExpenseForm";
import { EntryCard, SectionHead, type Review } from "./review";

export const ExpensesPane = ({ userId, review, refresh }: { userId: string; review?: Review; refresh: Refresh }) => {
  const toast = useToast();
  const [ownMonth, setOwnMonth] = useState(today().slice(0, 7));
  const month = review?.month ?? ownMonth;
  const setMonth = review?.onMonth ?? setOwnMonth;
  const [expenses, setExpenses] = useState<ExpenseEntry[]>([]);
  const [recent, setRecent] = useState<ExpenseEntry[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [open, setOpen] = useState<{ expense?: ExpenseEntry } | null>(null);
  const latest = useRef(0); // a slow answer for a month already left behind is ignored
  const { tick, done } = refresh;

  const load = useCallback(async () => {
    const ask = ++latest.current;
    const { startDate, endDate } = getMonthDateRange(month);
    const { data, error } = await supabase.from("expenses").select("*").eq("user_id", userId)
      .gte("date", startDate).lte("date", endDate).order("date", { ascending: false }).order("created_at", { ascending: false });
    if (ask !== latest.current) return;
    done();
    if (error) return setState("failed");
    setExpenses((data || []) as ExpenseEntry[]);
    setState("ready");
  }, [month, userId, done]);

  // The last four months, only to suggest the usual descriptions.
  const loadRecent = useCallback(async () => {
    const { data } = await supabase.from("expenses").select("*").eq("user_id", userId)
      .gte("date", daysAgo(120)).order("created_at", { ascending: false }).limit(200);
    if (data) setRecent(data as ExpenseEntry[]);
  }, [userId]);

  useEffect(() => { setState("loading"); setExpenses([]); }, [month, userId]);
  useEffect(() => { load(); }, [load, tick]);
  useEffect(() => { loadRecent(); }, [loadRecent]);

  const saved = (day: string, message: string, keepOpen: boolean) => {
    if (!keepOpen) { setOpen(null); toast(message); }
    loadRecent();
    review?.onChanged();
    if (day.slice(0, 7) === month) load();
    else setMonth(day.slice(0, 7));
  };
  const remove = (expense: ExpenseEntry) => confirm("Delete 呢筆 expense？", `${dayLabel(expense.date)} ${expense.description}，${money(expense.amount)}。刪咗攞唔返。`, "Delete", async () => {
    const { error } = await supabase.from("expenses").delete().eq("id", expense.id);
    if (error) return toast("刪除唔到，請再試。", { failed: true });
    if (expense.receipt_path) await supabase.storage.from("receipts").remove([expense.receipt_path]);
    toast("Deleted");
    review?.onChanged();
    load();
    loadRecent();
  });

  const total = expenses.reduce((n, e) => n + Number(e.amount || 0), 0);
  const missing = expenses.filter((e) => !e.receipt_path).length;
  const summary = state !== "ready" ? " " : [money(total), plural(expenses.length, "expense"), missing && `${missing} without receipt`].filter(Boolean).join(" · ");

  return (
    <View style={{ gap: 16 }}>
      {review ? <SectionHead title="Expense" summary={summary} onAdd={() => setOpen({})} /> : (
        <>
          <Button icon="add" label="Add expense" onPress={() => setOpen({})} />
          <MonthBar month={month} summary={summary} onChange={setMonth} />
        </>
      )}
      {state !== "ready" || !expenses.length ? (
        <ListState failed={state === "failed"} loading={state === "loading"} empty="呢個月未有 expense。" onRetry={() => { setState("loading"); load(); }} />
      ) : expenses.map((expense) => (
        <EntryCard key={expense.id}
          top={
            <View style={[s.between, { alignItems: "flex-start" }]}>
              <View style={{ flexShrink: 1, gap: 2 }}>
                <Small>{dayLabel(expense.date)}</Small>
                <T bold>{expense.description}</T>
                {review && isLate(expense.created_at, review.approvedAt) && <Notice>Approve 之後先入</Notice>}
              </View>
              <T size={18} bold>{money(expense.amount)}</T>
            </View>
          }
          actions={
            <>
              {expense.receipt_path
                ? <TextButton label="View receipt" onPress={() => WebBrowser.openBrowserAsync(receiptUrl(expense.receipt_path!))} />
                : <View style={{ paddingHorizontal: 10 }}><Notice>No receipt</Notice></View>}
              <View style={{ flex: 1 }} />
              <TextButton label="Edit" onPress={() => setOpen({ expense })} />
              <TextButton label="Delete" tint={color.red} onPress={() => remove(expense)} />
            </>
          }
        />
      ))}
      <Sheet open={!!open} title={open?.expense ? "Edit expense" : "Add expense"} onClose={() => setOpen(null)}>
        {open && <ExpenseForm userId={userId} recent={recent} expense={open.expense} onSaved={saved} />}
      </Sheet>
    </View>
  );
};
