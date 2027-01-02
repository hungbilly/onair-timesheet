import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import type { Refresh } from "@/components/page";
import { useToast } from "@/components/toast";
import { Button, Card, color, confirm, ListState, MonthBar, Notice, s, Sheet, Small, T, TextButton } from "@/components/ui";
import { supabase } from "@/integrations/supabase/client";
import { hoursDiffer, isLate } from "@/lib/payroll";
import { openSuggestions, startFrom, type FormStart, type Suggestion } from "@/lib/suggestions";
import { dayLabel, daysAgo, money, plural, savedTimes, toHours, toTime, today } from "@/lib/timesheet";
import type { TimeEntry } from "@/types";
import { getMonthDateRange } from "@/utils/dateUtils";
import { HoursForm } from "./HoursForm";
import { EntryCard, SectionHead, type Review } from "./review";

const details = (e: TimeEntry) => {
  const { start, end } = savedTimes(e);
  const times = start != null && end != null ? `${toTime(start)}–${toTime(end)} · ` : "";
  return times + (e.work_type === "hourly" ? `${plural(toHours(Number(e.hours || 0) * 60), "hr")} × ${money(e.hourly_rate || 0)}` : `${plural(e.job_count || 0, "job")} × ${money(e.job_rate || 0)}`);
};
const spanHours = (e: TimeEntry) => {
  const { start, end } = savedTimes(e);
  return start != null && end != null ? toHours(end - start) : 0;
};
const FEW = 4;

// Jobs from the calendar with nothing entered yet. Nothing here counts as pay until the person saves it.
const JobSuggestions = ({ list, onAdd, onAway }: { list: Suggestion[]; onAdd: (s: Suggestion) => void; onAway: (s: Suggestion) => void }) => {
  const [all, setAll] = useState(false);
  if (!list.length) return null;
  return (
    <Card style={{ backgroundColor: color.pale, borderColor: "#BFCDE2", paddingVertical: 12 }}>
      <T bold tint={color.navy}>Calendar 有 {list.length} 份工未入數</T>
      {(all ? list : list.slice(0, FEW)).map((job) => (
        <View key={job.event_key} style={s.row}>
          <Small>{dayLabel(job.date)}{job.note ? ` · ${job.note}` : ""}</Small>
          <View style={s.between}>
            <T bold style={{ flex: 1 }}>{job.title}</T>
            <TextButton label="冇開工" tint={color.grey} onPress={() => onAway(job)} />
            <Button label="Add" accessibilityLabel={`Add ${job.title} ${dayLabel(job.date)}`} onPress={() => onAdd(job)} />
          </View>
        </View>
      ))}
      {list.length > FEW && <TextButton label={all ? "Show less" : `Show all ${list.length}`} onPress={() => setAll(!all)} />}
    </Card>
  );
};

type Open = { entry?: TimeEntry; start?: FormStart };

