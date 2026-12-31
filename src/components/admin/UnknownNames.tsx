import { useCallback, useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Person } from "@/lib/payroll";
import { dayLabel } from "@/lib/timesheet";
import { cn } from "@/lib/utils";

type Unknown = { event_key: string; date: string; title: string; word: string };
const NOBODY = "nobody";

// Assistant lines in the calendar with a name the system does not know. Only an admin can read these.
const UnknownNames = ({ people }: { people: Person[] }) => {
  const [list, setList] = useState<Unknown[]>([]);
  const [show, setShow] = useState(false);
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
  useEffect(() => { load(); }, [load]);

  const settle = async (word: string, value: string) => {
    if (!value || busy) return;
    setBusy(true);
    const { error } = await supabase.from("calendar_phrases").insert({ phrase: word, user_id: value === NOBODY ? null : value });
    setBusy(false);
    if (error) return toast.error("儲存唔到，請再試。");
    toast.success(value === NOBODY ? `唔會再提「${word}」` : `「${word}」= ${people.find((p) => p.id === value)?.full_name}。大約半個鐘內會出建議。`);
    load();
  };

  if (!list.length) return null;
  const words = [...new Set(list.map((u) => u.word))];
  return (
    <section className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2">
      <button type="button" aria-expanded={show} onClick={() => setShow(!show)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
        <span><strong className="font-medium">Calendar 有 {words.length} 個 assistant 名認唔到</strong><span className="block text-sm text-muted-foreground">可能係新同事，或者打錯名</span></span>
        <ChevronRight className={cn("h-5 w-5 shrink-0 transition-transform", show && "rotate-90")} />
      </button>
      {show && (
        <ul className="mt-1 divide-y divide-amber-200 border-t border-amber-200">
          {words.map((word) => (
            <li key={word || "-"} className="space-y-2 py-3">
              {list.filter((u) => u.word === word).slice(0, 5).map((u) => (
                <p key={u.event_key} className="break-words text-sm"><span className="text-muted-foreground">{dayLabel(u.date)}</span> · {u.title}</p>
              ))}
              {word ? (
                <label className="flex items-center gap-3">
                  <span className="min-w-0 break-words font-medium">{word}</span>
                  <select value="" disabled={busy} onChange={(e) => settle(word, e.target.value)} className="h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-base">
                    <option value="">係邊位同事？</option>
                    <option value={NOBODY}>唔係同事，唔使再提</option>
                    {people.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
                  </select>
                </label>
              ) : <p className="text-sm">冇寫邊位同事，請喺 calendar 加返個名。</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default UnknownNames;
