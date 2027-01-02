import * as WebBrowser from "expo-web-browser";
import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { BillForm, type Bill } from "@/components/admin/BillForm";
import { Page, useRefresh } from "@/components/page";
import { EntryCard } from "@/components/staff/review";
import { useToast } from "@/components/toast";
import { Button, color, confirm, ListState, MonthBar, s, Sheet, Small, T, TextButton } from "@/components/ui";
import { supabase } from "@/integrations/supabase/client";
import { openingMonth } from "@/lib/payroll";
import { useMe } from "@/lib/session";
import { dayLabel, isoDay, money, monthLabel, plural } from "@/lib/timesheet";
import { receiptUrl } from "@/lib/uploadReceipt";
import { getMonthDateRange } from "@/utils/dateUtils";

const day = (time: string) => dayLabel(isoDay(new Date(time)));

const Bills = () => {
  const me = useMe();
  const toast = useToast();
  const refresh = useRefresh();
  const { tick, done } = refresh;
  const [month, setMonth] = useState(openingMonth);
  const [bills, setBills] = useState<Bill[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [open, setOpen] = useState<{ bill?: Bill } | null>(null);
  const [busy, setBusy] = useState(false);
  const acting = useRef(false); // stops the second of two quick taps
  const latest = useRef(0);

  const load = useCallback(async () => {
    const ask = ++latest.current;
    const { startDate, endDate } = getMonthDateRange(month);
    const { data, error } = await supabase.from("vendor_bills").select("*, vendors:vendor_id(name)")
      .gte("due_date", startDate).lte("due_date", endDate).order("created_at", { ascending: false });
    if (ask !== latest.current) return;
    done();
    if (error) return setState("failed");
    setBills((data || []) as unknown as Bill[]);
    setState("ready");
  }, [month, done]);
  useEffect(() => { setState("loading"); setBills([]); }, [month]);
  useEffect(() => { load(); }, [load, tick]);

  const run = async (work: () => PromiseLike<{ error: unknown }>, message: string) => {
    if (acting.current) return;
    acting.current = true;
    setBusy(true);
    const { error } = await work();
    acting.current = false;
    setBusy(false);
    if (error) return toast("儲存唔到，請再試。", { failed: true });
    toast(message);
    load();
  };
  const setPaid = (bill: Bill, paid: boolean) => {
    const row = paid ? { status: "paid" as const, paid_at: new Date().toISOString(), paid_by: me?.id ?? null } : { status: "pending" as const, paid_at: null, paid_by: null };
    run(() => supabase.from("vendor_bills").update(row).eq("id", bill.id), paid ? "Marked as paid" : "Marked as not paid");
  };
  const remove = (bill: Bill) => confirm("Delete 呢張 bill？", `${bill.vendors?.name || ""} · ${monthLabel(bill.due_date.slice(0, 7))} · ${money(bill.amount)}。刪咗攞唔返。`, "Delete",
    () => run(() => supabase.from("vendor_bills").delete().eq("id", bill.id), "Deleted"));

  const sum = bills.reduce((n, b) => n + Number(b.amount || 0), 0);
  const paid = bills.filter((b) => b.status === "paid").length;
  return (
    <Page title="Bills" refresh={refresh}>
      <Button icon="add" label="Add bill" onPress={() => setOpen({})} />
      <MonthBar month={month} onChange={setMonth} summary={state !== "ready" ? " " : bills.length ? `${plural(bills.length, "bill")} · ${money(sum)} · ${paid} paid` : "$0"} />
      {state !== "ready" || !bills.length ? (
        <ListState failed={state === "failed"} loading={state === "loading"} empty="呢個月未有 bill。" onRetry={() => { setState("loading"); load(); }} />
      ) : bills.map((bill) => (
        <EntryCard key={bill.id}
          top={
            <View style={[s.between, { alignItems: "flex-start" }]}>
              <View style={{ flexShrink: 1, gap: 2 }}>
                <T bold>{bill.vendors?.name || "(No vendor)"}</T>
                {!!bill.description && <T size={15}>{bill.description}</T>}
                <Small>{[bill.method, `Added ${day(bill.created_at)}`].filter(Boolean).join(" · ")}</Small>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <T size={18} bold>{money(bill.amount)}</T>
                {bill.status === "paid" && <T size={14} tint={color.navy}>Paid{bill.paid_at ? ` ${day(bill.paid_at)}` : ""}</T>}
              </View>
            </View>
          }
          actions={
            <>
              <TextButton label={bill.status === "paid" ? "Undo paid" : "Mark paid"} disabled={busy} onPress={() => setPaid(bill, bill.status !== "paid")} />
              {!!bill.invoice_path && <TextButton label="Invoice" onPress={() => WebBrowser.openBrowserAsync(receiptUrl(bill.invoice_path!))} />}
              <View style={{ flex: 1 }} />
              <TextButton label="Edit" onPress={() => setOpen({ bill })} />
              <TextButton label="Delete" tint={color.red} onPress={() => remove(bill)} />
            </>
          }
        />
      ))}
      <Sheet open={!!open} title={open?.bill ? "Edit bill" : "Add bill"} onClose={() => setOpen(null)}>
        {open && <BillForm month={month} bill={open.bill} onSaved={(saved, message) => { setOpen(null); toast(message); if (saved === month) load(); else setMonth(saved); }} />}
      </Sheet>
    </Page>
  );
};
export default Bills;
