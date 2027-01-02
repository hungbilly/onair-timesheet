import { useRef, useState } from "react";
import { View } from "react-native";
import { ReceiptField } from "@/components/ReceiptField";
import { Button, Chips, color, DateField, Input, T } from "@/components/ui";
import { supabase } from "@/integrations/supabase/client";
import { dayLabel, money, today, usualWords } from "@/lib/timesheet";
import { uploadReceipt, type Picked } from "@/lib/uploadReceipt";
import type { ExpenseEntry } from "@/types";

type Errors = Partial<Record<"amount" | "description" | "date", string>>;
interface ExpenseFormProps {
  userId: string;
  recent: ExpenseEntry[];
  expense?: ExpenseEntry; // set when changing a saved expense
  onSaved: (day: string, message: string, keepOpen: boolean) => void;
}

export const ExpenseForm = ({ userId, recent, expense, onSaved }: ExpenseFormProps) => {
  const [file, setFile] = useState<Picked | null>(null);
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const [description, setDescription] = useState(expense?.description || "");
  const [date, setDate] = useState(expense?.date || today());
  const [errors, setErrors] = useState<Errors>({});
  const [failed, setFailed] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = useRef(false); // stops the second of two quick taps, before the button is redrawn
  const uploaded = useRef<{ uri: string; path: string } | null>(null); // so that trying again does not upload the same photo twice
  const words = expense ? [] : usualWords(recent.map((e) => e.description));

  const clear = (name: keyof Errors) => { setErrors((e) => ({ ...e, [name]: undefined })); setFailed(""); setMessage(""); };
  const save = async (keepOpen: boolean) => {
    if (busy.current) return;
    const found: Errors = {};
    if (!(Number(amount) > 0)) found.amount = "請填 Amount";
    if (!description.trim()) found.description = "請填 Description";
    if (!date) found.date = "請揀 Date";
    setErrors(found);
    setFailed("");
    setMessage("");
    if (Object.keys(found).length) return setFailed(Object.values(found).join("、"));
    busy.current = true;
    setSaving(true);
    let step = "Receipt 上載唔到";
    try {
      if (file && uploaded.current?.uri !== file.uri) uploaded.current = { uri: file.uri, path: await uploadReceipt(file) };
      const path = file ? uploaded.current!.path : expense?.receipt_path || null;
      step = "儲存唔到";
      const row = { date, description: description.trim(), amount: Number(amount), receipt_path: path };
      const table = supabase.from("expenses");
      const { error } = expense ? await table.update(row).eq("id", expense.id) : await table.insert({ user_id: userId, ...row });
      if (error) throw error;
      // Only after the new receipt is safely saved.
      if (file && expense?.receipt_path) await supabase.storage.from("receipts").remove([expense.receipt_path]);
      const done = `Saved: ${dayLabel(date)} · ${money(Number(amount))}`;
      if (keepOpen) {
        setFile(null);
        uploaded.current = null;
        setAmount("");
        setDescription("");
        setMessage(done);
      }
      onSaved(date, done, keepOpen);
    } catch (error) {
      console.warn("Error saving expense:", error);
      setFailed(`${step}，資料仲喺度，請檢查網絡再試。`);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  return (
    <>
      <ReceiptField label="Receipt" file={file} saved={!!expense?.receipt_path} onChange={(f) => { setFile(f); setMessage(""); }} />
      <Input label="Amount" value={amount} error={errors.amount} keyboardType="decimal-pad" placeholder="0" onChangeText={(v) => { setAmount(v); clear("amount"); }} />
      <Input label="Description" value={description} error={errors.description} autoCorrect={false} placeholder="e.g. Taxi to JW Marriott" onChangeText={(v) => { setDescription(v); clear("description"); }} />
      <Chips label="Usual" items={words.map((w) => ({ key: w, title: w, on: w === description }))} onPick={(i) => { setDescription(words[i]); clear("description"); }} />
      <DateField value={date} error={errors.date} onChange={(d) => { setDate(d); clear("date"); }} />
      {!!failed && <T size={15} tint={color.red} accessibilityLiveRegion="assertive">{failed}</T>}
      {!!message && <T size={15} bold tint={color.navy} accessibilityLiveRegion="polite">{message}</T>}
      <View style={{ gap: 10 }}>
        <Button label={saving ? (file ? "Uploading receipt…" : "Saving…") : "Save"} busy={saving} onPress={() => save(false)} />
        {!expense && <Button kind="outline" label="Save & add another" disabled={saving} onPress={() => save(true)} />}
      </View>
    </>
  );
};
