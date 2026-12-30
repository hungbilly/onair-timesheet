import { useState } from "react";
import { Button } from "@/components/ui/button";
import { dayLabel } from "@/lib/timesheet";
import type { Suggestion } from "@/lib/suggestions";

const FEW = 4;

// Jobs from the calendar with nothing entered yet. Nothing here counts as pay until the person saves it.
export const JobSuggestions = ({ list, onAdd, onAway }: { list: Suggestion[]; onAdd: (s: Suggestion) => void; onAway: (s: Suggestion) => void }) => {
  const [all, setAll] = useState(false);
  if (!list.length) return null;
  const shown = all ? list : list.slice(0, FEW);
  return (
    <section aria-label="Jobs to confirm" className="rounded-xl border border-[#1b3a6b]/30 bg-[#eaf0f9] px-4 py-3">
      <h3 className="font-medium text-[#1b3a6b]">Calendar 有 {list.length} 份工未入數</h3>
      <ul className="mt-1 divide-y divide-[#1b3a6b]/15">
        {shown.map((s) => (
          <li key={s.event_key} className="py-2">
            <p className="text-sm text-muted-foreground">{dayLabel(s.date)}{s.note && ` · ${s.note}`}</p>
            <div className="flex items-center justify-between gap-2">
              <p className="min-w-0 break-words font-medium">{s.title}</p>
              <div className="flex shrink-0 items-center">
                <button type="button" className="h-11 px-2 text-sm text-muted-foreground" onClick={() => onAway(s)}>冇開工</button>
                <Button className="h-11 bg-[#1b3a6b] text-white hover:bg-[#1b3a6b]/90" onClick={() => onAdd(s)}>Add</Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {list.length > FEW && <button type="button" className="h-11 text-sm text-[#1b3a6b] underline underline-offset-4" onClick={() => setAll(!all)}>{all ? "Show less" : `Show all ${list.length}`}</button>}
    </section>
  );
};
