import { useRef, useState } from "react";
import { View } from "react-native";
import { Button, Chips, color, DateField, Input, Segments, SelectField, Small, T, TextButton, s } from "@/components/ui";
import { supabase } from "@/integrations/supabase/client";
import type { FormStart } from "@/lib/suggestions";
import { dayLabel, endOptions, money, plural, roundCents, savedTimes, startOptions, toHours, toTime, today, usualJobs, usualTimes } from "@/lib/timesheet";
import type { TimeEntry } from "@/types";

type Errors = Partial<Record<"description" | "date" | "start" | "end" | "hours" | "rate" | "count", string>>;
interface HoursFormProps {
  userId: string;
  recent: TimeEntry[];
  entry?: TimeEntry; // set when changing a saved entry
  start?: FormStart; // set when the day comes from the calendar
  onSaved: (day: string, message: string, keepOpen: boolean) => void;
}

const text = (n: number | null | undefined) => (n == null ? "" : String(n));
const startChoice = (t: number) => ({ value: t, label: toTime(t) });
const endChoice = (start: number) => (t: number) => ({ value: t, label: `${t >= 1440 ? "翌日 " : ""}${toTime(t)}`, note: `${toHours(t - start)}h` });

// The same rules as the website's form.
export const HoursForm = ({ userId, recent, entry, start: from, onSaved }: HoursFormProps) => {
  const saved = entry ? savedTimes(entry) : null;
  const lastRate = (type: TimeEntry["work_type"]) => (type === "hourly" ? text(recent.find((r) => r.work_type === type)?.hourly_rate) : "");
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
  const [failed, setFailed] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = useRef(false); // stops the second of two quick taps, before the button is redrawn

  const hourly = type === "hourly";
  // Hours typed on a new entry have no times to go with them; an older entry keeps the times it was saved with.
  const showTimes = hourly ? typedHours == null || !!entry : jobTimes;
  const span = start != null && end != null ? end - start : null;
  const hours = typedHours != null ? Number(typedHours) : span != null ? toHours(span) : 0;
  const total = roundCents((hourly ? hours : Number(count)) * Number(rate)) || 0;
  const jobs = entry ? [] : usualJobs(recent);
  const clear = (...names: (keyof Errors)[]) => {
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !names.includes(k as keyof Errors))));
    setFailed("");
    setMessage("");
  };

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
  const changeStart = (value: number) => {
    setStart(value);
    if (end != null && (end <= value || end > value + 18 * 60)) setEnd(null);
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
    setFailed("");
    setMessage("");
    if (Object.keys(found).length) return setFailed(Object.values(found).join("、"));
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
      const done = `Saved: ${dayLabel(date)} · ${money(total)}`;
      if (keepOpen) {
        setStart(null);
        setEnd(null);
        setTypedHours(null);
        setMessage(done);
      }
      onSaved(date, done, keepOpen);
    } catch (error) {
      console.warn("Error saving timesheet entry:", error);
      const duplicate = /TIMESHEET_DUPLICATE_GUARD/.test((error as { message?: string })?.message || "");
      setFailed(duplicate ? `${dayLabel(date)} 已經有一筆時間重疊或者一樣嘅記錄，請先睇下嗰日。` : "儲存唔到，資料仲喺度，請檢查網絡再試。");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  return (
    <>
      {!!from?.note && (
        <View style={{ backgroundColor: color.back, borderRadius: 10, padding: 12 }}><T size={15}>Calendar 寫：{from.note}</T><Small>請填返實際時間。</Small></View>
      )}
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
      <Segments value={type} options={[["hourly", "Hourly"], ["job", "Job"]]} onChange={changeType} />
      <Input label="Description" value={description} error={errors.description} autoCorrect={false} placeholder="e.g. Studio assistant" onChangeText={(v) => { setDescription(v); clear("description"); }} />
      <DateField value={date} error={errors.date} onChange={(d) => { setDate(d); clear("date"); }} />

      {showTimes && (
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <SelectField label="Start time" value={start} error={errors.start} columns={4} usual={usualTimes(recent, "start_time").map(startChoice)} options={startOptions(start).map(startChoice)} onChange={changeStart} />
          </View>
          <View style={{ flex: 1 }}>
            <SelectField label="End time" value={end} error={errors.end} columns={3} disabled={start == null} placeholder={start == null ? "先揀 Start" : "Select"}
              usual={start == null ? [] : usualTimes(recent, "end_time").filter((t) => t > start).map(endChoice(start))}
              options={start == null ? [] : endOptions(start, end).map(endChoice(start))}
              onChange={(t) => { setEnd(t); clear("end"); }} />
          </View>
        </View>
      )}
      {!hourly && <TextButton label={jobTimes ? "唔使填時間" : "想加埋 Start 同 End time？"} onPress={() => { setJobTimes(!jobTimes); setStart(null); setEnd(null); }} />}

      {hourly && (
        <View style={{ flexDirection: "row", gap: 12 }}>
          {typedHours != null && <View style={{ flex: 1 }}><Input label="Hours" value={typedHours} error={errors.hours} keyboardType="decimal-pad" onChangeText={(v) => { setTypedHours(v); clear("hours"); }} /></View>}
          <View style={{ flex: 1 }}><Input label={!entry && !!rate && rate === lastRate("hourly") ? "Rate / hr（跟上次）" : "Rate / hr"} value={rate} error={errors.rate} keyboardType="decimal-pad" onChangeText={(v) => { setRate(v); clear("rate"); }} /></View>
        </View>
      )}
      {hourly && <TextButton label={typedHours == null ? "唔記得時間？直接填 Hours" : "改返用 Start 同 End time 計"} onPress={switchHours} />}

      {!hourly && (
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View style={{ flex: 1 }}><Input label="Jobs" value={count} error={errors.count} keyboardType="number-pad" onChangeText={(v) => { setCount(v); clear("count"); }} /></View>
          <View style={{ flex: 1 }}><Input label="Rate / job" value={rate} error={errors.rate} keyboardType="decimal-pad" onChangeText={(v) => { setRate(v); clear("rate"); }} /></View>
        </View>
      )}

      <View style={[s.between, { backgroundColor: color.pale, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 12 }]}>
        <T size={15} tint={color.navy}>{hourly ? `${plural(hours > 0 ? hours : 0, "hr")} × ${money(Number(rate))}` : `${plural(Number(count) || 0, "job")} × ${money(Number(rate))}`}</T>
        <T size={21} bold tint={color.navy}>{money(total)}</T>
      </View>
      {!!failed && <T size={15} tint={color.red} accessibilityLiveRegion="assertive">{failed}</T>}
      {!!message && <T size={15} tint={color.navy} bold accessibilityLiveRegion="polite">{message}</T>}
      <View style={{ gap: 10 }}>
        <Button label={saving ? "Saving…" : "Save"} busy={saving} onPress={() => save(false)} />
        {!entry && <Button kind="outline" label="Save & add another" disabled={saving} onPress={() => save(true)} />}
      </View>
    </>
  );
};
