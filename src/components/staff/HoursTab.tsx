import { useCallback, useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import DeleteConfirmationDialog from "@/components/DeleteConfirmationDialog";
import { supabase } from "@/integrations/supabase/client";
import type { TimeEntry } from "@/types";
import { getMonthDateRange } from "@/utils/dateUtils";
import { dayLabel, daysAgo, money, plural, savedTimes, toHours, toTime, today } from "@/lib/timesheet";
import { hoursDiffer, isLate } from "@/lib/payroll";
import { openSuggestions, startFrom, type FormStart, type Suggestion } from "@/lib/suggestions";
import { HoursForm } from "./HoursForm";
import { JobSuggestions } from "./JobSuggestions";
import { ListState, MonthBar, Notice, primaryButton, SectionHead, type Review } from "./fields";

const details = (e: TimeEntry) => {
  const { start, end } = savedTimes(e);
  const times = start != null && end != null ? `${toTime(start)}–${toTime(end)} · ` : "";
  return times + (e.work_type === "hourly" ? `${plural(toHours(Number(e.hours || 0) * 60), "hr")} × ${money(e.hourly_rate || 0)}` : `${plural(e.job_count || 0, "job")} × ${money(e.job_rate || 0)}`);
};

const spanHours = (e: TimeEntry) => {
  const { start, end } = savedTimes(e);
  return start != null && end != null ? toHours(end - start) : 0;
};

export const HoursTab = ({ userId, review }: { userId: string; review?: Review }) => {
  const [ownMonth, setOwnMonth] = useState(today().slice(0, 7));
  const month = review?.month ?? ownMonth;
  const setMonth = review?.onMonth ?? setOwnMonth;
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [recent, setRecent] = useState<TimeEntry[] | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [from, setFrom] = useState<FormStart | undefined>();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<TimeEntry | null>(null);

  const latest = useRef(0); // a slow answer for a month already left behind is ignored

  const load = useCallback(async () => {
    const ask = ++latest.current;
    const { startDate, endDate } = getMonthDateRange(month);
    const { data, error } = await supabase.from("timesheet_entries").select("*").eq("user_id", userId)
      .gte("date", startDate).lte("date", endDate).order("date", { ascending: false }).order("created_at", { ascending: false });
    if (ask !== latest.current) return;
    if (error) {
      console.error("Error fetching entries:", error);
      return setState("failed");
    }
    setEntries(data || []);
    setState("ready");
  }, [month, userId]);

  // The last four months, only to suggest usual jobs, times and rate. The page works without it.
  const loadRecent = useCallback(async () => {
    const { data } = await supabase.from("timesheet_entries").select("*").eq("user_id", userId)
      .gte("date", daysAgo(120)).order("created_at", { ascending: false }).limit(200);
    setRecent(data || []);
  }, [userId]);

  useEffect(() => {
    setState("loading");
    setEntries([]);
    load();
  }, [load]);
  useEffect(() => { loadRecent(); }, [loadRecent]);

  // Days this person was down to work, from the studio calendars. The page works without them.
  const loadSuggestions = useCallback(async () => {
    const { data } = await supabase.from("job_suggestions").select("event_key,user_id,date,title,note,dismissed_at").eq("user_id", userId)
      .gte("date", daysAgo(60)).lte("date", today()).is("dismissed_at", null).order("date", { ascending: false });
    setSuggestions(data || []);
  }, [userId]);
  useEffect(() => { loadSuggestions(); }, [loadSuggestions]);

  const putAway = async (s: Suggestion, away: boolean) => {
    const { error } = await supabase.from("job_suggestions").update({ dismissed_at: away ? new Date().toISOString() : null }).eq("event_key", s.event_key).eq("user_id", s.user_id);
    if (error) return toast.error("儲存唔到，請再試。");
    if (away) toast("已收起", { action: { label: "Undo", onClick: () => putAway(s, false) } });
    loadSuggestions();
    review?.onChanged();
  };
  const top = useRef<HTMLDivElement>(null);
  const startAdding = (start?: FormStart) => {
    setFrom(start);
    setAdding(true);
    setEditing(null);
    if (start) requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  const saved = (day: string, keepOpen: boolean) => {
    if (!keepOpen) { setAdding(false); setEditing(null); }
    loadRecent();
    review?.onChanged();
    if (day.slice(0, 7) === month) load();
    else setMonth(day.slice(0, 7));
  };
  const remove = async () => {
    if (!deleting) return;
    const { error } = await supabase.from("timesheet_entries").delete().eq("id", deleting.id);
    setDeleting(null);
    if (error) return toast.error("刪除唔到，請再試。");
    toast.success("Deleted");
    review?.onChanged();
    load();
    loadRecent();
  };

  const hours = entries.reduce((n, e) => n + Number(e.hours || 0), 0);
  const jobs = entries.reduce((n, e) => n + Number(e.job_count || 0), 0);
  const total = entries.reduce((n, e) => n + Number(e.total_salary || 0), 0);
  const summary = [hours && plural(toHours(hours * 60), "hr"), jobs && plural(jobs, "job"), money(total)].filter(Boolean).join(" · ");

  const waiting = recent ? openSuggestions(suggestions, recent).filter((s) => !review || s.date.startsWith(month)) : [];

  return (
    <div ref={top} className="space-y-5">
      {!(adding && from) && <JobSuggestions list={waiting} onAdd={(s) => startAdding(startFrom(s, recent || []))} onAway={(s) => putAway(s, true)} />}
      {adding && recent ? (
        <HoursForm key={from ? from.date + from.description : "new"} start={from} userId={userId} recent={recent} onSaved={saved} onCancel={() => setAdding(false)} />
      ) : review ? (
        <SectionHead title="Hours" summary={state === "ready" ? summary : " "}
          action={<Button variant="outline" className="h-11" disabled={adding} onClick={() => startAdding()}><Plus /> Add</Button>} />
      ) : (
        <Button className={primaryButton} disabled={adding} onClick={() => startAdding()}>
          <Plus /> Add hours
        </Button>
      )}

      <section className="space-y-2">
        {!review && <MonthBar month={month} summary={state === "ready" ? summary : " "} onChange={(m) => { setMonth(m); setEditing(null); }} />}
        {state !== "ready" || !entries.length ? (
          <ListState failed={state === "failed"} loading={state === "loading"} empty="呢個月未有記錄。" onRetry={() => { setState("loading"); load(); }} />
        ) : (
          <ul className="space-y-2">
            {entries.map((entry) => editing === entry.id ? (
              <li key={entry.id}><HoursForm userId={userId} recent={recent || []} entry={entry} onSaved={saved} onCancel={() => setEditing(null)} /></li>
            ) : (
              <li key={entry.id} className="rounded-xl border bg-card px-4 pb-1 pt-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">{dayLabel(entry.date)}</p>
                    <p className="break-words font-medium">{entry.job_description || "(No description)"}</p>
                    <p className="text-sm text-muted-foreground">{details(entry)}</p>
                    {review && hoursDiffer(entry) && <Notice>請核對：Start 至 End 係 {spanHours(entry)} hrs</Notice>}
                    {review && isLate(entry.created_at, review.approvedAt) && <Notice>Approve 之後先入</Notice>}
                  </div>
                  <p className="shrink-0 text-lg font-medium">{money(entry.total_salary)}</p>
                </div>
                <div className="-mx-2 flex justify-end">
                  <button type="button" className="h-11 px-3 text-sm text-[#1b3a6b]" onClick={() => { setEditing(entry.id); setAdding(false); }}>Edit</button>
                  <button type="button" className="h-11 px-3 text-sm text-red-700" onClick={() => setDeleting(entry)}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <DeleteConfirmationDialog
        open={!!deleting}
        onOpenChange={(open) => { if (!open) setDeleting(null); }}
        onConfirm={remove}
        title="Delete 呢筆 hours？"
        description={deleting ? `${dayLabel(deleting.date)} ${deleting.job_description}，${money(deleting.total_salary)}。刪咗攞唔返。` : ""}
        cancelText="Cancel"
        confirmText="Delete"
      />
    </div>
  );
};
