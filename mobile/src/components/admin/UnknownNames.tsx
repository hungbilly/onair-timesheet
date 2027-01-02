import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import { useToast } from "@/components/toast";
import { Fold, s, SelectField, T } from "@/components/ui";
import { supabase } from "@/integrations/supabase/client";
import type { Person } from "@/lib/payroll";
import { dayLabel } from "@/lib/timesheet";

type Unknown = { event_key: string; date: string; title: string; word: string };
const NOBODY = "nobody";

// Assistant lines in the calendar with a name the system does not know. Only an admin can read these.
export const UnknownNames = ({ people, tick }: { people: Person[]; tick: number }) => {
  const toast = useToast();
  const [list, setList] = useState<Unknown[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [unknown, known] = await Promise.all([
      supabase.from("calendar_unknowns").select("event_key,date,title,word").order("date", { ascending: false }),
      supabase.from("calendar_phrases").select("phrase"),
    ]);
    // A name just given stays out of the list until the calendar is read again.
    const names = new Set((known.data || []).map((p) => p.phrase.toLowerCase()));
    setList((unknown.data || []).filter((u) => !names.has(u.word.toLowerCase())));
  }, []);
  useEffect(() => { load(); }, [load, tick]);

  const settle = async (word: string, value: string) => {
    if (busy) return;
    setBusy(true);
    const { error } = await supabase.from("calendar_phrases").insert({ phrase: word, user_id: value === NOBODY ? null : value });
    setBusy(false);
    if (error) return toast("儲存唔到，請再試。", { failed: true });
    toast(value === NOBODY ? `唔會再提「${word}」` : `「${word}」= ${people.find((p) => p.id === value)?.full_name}。大約半個鐘內會出建議。`);
    load();
  };

  if (!list.length) return null;
  const words = [...new Set(list.map((u) => u.word))];
  return (
    <Fold tone="amber" title={`Calendar 有 ${words.length} 個 assistant 名認唔到`} note="可能係新同事，或者打錯名">
      {words.map((word) => (
        <View key={word || "-"} style={[s.row, { gap: 8, paddingVertical: 12 }]}>
          {list.filter((u) => u.word === word).slice(0, 5).map((u) => <T key={u.event_key} size={15}>{dayLabel(u.date)} · {u.title}</T>)}
          {word ? (
            <SelectField label={word} value={null} placeholder="係邊位同事？" disabled={busy} onChange={(v: string) => settle(word, v)}
              options={[{ value: NOBODY, label: "唔係同事，唔使再提" }, ...people.map((p) => ({ value: p.id, label: p.full_name }))]} />
          ) : <T size={15}>冇寫邊位同事，請喺 calendar 加返個名。</T>}
        </View>
      ))}
    </Fold>
  );
};
