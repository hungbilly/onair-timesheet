import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import {
  dayLabel, endLabel, endOptions, money, plural, roundCents, savedTimes, startOptions, toHours, toTime, today, usualJobs, usualTimes,
} from "@/lib/timesheet";
import type { TimeEntry } from "@/types";
import type { FormStart } from "@/lib/suggestions";
import { Chips, control, DateField, Field, primaryButton } from "./fields";

type Errors = Partial<Record<"description" | "date" | "start" | "end" | "hours" | "rate" | "count", string>>;

interface HoursFormProps {
  userId: string;
  recent: TimeEntry[];
  entry?: TimeEntry; // set when changing a saved entry
  start?: FormStart; // set when the day comes from the calendar
  onSaved: (day: string, keepOpen: boolean) => void;
  onCancel: () => void;
}

const text = (n: number | null | undefined) => (n == null ? "" : String(n));

export const HoursForm = ({ userId, recent, entry, start: from, onSaved, onCancel }: HoursFormProps) => {
  const saved = entry ? savedTimes(entry) : null;
  const lastRate = (type: TimeEntry["work_type"]) => {
    const last = recent.find((r) => r.work_type === type);
    return type === "hourly" ? text(last?.hourly_rate) : "";
  };
  const [type, setType] = useState<TimeEntry["work_type"]>(entry?.work_type || from?.type || "hourly");
  const [description, setDescription] = useState(entry?.job_description || from?.description || "");
  const [date, setDate] = useState(entry?.date || from?.date || today());
  const [start, setStart] = useState<number | null>(saved?.start ?? null);
  const [end, setEnd] = useState<number | null>(saved?.end ?? null);
  // null: hours come from the times. Text: typed by hand, as on older entries whose hours do not match their times.
  const [typedHours, setTypedHours] = useState<string | null>(entry && entry.work_type === "hourly" && !saved?.fits ? text(entry.hours) : null);
  const [rate, setRate] = useState(entry ? text(entry.work_type === "hourly" ? entry.hourly_rate : entry.job_rate) : from ? text(from.rate) : lastRate("hourly"));
  const [count, setCount] = useState(entry?.job_count ? text(entry.job_count) : "1");
  const [jobTimes, setJobTimes] = useState(entry?.work_type === "job" && saved?.start != null);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const busy = useRef(false); // stops the second of two quick taps, before the button is redrawn

  const hourly = type === "hourly";
  // Hours typed on a new entry have no times to go with them; an older entry keeps the times it was saved with.
  const showTimes = hourly ? typedHours == null || !!entry : jobTimes;
  const span = start != null && end != null ? end - start : null;
  const hours = typedHours != null ? Number(typedHours) : span != null ? toHours(span) : 0;
  const total = roundCents((hourly ? hours : Number(count)) * Number(rate)) || 0;
  const jobs = entry ? [] : usualJobs(recent);
  const rateLabel = !entry && lastRate("hourly") && rate === lastRate("hourly") ? "Rate / hr（跟上次）" : "Rate / hr";
  const clear = (...names: (keyof Errors)[]) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !names.includes(k as keyof Errors))));

  const changeType = (next: TimeEntry["work_type"]) => {
    if (next === type) return;
    setType(next);
    setRate(lastRate(next));
    setErrors({});
  };
  const pickJob = (job: TimeEntry) => {
    setType(job.work_type);
    setDescription(job.job_description);
    setRate(text(job.work_type === "hourly" ? job.hourly_rate : job.job_rate));
    setErrors({});
  };
  const changeStart = (value: number | null) => {
    setStart(value);
    if (value == null || (end != null && (end <= value || end > value + 18 * 60))) setEnd(null);
    clear("start", "end");
  };

  const switchHours = () => {
    if (typedHours == null) {
      setTypedHours(hours > 0 ? String(hours) : "");
      if (!entry) { setStart(null); setEnd(null); }
    } else setTypedHours(null);
    setErrors({});
  };

  const check = () => {
    const found: Errors = {};
    if (!description.trim()) found.description = "請填 Description";
    if (!date) found.date = "請揀 Date";
    if (hourly && typedHours == null) {
      if (start == null) found.start = "請揀 Start time";
      if (end == null) found.end = "請揀 End time";
    } else if (showTimes && (start == null) !== (end == null)) {
      found[start == null ? "start" : "end"] = "Start 同 End time 要一齊填";
    }
    if (hourly && typedHours != null && !(hours > 0 && hours <= 24)) found.hours = "Hours 要喺 0 至 24 之間";
    if (!(Number(rate) > 0)) found.rate = "請填 Rate";
    if (!hourly && !(Number.isInteger(Number(count)) && Number(count) > 0)) found.count = "請填 Jobs";
    return found;
  };

  const save = async (keepOpen: boolean) => {
    if (busy.current) return;
    const found = check();
    setErrors(found);
    if (Object.keys(found).length) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());
      return;
    }
    busy.current = true;
    setSaving(true);
    const withTimes = showTimes && start != null && end != null;
    const row = {
      date,
      work_type: type,
      job_description: description.trim(),
      hours: hourly ? hours : null,
      hourly_rate: hourly ? Number(rate) : null,
      start_time: withTimes ? toTime(start) : null,
      end_time: withTimes ? toTime(end) : null,
      job_count: hourly ? null : Number(count),
      job_rate: hourly ? null : Number(rate),
      total_salary: total,
    };
    try {
      const table = supabase.from("timesheet_entries");
      const { error } = entry ? await table.update(row).eq("id", entry.id) : await table.insert({ user_id: userId, ...row });
      if (error) throw error;
      toast.success(`Saved: ${dayLabel(date)} · ${money(total)}`);
      if (keepOpen) {
        setStart(null);
        setEnd(null);
        setTypedHours(null);
      }
      onSaved(date, keepOpen);
    } catch (error) {
      console.error("Error saving timesheet entry:", error);
      const duplicate = /TIMESHEET_DUPLICATE_GUARD/.test((error as { message?: string })?.message || "");
      toast.error(duplicate ? `${dayLabel(date)} 已經有一筆時間重疊或者一樣嘅記錄，請先睇下嗰日。` : "儲存唔到，資料仲喺度，請檢查網絡再試。", { duration: 8000 });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const invalid = (name: keyof Errors, id: string) => ({ id, "aria-invalid": !!errors[name], "aria-describedby": id + "-error" });
  const quickStart = usualTimes(recent, "start_time");
  const quickEnd = start == null ? [] : usualTimes(recent, "end_time").filter((t) => t > start);

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(e) => { e.preventDefault(); save(false); }}
      className="space-y-4 rounded-xl border bg-card p-4"
    >
      <h2 className="text-lg font-medium">{entry ? "Edit hours" : "Add hours"}</h2>
      {from?.note && <p className="rounded-md bg-muted px-3 py-2 text-sm">Calendar 寫：{from.note}<span className="block text-muted-foreground">請填返實際時間。</span></p>}

      <Chips
        label="Recent（一撳就填好 Description 同 Rate）"
        items={jobs.map((job) => ({
          key: job.id,
          title: job.job_description,
          note: job.work_type === "hourly" ? `${money(job.hourly_rate || 0)} / hr` : `${money(job.job_rate || 0)} / job`,
          on: job.work_type === type && job.job_description === description,
        }))}
        onPick={(i) => pickJob(jobs[i])}
      />

      <div role="group" aria-label="Type" className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1">
        {([["hourly", "Hourly"], ["job", "Job"]] as const).map(([value, name]) => (
          <button key={value} type="button" aria-pressed={type === value} onClick={() => changeType(value)}
            className={cn("h-11 rounded text-sm", type === value ? "bg-background font-medium text-[#1b3a6b] shadow-sm" : "text-muted-foreground")}>
            {name}
          </button>
        ))}
      </div>

      <Field id="work" label="Description" error={errors.description}>
        <Input {...invalid("description", "work")} value={description} autoComplete="off" placeholder="e.g. Studio assistant" className={control}
          onChange={(e) => { setDescription(e.target.value); clear("description"); }} />
      </Field>

      <DateField id="work-date" value={date} error={errors.date} onChange={(d) => { setDate(d); clear("date"); }} />

      {showTimes && (
        <div className="grid grid-cols-2 gap-3">
          <Field id="start" label="Start time" error={errors.start}>
            <select {...invalid("start", "start")} className={control} value={start ?? ""} onChange={(e) => changeStart(e.target.value === "" ? null : Number(e.target.value))}>
              <option value="">Select</option>
              {quickStart.length > 0 && <optgroup label="Usual">{quickStart.map((t) => <option key={"q" + t} value={t}>{toTime(t)}</option>)}</optgroup>}
              <optgroup label="All">{startOptions(start).map((t) => <option key={t} value={t}>{toTime(t)}</option>)}</optgroup>
            </select>
          </Field>
          <Field id="end" label="End time" error={errors.end}>
            <select {...invalid("end", "end")} className={control} value={end ?? ""} disabled={start == null} onChange={(e) => { setEnd(e.target.value === "" ? null : Number(e.target.value)); clear("end"); }}>
              <option value="">{start == null ? "先揀 Start" : "Select"}</option>
              {start != null && quickEnd.length > 0 && <optgroup label="Usual">{quickEnd.map((t) => <option key={"q" + t} value={t}>{endLabel(start, t)}</option>)}</optgroup>}
              {start != null && <optgroup label="All">{endOptions(start, end).map((t) => <option key={t} value={t}>{endLabel(start, t)}</option>)}</optgroup>}
            </select>
          </Field>
        </div>
      )}
      {!hourly && (
        <button type="button" className="min-h-11 text-sm text-[#1b3a6b] underline underline-offset-4" onClick={() => { setJobTimes(!jobTimes); setStart(null); setEnd(null); }}>
          {jobTimes ? "唔使填時間" : "想加埋 Start 同 End time？"}
        </button>
      )}

      {hourly && (
        <div className={cn("grid gap-3", typedHours != null && "grid-cols-2")}>
          {typedHours != null && (
            <Field id="hours" label="Hours" error={errors.hours}>
              <Input {...invalid("hours", "hours")} type="number" inputMode="decimal" min="0" step="any" value={typedHours} className={control} onChange={(e) => { setTypedHours(e.target.value); clear("hours"); }} />
            </Field>
          )}
          <Field id="rate" label={rateLabel} error={errors.rate}>
            <Input {...invalid("rate", "rate")} type="number" inputMode="decimal" min="0" step="any" value={rate} className={control} onChange={(e) => { setRate(e.target.value); clear("rate"); }} />
          </Field>
        </div>
      )}
      {hourly && (
        <button type="button" className="min-h-11 text-sm text-[#1b3a6b] underline underline-offset-4" onClick={switchHours}>
          {typedHours == null ? "唔記得時間？直接填 Hours" : "改返用 Start 同 End time 計"}
        </button>
      )}

      {!hourly && (
        <div className="grid grid-cols-2 gap-3">
          <Field id="count" label="Jobs" error={errors.count}>
            <Input {...invalid("count", "count")} type="number" inputMode="numeric" min="1" step="1" value={count} className={control} onChange={(e) => { setCount(e.target.value); clear("count"); }} />
          </Field>
          <Field id="rate" label="Rate / job" error={errors.rate}>
            <Input {...invalid("rate", "rate")} type="number" inputMode="decimal" min="0" step="any" value={rate} className={control} onChange={(e) => { setRate(e.target.value); clear("rate"); }} />
          </Field>
        </div>
      )}

      <div aria-live="polite" className="flex items-baseline justify-between rounded-md bg-[#eaf0f9] px-4 py-3 text-[#1b3a6b]">
        <span className="text-sm">{hourly ? `${plural(hours > 0 ? hours : 0, "hr")} × ${money(Number(rate))}` : `${plural(Number(count) || 0, "job")} × ${money(Number(rate))}`}</span>
        <strong className="text-xl font-medium">{money(total)}</strong>
      </div>

      <div className="space-y-2">
        <Button type="submit" disabled={saving} className={primaryButton}>{saving ? "Saving…" : "Save"}</Button>
        {!entry && <Button type="button" variant="outline" disabled={saving} className="h-12 w-full text-base" onClick={() => save(true)}>Save & add another</Button>}
        <Button type="button" variant="ghost" disabled={saving} className="h-12 w-full text-base" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
};
