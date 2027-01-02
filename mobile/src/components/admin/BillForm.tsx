import { useEffect, useRef, useState } from "react";
import { ReceiptField } from "@/components/ReceiptField";
import { Button, color, Field, Input, MonthBar, SelectField, T } from "@/components/ui";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { money } from "@/lib/timesheet";
import { uploadReceipt, type Picked } from "@/lib/uploadReceipt";

export type Bill = Database["public"]["Tables"]["vendor_bills"]["Row"] & { vendors: { name: string } | null };
const METHODS = ["Bank Transfer (Riano)", "Bank Transfer (Personal)", "PayMe", "Cash"];

// A bill belongs to a month: the database keeps the first day of it as the due date.
export const BillForm = ({ month: shown, bill, onSaved }: { month: string; bill?: Bill; onSaved: (month: string, message: string) => void }) => {
  const [vendors, setVendors] = useState<{ id: string; name: string }[] | null>(null);
  const [vendor, setVendor] = useState<string | null>(bill?.vendor_id ?? null);
  const [month, setMonth] = useState(bill ? bill.due_date.slice(0, 7) : shown);
  const [amount, setAmount] = useState(bill ? String(bill.amount) : "");
  const [method, setMethod] = useState(bill?.method || "");
  const [remarks, setRemarks] = useState(bill?.description || "");
  const [file, setFile] = useState<Picked | null>(null);
  const [errors, setErrors] = useState<{ vendor?: string; amount?: string }>({});
  const [failed, setFailed] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const uploaded = useRef<{ uri: string; path: string } | null>(null);

  const adding = !bill;
  useEffect(() => {
    if (adding) supabase.from("vendors").select("id, name").order("name").then(({ data, error }) => { setVendors(data || []); if (error) setFailed("Vendor 名單載入唔到，請關閉再開過。"); });
  }, [adding]);

  const save = async () => {
    if (busy.current) return;
    const found: typeof errors = {};
    if (!vendor) found.vendor = "請揀 Vendor";
    if (!(Number(amount) > 0)) found.amount = "請填 Amount";
    setErrors(found);
    setFailed("");
    if (Object.keys(found).length || !vendor) return;
    busy.current = true;
    setSaving(true);
    let step = "Invoice 上載唔到";
    try {
      if (file && uploaded.current?.uri !== file.uri) uploaded.current = { uri: file.uri, path: await uploadReceipt(file) };
      step = "儲存唔到";
      const row = { amount: Number(amount), method: method || null, description: remarks };
      if (bill) {
        const { error } = await supabase.from("vendor_bills").update({ ...row, due_date: month === bill.due_date.slice(0, 7) ? bill.due_date : `${month}-01` }).eq("id", bill.id);
        if (error) throw error;
      } else {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error("Not signed in");
        const { error } = await supabase.from("vendor_bills").insert({ ...row, vendor_id: vendor, due_date: `${month}-01`, invoice_path: file ? uploaded.current!.path : null, created_by: session.user.id });
        if (error) throw error;
      }
      onSaved(month, `Saved: ${bill?.vendors?.name || vendors?.find((v) => v.id === vendor)?.name || "Bill"} · ${money(Number(amount))}`);
    } catch (error) {
      console.warn("Error saving bill:", error);
      setFailed(`${step}，資料仲喺度，請檢查網絡再試。`);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  return (
    <>
      {bill ? <T size={18} bold>{bill.vendors?.name || "(No vendor)"}</T> : (
        <SelectField label="Vendor" value={vendor} placeholder={vendors ? "Select" : "Loading…"} disabled={!vendors?.length} error={errors.vendor} options={(vendors || []).map((v) => ({ value: v.id, label: v.name }))} onChange={(v) => { setVendor(v); setErrors((e) => ({ ...e, vendor: undefined })); }} />
      )}
      <Field label="Month"><MonthBar month={month} onChange={setMonth} /></Field>
      <Input label="Amount" value={amount} error={errors.amount} keyboardType="decimal-pad" placeholder="0" onChangeText={(v) => { setAmount(v); setErrors((e) => ({ ...e, amount: undefined })); }} />
      <SelectField label="Method" value={method} options={[{ value: "", label: "Not set" }, ...[...new Set([...METHODS, method])].filter(Boolean).map((m) => ({ value: m, label: m }))]} onChange={setMethod} />
      <Input label="Remarks" value={remarks} multiline onChangeText={setRemarks} />
      {!bill && <ReceiptField label="Invoice" file={file} onChange={setFile} />}
      {!!failed && <T size={15} tint={color.red}>{failed}</T>}
      <Button label={saving ? "Saving…" : "Save"} busy={saving} onPress={save} />
    </>
  );
};