export const HoursPane = ({ userId, review, refresh }: { userId: string; review?: Review; refresh: Refresh }) => {
  const toast = useToast();
  const [ownMonth, setOwnMonth] = useState(today().slice(0, 7));
  const month = review?.month ?? ownMonth;
  const setMonth = review?.onMonth ?? setOwnMonth;
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [recent, setRecent] = useState<TimeEntry[] | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState<Open | null>(null);
  const latest = useRef(0); // a slow answer for a month already left behind is ignored
  const { tick, done } = refresh;

  const load = useCallback(async () => {
    const ask = ++latest.current;
    const { startDate, endDate } = getMonthDateRange(month);
    const { data, error } = await supabase.from("timesheet_entries").select("*").eq("user_id", userId)
      .gte("date", startDate).lte("date", endDate).order("date", { ascending: false }).order("created_at", { ascending: false });
    if (ask !== latest.current) return;
    done();
    if (error) return setState("failed");
    setEntries((data || []) as TimeEntry[]);
    setState("ready");
  }, [month, userId, done]);

  // The last four months, only to suggest usual jobs, times and rate. The page works without it.
  const loadRecent = useCallback(async () => {
    const { data } = await supabase.from("timesheet_entries").select("*").eq("user_id", userId)
      .gte("date", daysAgo(120)).order("created_at", { ascending: false }).limit(200);
    setRecent((old) => (data as TimeEntry[] | null) || old || []);
  }, [userId]);

  // Days this person was down to work, from the studio calendars. The page works without them.
  const loadSuggestions = useCallback(async () => {
    const { data } = await supabase.from("job_suggestions").select("event_key,user_id,date,title,note,dismissed_at").eq("user_id", userId)
      .gte("date", daysAgo(60)).lte("date", today()).is("dismissed_at", null).order("date", { ascending: false });
    if (data) setSuggestions(data);
  }, [userId]);

  useEffect(() => { setState("loading"); setEntries([]); }, [month, userId]);
  useEffect(() => { load(); }, [load, tick]);
  useEffect(() => { loadRecent(); loadSuggestions(); }, [loadRecent, loadSuggestions, tick]);

  const putAway = async (job: Suggestion, away: boolean) => {
    const { error } = await supabase.from("job_suggestions").update({ dismissed_at: away ? new Date().toISOString() : null }).eq("event_key", job.event_key).eq("user_id", job.user_id);
    if (error) return toast("儲存唔到，請再試。", { failed: true });
    if (away) toast("已收起", { action: { label: "Undo", onPress: () => putAway(job, false) } });
    loadSuggestions();
    review?.onChanged();
  };
  const saved = (day: string, message: string, keepOpen: boolean) => {
    if (!keepOpen) { setOpen(null); toast(message); }
    loadRecent();
    review?.onChanged();
    if (day.slice(0, 7) === month) load();
    else setMonth(day.slice(0, 7));
  };
  const remove = (entry: TimeEntry) => confirm("Delete 呢筆 hours？", `${dayLabel(entry.date)} ${entry.job_description}，${money(entry.total_salary)}。刪咗攞唔返。`, "Delete", async () => {
    const { error } = await supabase.from("timesheet_entries").delete().eq("id", entry.id);
    if (error) return toast("刪除唔到，請再試。", { failed: true });
    toast("Deleted");
    review?.onChanged();
    load();
    loadRecent();
  });

  const hours = entries.reduce((n, e) => n + Number(e.hours || 0), 0);
  const jobs = entries.reduce((n, e) => n + Number(e.job_count || 0), 0);
  const total = entries.reduce((n, e) => n + Number(e.total_salary || 0), 0);
  const summary = state !== "ready" ? " " : [hours && plural(toHours(hours * 60), "hr"), jobs && plural(jobs, "job"), money(total)].filter(Boolean).join(" · ");
  const waiting = recent ? openSuggestions(suggestions, recent).filter((x) => !review || x.date.startsWith(month)) : [];

  return (
    <View style={{ gap: 16 }}>
      <JobSuggestions list={waiting} onAdd={(x) => setOpen({ start: startFrom(x, recent || []) })} onAway={(x) => putAway(x, true)} />
      {review ? <SectionHead title="Hours" summary={summary} onAdd={() => setOpen({})} /> : (
        <>
          <Button icon="add" label="Add hours" disabled={!recent} onPress={() => setOpen({})} />
          <MonthBar month={month} summary={summary} onChange={setMonth} />
        </>
      )}
      {state !== "ready" || !entries.length ? (
        <ListState failed={state === "failed"} loading={state === "loading"} empty="呢個月未有記錄。" onRetry={() => { setState("loading"); load(); }} />
      ) : entries.map((entry) => (
        <EntryCard key={entry.id}
          top={
            <View style={[s.between, { alignItems: "flex-start" }]}>
              <View style={{ flexShrink: 1, gap: 2 }}>
                <Small>{dayLabel(entry.date)}</Small>
                <T bold>{entry.job_description || "(No description)"}</T>
                <Small>{details(entry)}</Small>
                {review && hoursDiffer(entry) && <Notice>請核對：Start 至 End 係 {spanHours(entry)} hrs</Notice>}
                {review && isLate(entry.created_at, review.approvedAt) && <Notice>Approve 之後先入</Notice>}
              </View>
              <T size={18} bold>{money(entry.total_salary)}</T>
            </View>
          }
          actions={<><View style={{ flex: 1 }} /><TextButton label="Edit" onPress={() => setOpen({ entry })} /><TextButton label="Delete" tint={color.red} onPress={() => remove(entry)} /></>}
        />
      ))}
      <Sheet open={!!open} title={open?.entry ? "Edit hours" : "Add hours"} onClose={() => setOpen(null)}>
        {open && <HoursForm userId={userId} recent={recent || []} entry={open.entry} start={open.start} onSaved={saved} />}
      </Sheet>
    </View>
  );
};
