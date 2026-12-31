import { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import DeleteConfirmationDialog from "@/components/DeleteConfirmationDialog";
import { ExpensesTab } from "@/components/staff/ExpensesTab";
import { ListState, MonthBar, Notice } from "@/components/staff/fields";
import { HoursTab } from "@/components/staff/HoursTab";
import { approve, loadMonths, loadMissing, loadOpen, loadPeople, openingMonth, removeApproval, type Person, type PersonMonth } from "@/lib/payroll";
import { exportCsv, exportXlsx } from "@/lib/payrollExport";
import type { Suggestion } from "@/lib/suggestions";
import { money, monthLabel, plural, toHours } from "@/lib/timesheet";
import { cn } from "@/lib/utils";
import ExportDataDialog from "./ExportDataDialog";
import UnknownNames from "./UnknownNames";

const total = (l: PersonMonth) => l.pay + l.expense;
const details = (l: PersonMonth) =>
  [l.hours && plural(toHours(l.hours * 60), "hr"), l.jobs && plural(l.jobs, "job"), l.expense && `Exp ${money(l.expense)}`].filter((x): x is string => !!x).map((x) => x.replace(/ /g, "\u00a0")).join(" · ") || "$0";

const ApproveButton = ({ line, busy, onApprove, onUndo }: { line: PersonMonth; busy: boolean; onApprove: () => void; onUndo: () => void }) => {
  const done = line.approvedAt && !line.lateCount;
  return (
    <Button
      variant="outline"
      disabled={busy}
      aria-label={`${done ? "Approved" : "Approve"} ${line.person.full_name}`}
      onClick={done ? onUndo : onApprove}
      className={cn("h-11 w-28 shrink-0 px-2", done ? "border-transparent bg-[#eaf0f9] text-[#1b3a6b]" : "border-[#1b3a6b] text-[#1b3a6b]")}
    >
      {done && <Check />} {done ? "Approved" : "Approve"}
    </Button>
  );
};

const Payroll = () => {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [month, setMonth] = useState(openingMonth);
  const [lines, setLines] = useState<PersonMonth[]>([]);
  const [open, setOpen] = useState<PersonMonth[]>([]);
  const [missing, setMissing] = useState<Suggestion[]>([]);
  const [showMissing, setShowMissing] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [chosen, setChosen] = useState<Person | null>(null);
  const [busy, setBusy] = useState(false);
  const [undoing, setUndoing] = useState<PersonMonth | null>(null);
  const [showOpen, setShowOpen] = useState(false);
  const acting = useRef(false); // stops the second of two quick taps, before the button is redrawn
  const known = useRef<Person[] | null>(null);
  const latest = useRef(0); // a slow answer for a month already left behind is ignored
  const top = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const ask = ++latest.current;
    try {
      const everyone = known.current || (await loadPeople());
      const [now, earlier, notEntered] = await Promise.all([loadMonths(everyone, month), loadOpen(everyone), loadMissing(month).catch(() => [])]);
      if (ask !== latest.current) return;
      known.current = everyone;
      setPeople(everyone);
      setLines(now);
      setOpen(earlier);
      setMissing(notEntered);
      setState("ready");
    } catch (error) {
      console.error("Error loading payroll:", error);
      if (ask === latest.current) setState("failed");
    }
  }, [month]);
  useEffect(() => { load(); }, [load]);

  const changeMonth = (next: string) => {
    if (next === month) return;
    setState("loading");
    setLines([]);
    setMissing([]);
    setMonth(next);
  };
  const choose = (person: Person | null) => {
    setChosen(person);
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
  };

  const act = async (line: PersonMonth, work: () => Promise<void>, done: string) => {
    if (acting.current) return;
    acting.current = true;
    setBusy(true);
    try {
      await work();
      toast.success(done);
    } catch (error) {
      console.error("Error changing approval:", error);
      toast.error("儲存唔到，請再試。");
    }
    await load();
    acting.current = false;
    setBusy(false);
  };
  const approveLine = (line: PersonMonth) =>
    act(line, () => approve(line.person.id, line.month), `Approved: ${line.person.full_name} · ${monthLabel(line.month)} · ${money(total(line))}`);

  const sum = lines.reduce((n, l) => n + total(l), 0);
  const waiting = lines.filter((l) => !l.approvedAt || l.lateCount).length;
  const earlier = open.filter((l) => l.month !== month);
  const late = (people || []).map((person) => ({ person, days: [...new Set(missing.filter((s) => s.user_id === person.id).map((s) => Number(s.date.slice(8))))].sort((a, b) => a - b) }))
    .filter((x) => x.days.length).sort((a, b) => b.days.length - a.days.length);
  const mine = chosen && lines.find((l) => l.person.id === chosen.id);

  const undo = (
    <DeleteConfirmationDialog
      open={!!undoing}
      onOpenChange={(isOpen) => { if (!isOpen) setUndoing(null); }}
      onConfirm={() => { const line = undoing; setUndoing(null); if (line) act(line, () => removeApproval(line.person.id, line.month), "Approval removed"); }}
      title="取消 Approve？"
      description={undoing ? `${undoing.person.full_name} · ${monthLabel(undoing.month)} · ${money(total(undoing))}` : ""}
      confirmText="Remove approval"
    />
  );

  if (chosen) {
    const review = { month, onMonth: changeMonth, approvedAt: mine?.approvedAt ?? null, onChanged: load };
    return (
      <div ref={top} className="space-y-5">
        <button type="button" onClick={() => choose(null)} className="-ml-2 flex h-11 items-center gap-1 px-2 text-[#1b3a6b]"><ChevronLeft className="h-5 w-5" /> All staff</button>
        <MonthBar month={month} summary={state === "loading" ? " " : mine ? money(total(mine)) : "$0"} onChange={changeMonth} />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="break-words text-xl font-medium">{chosen.full_name}</h2>
            <p className="break-words text-sm text-muted-foreground">{chosen.email}</p>
          </div>
          {mine && <ApproveButton line={mine} busy={busy} onApprove={() => approveLine(mine)} onUndo={() => setUndoing(mine)} />}
        </div>
        {!!mine?.lateCount && <Notice>Approve 之後先入咗 {mine.lateCount} 項，合共 {money(mine.lateTotal)}。核對完再撳 Approve。</Notice>}
        <HoursTab key={chosen.id + "h"} userId={chosen.id} review={review} />
        <div className="border-t pt-5"><ExpensesTab key={chosen.id + "e"} userId={chosen.id} review={review} /></div>
        {undo}
      </div>
    );
  }

  return (
    <div ref={top} className="space-y-5">
      {earlier.length > 0 && (
        <section className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2">
          <button type="button" aria-expanded={showOpen} onClick={() => setShowOpen(!showOpen)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
            <span><strong className="font-medium">舊月份有 {earlier.length} 項要睇</strong><span className="block text-sm text-muted-foreground">未 approve，或者 approve 之後先入</span></span>
            <ChevronRight className={cn("h-5 w-5 shrink-0 transition-transform", showOpen && "rotate-90")} />
          </button>
          {showOpen && (
            <ul className="mt-1 divide-y divide-amber-200 border-t border-amber-200">
              {earlier.map((l) => (
                <li key={l.person.id + l.month}>
                  <button type="button" onClick={() => { changeMonth(l.month); choose(l.person); }} className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left">
                    <span className="min-w-0"><span className="break-words font-medium">{l.person.full_name}</span><span className="block text-sm text-muted-foreground">{monthLabel(l.month)} · {l.approvedAt ? "approve 之後先入" : "未 approve"}</span></span>
                    <span className="flex shrink-0 items-center gap-1">{money(l.approvedAt ? l.lateTotal : total(l))}<ChevronRight className="h-4 w-4" /></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {people && <UnknownNames people={people} />}

      <MonthBar month={month} onChange={changeMonth}
        summary={state !== "ready" ? " " : lines.length ? `${lines.length} ${lines.length === 1 ? "person" : "people"} · ${money(sum)} · ${waiting ? `${waiting} to approve` : "All approved"}` : "$0"} />

      {state === "ready" && late.length > 0 && (
        <section className="rounded-xl border border-[#1b3a6b]/30 bg-[#eaf0f9] px-4 py-2">
          <button type="button" aria-expanded={showMissing} onClick={() => setShowMissing(!showMissing)} className="flex min-h-11 w-full items-center justify-between gap-3 text-left">
            <span><strong className="font-medium text-[#1b3a6b]">{late.length} 位同事有工未入數</strong><span className="block text-sm text-muted-foreground">Calendar 有，Timesheet 未有</span></span>
            <ChevronRight className={cn("h-5 w-5 shrink-0 transition-transform", showMissing && "rotate-90")} />
          </button>
          {showMissing && (
            <ul className="mt-1 divide-y divide-[#1b3a6b]/15 border-t border-[#1b3a6b]/15">
              {late.map(({ person, days }) => (
                <li key={person.id}>
                  <button type="button" onClick={() => choose(person)} className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left">
                    <span className="min-w-0 break-words font-medium">{person.full_name}</span>
                    <span className="flex items-center gap-1 text-right text-sm">{days.join(", ")} {monthLabel(month).slice(0, 3)}<ChevronRight className="h-4 w-4 shrink-0" /></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {state !== "ready" || !lines.length ? (
        <ListState failed={state === "failed"} loading={state === "loading"} empty="呢個月未有記錄。" onRetry={() => { setState("loading"); load(); }} />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {lines.map((l) => (
            <li key={l.person.id} className="flex items-center gap-3 px-3 py-2">
              <button type="button" onClick={() => choose(l.person)} className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-2 text-left">
                <span className="min-w-0">
                  <span className="block break-words font-medium">{l.person.full_name}</span>
                  <span className="block text-sm text-muted-foreground">{details(l)}</span>
                  {!!l.toCheck && <span className="block text-sm text-amber-800">{l.toCheck} 項鐘數要核對</span>}
                  {!!l.lateCount && <span className="block text-sm text-amber-800">Approve 後先入 {money(l.lateTotal)}</span>}
                </span>
                <span className="shrink-0 text-lg font-medium">{money(total(l))}</span>
              </button>
              <ApproveButton line={l} busy={busy} onApprove={() => approveLine(l)} onUndo={() => setUndoing(l)} />
            </li>
          ))}
        </ul>
      )}

      {people && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-muted-foreground">
            <span className="sr-only">Open a person</span>
            <select value="" onChange={(e) => { const p = people.find((x) => x.id === e.target.value); if (p) choose(p); }} className="h-11 w-full min-w-0 max-w-64 rounded-md border border-input bg-background px-3 text-base">
              <option value="">Other staff…</option>
              {people.filter((p) => !lines.some((l) => l.person.id === p.id)).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
            </select>
          </label>
          <ExportDataDialog
            employees={people}
            month={month}
            onExportCsv={(m, e, r) => exportCsv(people, m, e, r)}
            onExportXlsx={(m, e, r) => exportXlsx(people, m, e, r)}
          />
        </div>
      )}
      {undo}
    </div>
  );
};

export default Payroll;
