import { useCallback, useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import DeleteConfirmationDialog from "@/components/DeleteConfirmationDialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { control, Field, ListState, MonthBar, primaryButton } from "@/components/staff/fields";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { openingMonth } from "@/lib/payroll";
import { dayLabel, isoDay, money, monthLabel, plural } from "@/lib/timesheet";
import { cn } from "@/lib/utils";
import { getMonthDateRange } from "@/utils/dateUtils";
import CreateVendorBillDialog from "./CreateVendorBillDialog";

type Bill = Database["public"]["Tables"]["vendor_bills"]["Row"] & { vendors: { name: string } | null };
const METHODS = ["Bank Transfer (Riano)", "Bank Transfer (Personal)", "PayMe", "Cash"];
const day = (time: string) => dayLabel(isoDay(new Date(time)));

// A bill belongs to a month: the database keeps the first day of it as the due date.
const VendorBills = () => {
  const [month, setMonth] = useState(openingMonth);
  const [bills, setBills] = useState<Bill[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [editing, setEditing] = useState<Bill | null>(null);
  const [form, setForm] = useState({ amount: "", month: "", method: "", description: "" });
  const [deleting, setDeleting] = useState<Bill | null>(null);
  const [busy, setBusy] = useState(false);
  const acting = useRef(false); // stops the second of two quick taps
  const latest = useRef(0);

  const load = useCallback(async () => {
    const ask = ++latest.current;
    const { startDate, endDate } = getMonthDateRange(month);
    const { data, error } = await supabase.from("vendor_bills").select("*, vendors:vendor_id(name)")
      .gte("due_date", startDate).lte("due_date", endDate).order("created_at", { ascending: false });
    if (ask !== latest.current) return;
    if (error) {
      console.error("Error fetching bills:", error);
      return setState("failed");
    }
    setBills((data || []) as Bill[]);
    setState("ready");
  }, [month]);
  useEffect(() => { setState("loading"); setBills([]); load(); }, [load]);

  const run = async (work: () => PromiseLike<{ error: unknown }>, done: string) => {
    if (acting.current) return false;
    acting.current = true;
    setBusy(true);
    const { error } = await work();
    acting.current = false;
    setBusy(false);
    if (error) {
      console.error("Error saving bill:", error);
      toast.error("儲存唔到，請再試。");
      return false;
    }
    toast.success(done);
    await load();
    return true;
  };
  const setPaid = async (bill: Bill, paid: boolean) => {
    const { data: { user } } = await supabase.auth.getUser();
    const row = paid ? { status: "paid" as const, paid_at: new Date().toISOString(), paid_by: user?.id ?? null } : { status: "pending" as const, paid_at: null, paid_by: null };
    run(() => supabase.from("vendor_bills").update(row).eq("id", bill.id), paid ? "Marked as paid" : "Marked as not paid");
  };
  const startEdit = (bill: Bill) => {
    setForm({ amount: String(bill.amount), month: bill.due_date.slice(0, 7), method: bill.method || "", description: bill.description || "" });
    setEditing(bill);
  };
  const save = async () => {
    if (!editing) return;
    if (!(Number(form.amount) > 0) || !form.month) return toast.error("請填 Amount 同 Month");
    const row = { amount: Number(form.amount), due_date: form.month === editing.due_date.slice(0, 7) ? editing.due_date : `${form.month}-01`, method: form.method || null, description: form.description };
    if (await run(() => supabase.from("vendor_bills").update(row).eq("id", editing.id), "Saved")) setEditing(null);
  };

  const sum = bills.reduce((n, b) => n + Number(b.amount || 0), 0);
  const paid = bills.filter((b) => b.status === "paid").length;

  return (
    <div className="space-y-5">
      <MonthBar month={month} onChange={setMonth} summary={state !== "ready" ? " " : bills.length ? `${plural(bills.length, "bill")} · ${money(sum)} · ${paid} paid` : "$0"} />
      <CreateVendorBillDialog key={month} month={month} onBillCreated={load} />
      {state !== "ready" || !bills.length ? (
        <ListState failed={state === "failed"} loading={state === "loading"} empty="呢個月未有 bill。" onRetry={() => { setState("loading"); load(); }} />
      ) : (
        <ul className="space-y-2">
          {bills.map((bill) => (
            <li key={bill.id} className="rounded-xl border bg-card px-4 pb-1 pt-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words font-medium">{bill.vendors?.name || "(No vendor)"}</p>
                  {bill.description && <p className="whitespace-pre-line break-words text-sm">{bill.description}</p>}
                  <p className="text-sm text-muted-foreground">{[bill.method, `Added ${day(bill.created_at)}`].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-lg font-medium">{money(bill.amount)}</p>
                  {bill.status === "paid" && <p className="text-sm text-[#1b3a6b]">Paid{bill.paid_at ? ` ${day(bill.paid_at)}` : ""}</p>}
                </div>
              </div>
              <div className="-mx-2 flex flex-wrap items-center">
                <button type="button" aria-pressed={bill.status === "paid"} disabled={busy} onClick={() => setPaid(bill, bill.status !== "paid")}
                  className={cn("flex h-11 items-center gap-1 px-3 text-sm text-[#1b3a6b]", bill.status !== "paid" && "font-medium")}>
                  {bill.status === "paid" ? "Undo paid" : <><Check className="h-4 w-4" /> Mark paid</>}
                </button>
                {bill.invoice_path && (
                  <a href={supabase.storage.from("receipts").getPublicUrl(bill.invoice_path).data.publicUrl} target="_blank" rel="noopener noreferrer" className="flex h-11 items-center px-3 text-sm text-[#1b3a6b] underline underline-offset-4">Invoice</a>
                )}
                <button type="button" className="ml-auto h-11 px-3 text-sm text-[#1b3a6b]" onClick={() => startEdit(bill)}>Edit</button>
                <button type="button" className="h-11 px-3 text-sm text-red-700" onClick={() => setDeleting(bill)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!editing} onOpenChange={(isOpen) => { if (!isOpen) setEditing(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit bill{editing?.vendors?.name ? `: ${editing.vendors.name}` : ""}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <Field id="bill-amount" label="Amount"><Input id="bill-amount" type="number" inputMode="decimal" min="0" step="any" value={form.amount} className={control} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
            <Field id="bill-month" label="Month"><Input id="bill-month" type="month" value={form.month} className={control} onChange={(e) => setForm({ ...form, month: e.target.value })} /></Field>
            <Field id="bill-method" label="Method">
              <select id="bill-method" value={form.method} className={control} onChange={(e) => setForm({ ...form, method: e.target.value })}>
                <option value="">Not set</option>
                {[...new Set([...METHODS, form.method])].filter(Boolean).map((m) => <option key={m}>{m}</option>)}
              </select>
            </Field>
            <Field id="bill-remarks" label="Remarks"><textarea id="bill-remarks" rows={3} value={form.description} className={cn(control, "h-auto py-2")} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <Button className={primaryButton} disabled={busy} onClick={save}>Save</Button>
          </div>
        </DialogContent>
      </Dialog>
      <DeleteConfirmationDialog
        open={!!deleting}
        onOpenChange={(isOpen) => { if (!isOpen) setDeleting(null); }}
        onConfirm={() => { const bill = deleting; setDeleting(null); if (bill) run(() => supabase.from("vendor_bills").delete().eq("id", bill.id), "Deleted"); }}
        title="Delete 呢張 bill？"
        description={deleting ? `${deleting.vendors?.name || ""} · ${monthLabel(deleting.due_date.slice(0, 7))} · ${money(deleting.amount)}。刪咗攞唔返。` : ""}
      />
    </div>
  );
};

export default VendorBills;
