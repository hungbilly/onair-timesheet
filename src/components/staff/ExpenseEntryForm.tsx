import { useEffect, useRef, useState } from "react";
import { Camera, FileText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { uploadReceipt } from "@/lib/uploadReceipt";
import { dayLabel, money, today, usualWords } from "@/lib/timesheet";
import type { ExpenseEntry } from "@/types";
import { Chips, control, DateField, Field, primaryButton } from "./fields";

type Errors = Partial<Record<"amount" | "description" | "date", string>>;

interface ExpenseEntryFormProps {
  userId: string;
  recent: ExpenseEntry[];
  expense?: ExpenseEntry; // set when changing a saved expense
  onSaved: (day: string, keepOpen: boolean) => void;
  onCancel: () => void;
}

export const ExpenseEntryForm = ({ userId, recent, expense, onSaved, onCancel }: ExpenseEntryFormProps) => {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const [description, setDescription] = useState(expense?.description || "");
  const [date, setDate] = useState(expense?.date || today());
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const busy = useRef(false); // stops the second of two quick taps, before the button is redrawn
  const picker = useRef<HTMLInputElement>(null);
  const words = expense ? [] : usualWords(recent.map((e) => e.description));

  useEffect(() => {
    if (!file || file.type === "application/pdf") return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const clear = (name: keyof Errors) => setErrors((e) => ({ ...e, [name]: undefined }));
  const save = async (keepOpen: boolean) => {
    if (busy.current) return;
    const found: Errors = {};
    if (!(Number(amount) > 0)) found.amount = "請填 Amount";
    if (!description.trim()) found.description = "請填 Description";
    if (!date) found.date = "請揀 Date";
    setErrors(found);
    if (Object.keys(found).length) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    busy.current = true;
    setSaving(true);
    let step = "Receipt 上載唔到";
    try {
      const path = file ? await uploadReceipt(file) : expense?.receipt_path || null;
      step = "儲存唔到";
      const row = { date, description: description.trim(), amount: Number(amount), receipt_path: path };
      const table = supabase.from("expenses");
      const { error } = expense ? await table.update(row).eq("id", expense.id) : await table.insert({ user_id: userId, ...row });
      if (error) throw error;
      // Only after the new receipt is safely saved.
      if (file && expense?.receipt_path) await supabase.storage.from("receipts").remove([expense.receipt_path]);
      toast.success(`Saved: ${dayLabel(date)} · ${money(Number(amount))}`);
      if (keepOpen) {
        setFile(null);
        setAmount("");
        setDescription("");
        if (picker.current) picker.current.value = "";
      }
      onSaved(date, keepOpen);
    } catch (error) {
      console.error("Error saving expense:", error);
      toast.error(`${step}，資料仲喺度，請檢查網絡再試。`, { duration: 8000 });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  const invalid = (name: keyof Errors, id: string) => ({ id, "aria-invalid": !!errors[name], "aria-describedby": id + "-error" });

  return (
    <form ref={form} noValidate onSubmit={(e) => { e.preventDefault(); save(false); }} className="space-y-4 rounded-xl border bg-card p-4">
      <h2 className="text-lg font-medium">{expense ? "Edit expense" : "Add expense"}</h2>

      <div className="relative">
        <input ref={picker} id="receipt" type="file" accept="image/*,.pdf" className="peer sr-only" onChange={(e) => { if (e.target.files?.[0]) setFile(e.target.files[0]); }} />
        <label htmlFor="receipt" className="flex min-h-24 cursor-pointer items-center justify-center gap-3 rounded-md border border-dashed border-[#1b3a6b]/50 bg-[#eaf0f9] p-3 text-[#1b3a6b] peer-focus-visible:ring-2 peer-focus-visible:ring-[#1b3a6b]">
          {file ? (
            <>
              {preview ? <img src={preview} alt="" className="h-20 w-20 rounded object-cover" onError={() => setPreview(null)} /> : <FileText className="h-8 w-8 shrink-0" />}
              <span className="min-w-0"><span className="block truncate text-sm">{file.name}</span><span className="text-sm underline">Change</span></span>
            </>
          ) : (
            <><Camera className="h-6 w-6" /><span className="text-base font-medium">{expense?.receipt_path ? "已有 receipt，撳呢度換過張" : "影 receipt 或者揀相"}</span></>
          )}
        </label>
      </div>

      <Field id="amount" label="Amount" error={errors.amount}>
        <Input {...invalid("amount", "amount")} type="number" inputMode="decimal" min="0" step="any" value={amount} placeholder="0" className={control} onChange={(e) => { setAmount(e.target.value); clear("amount"); }} />
      </Field>
      <Field id="purpose" label="Description" error={errors.description}>
        <Input {...invalid("description", "purpose")} value={description} autoComplete="off" placeholder="e.g. Taxi to JW Marriott" className={control} onChange={(e) => { setDescription(e.target.value); clear("description"); }} />
      </Field>
      <Chips label="Usual" items={words.map((w) => ({ key: w, title: w, on: w === description }))} onPick={(i) => { setDescription(words[i]); clear("description"); }} />
      <DateField id="expense-date" value={date} error={errors.date} onChange={(d) => { setDate(d); clear("date"); }} />

      <div className="space-y-2">
        <Button type="submit" disabled={saving} className={primaryButton}>{saving ? (file ? "Uploading receipt…" : "Saving…") : "Save"}</Button>
        {!expense && <Button type="button" variant="outline" disabled={saving} className="h-12 w-full text-base" onClick={() => save(true)}>Save & add another</Button>}
        <Button type="button" variant="ghost" disabled={saving} className="h-12 w-full text-base" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
};
