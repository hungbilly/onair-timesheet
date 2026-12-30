import type { TimeEntry } from "@/types";

const DAY = 1440;
const STEP = 15;
const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");

/* ---------- dates: always the day on this phone, never UTC ---------- */
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => isoDay(new Date());
export function daysAgo(days: number) {
  const d = new Date();
  return isoDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - days));
}
export function dayLabel(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} (${WEEK[new Date(y, m - 1, d).getDay()]})`;
}
export function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  return isoDay(new Date(y, m - 1 + by, 1)).slice(0, 7);
}
export const monthLabel = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

/* ---------- times: minutes after midnight; an end after midnight is over 1440 ---------- */
export function toMinutes(time: string | null) {
  if (!time) return null;
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}
export const toTime = (minutes: number) => `${pad(Math.floor((minutes % DAY) / 60))}:${pad(minutes % 60)}`;
export const toHours = (minutes: number) => Math.round((minutes / 60) * 100) / 100;

export function startOptions(selected: number | null) {
  const list = Array.from({ length: DAY / STEP }, (_, i) => (6 * 60 + i * STEP) % DAY);
  if (selected != null && !list.includes(selected)) list.push(selected);
  return list;
}
// Up to 18 hours after the start, so work past midnight needs no extra step.
export function endOptions(start: number, selected: number | null) {
  const first = Math.floor(start / STEP) * STEP + STEP;
  const list: number[] = [];
  for (let t = first; t <= start + 18 * 60; t += STEP) list.push(t);
  if (selected != null && !list.includes(selected)) list.push(selected);
  return list.sort((a, b) => a - b);
}
// Short, because the chosen one has to fit half a phone screen.
export const endLabel = (start: number, end: number) => `${end >= DAY ? "翌日 " : ""}${toTime(end)} · ${toHours(end - start)}h`;

/* ---------- money ---------- */
export const money = (n: number) => "$" + Number(n || 0).toLocaleString("en-HK", { maximumFractionDigits: 2 });
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const roundCents = (n: number) => Math.round(n * 100) / 100;

/* ---------- what this person usually fills in ---------- */
const same = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();

// The jobs filled in most often lately, newest details first.
export function usualJobs(recent: TimeEntry[], max = 4) {
  const groups = new Map<string, { entry: TimeEntry; count: number }>();
  recent.forEach((entry) => {
    if (!entry.job_description?.trim()) return;
    const key = entry.work_type + "|" + same(entry.job_description);
    const seen = groups.get(key);
    if (seen) seen.count += 1;
    else groups.set(key, { entry, count: 1 });
  });
  return [...groups.values()].sort((a, b) => b.count - a.count).slice(0, max).map((g) => g.entry);
}
export function usualTimes(recent: TimeEntry[], field: "start_time" | "end_time", max = 3) {
  const count = new Map<number, number>();
  recent.forEach((entry) => {
    const minutes = toMinutes(entry[field]);
    if (minutes != null) count.set(minutes, (count.get(minutes) || 0) + 1);
  });
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([minutes]) => minutes).sort((a, b) => a - b);
}
export function usualWords(texts: string[], max = 4) {
  const count = new Map<string, { text: string; n: number }>();
  texts.forEach((text) => {
    if (!text?.trim()) return;
    const seen = count.get(same(text));
    if (seen) seen.n += 1;
    else count.set(same(text), { text: text.trim(), n: 1 });
  });
  return [...count.values()].filter((x) => x.n > 1).sort((a, b) => b.n - a.n).slice(0, max).map((x) => x.text);
}

/* ---------- hours of a saved entry ---------- */
// Hours are end minus start. Some older entries were typed with other hours; `fits` is false for those, so they are left as they are.
export function savedTimes(entry: TimeEntry) {
  const start = toMinutes(entry.start_time);
  let end = toMinutes(entry.end_time);
  if (start == null || end == null) return { start: null, end: null, fits: false };
  if (end <= start) end += DAY;
  const fits = entry.work_type === "job" || Math.round(end - start - Number(entry.hours || 0) * 60) === 0;
  return { start, end, fits };
}
