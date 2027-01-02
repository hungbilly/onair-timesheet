// Who is reminded, and what the admin is told. No network or database here, so it can be tested on its own.
import { openSuggestions, type Suggestion } from "./suggestions.ts";

export type Person = { id: string; full_name: string | null; email: string; role: string };
export type Entry = { user_id: string; date: string; job_description: string };
export type Sent = { event_key: string; user_id: string; date: string; times: number; last_at: string; reported_at: string | null };
export type Note = { user_id: string; title: string; body: string; url: string; jobs: Suggestion[] };

const DAY = 864e5;
// A job is due the evening after it, then 2 days later, then 4 days after that. After three it is left to the admin.
const WAIT = [0, 2, 4];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const hkDay = (ms: number) => new Date(ms + 8 * 36e5).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
const label = (day: string) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
const key = (x: { event_key: string; user_id: string; date: string }) => [x.event_key, x.user_id, x.date].join("|");

export function plan({ today, start, suggestions, entries, people, sent, withPhone }: {
  today: string; start: string; suggestions: Suggestion[]; entries: Entry[]; people: Person[]; sent: Sent[]; withPhone: Set<string>;
}) {
  const yesterday = addDays(today, -1);
  const all = suggestions.filter((s) => s.date >= start && s.date <= yesterday);
  const open = openSuggestions(all, entries);
  const openKeys = new Set(open.map(key));
  const before = new Map(sent.map((s) => [key(s), s]));
  const name = (id: string) => { const p = people.find((x) => x.id === id); return p?.full_name || p?.email || "?"; };

  // One notification for each person, however many jobs.
  const due = new Map<string, Suggestion[]>();
  for (const s of open) {
    const last = before.get(key(s));
    if (last && (last.times >= WAIT.length || Date.parse(today) - Date.parse(hkDay(Date.parse(last.last_at))) < WAIT[last.times] * DAY)) continue;
    if (withPhone.has(s.user_id)) due.set(s.user_id, [...(due.get(s.user_id) || []), s]);
  }
  const notes: Note[] = [...due].map(([user_id, jobs]) => {
    const list = jobs.sort((a, b) => a.date.localeCompare(b.date)).map((s) => `${label(s.date)} ${s.title}`);
    const shown = list.slice(0, 3).join("、") + (list.length > 3 ? ` 等 ${list.length} 份工` : "");
    return { user_id, title: list.length > 1 ? `你有 ${list.length} 份工未填 Timesheet` : "記得填 Timesheet", body: `${shown}。撳呢度就可以填。`, url: "/hours", jobs };
  });

  // For the admin: yesterday's jobs, and the ones filled in after a reminder.
  const late = sent.filter((s) => !s.reported_at && !openKeys.has(key(s)) && all.some((x) => key(x) === key(s) && !x.dismissed_at));
  const worked = all.filter((s) => s.date === yesterday && !s.dismissed_at);
  const missing = [...new Set(worked.filter((s) => openKeys.has(key(s))).map((s) => s.user_id))];
  const filled = [...new Set(worked.map((s) => s.user_id))].filter((id) => !missing.includes(id));
  const off = [...new Set(all.filter((s) => s.date === yesterday && s.dismissed_at).map((s) => s.user_id))].filter((id) => !missing.includes(id) && !filled.includes(id));
  const lines = [
    missing.length && `未填：${missing.map((id) => name(id) + (withPhone.has(id) ? "" : "（收唔到通知）")).join("、")}`,
    filled.length && `已填：${filled.map(name).join("、")}`,
    off.length && `話冇開工：${off.map(name).join("、")}`,
    late.length && `補填咗：${[...new Set(late.map((s) => `${name(s.user_id)} ${label(s.date)}`))].join("、")}`,
  ].filter(Boolean);
  const title = missing.length || filled.length ? `${label(yesterday)}：${filled.length} 人已填，${missing.length} 人未填` : "Timesheet 更新";
  const report = lines.length ? { title, body: lines.join("\n"), url: "/check" } : null;
  return { notes, report, late };
}
