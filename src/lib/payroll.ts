import { supabase } from "@/integrations/supabase/client";
import type { ExpenseEntry, TimeEntry } from "@/types";
import { getMonthDateRange } from "@/utils/dateUtils";
import { openSuggestions, type Suggestion } from "./suggestions";
import { daysAgo, savedTimes, shiftMonth, today } from "./timesheet";

export type Person = { id: string; full_name: string; email: string };
export type PersonMonth = {
  person: Person;
  month: string;
  hours: number;
  jobs: number;
  pay: number;
  expense: number;
  approvedAt: string | null;
  lateCount: number; // entries added after the month was approved
  lateTotal: number;
  toCheck: number; // entries whose hours do not match their times
};
type Approval = { user_id: string; month: string; approved_at: string | null };
type Pay = Pick<TimeEntry, "id" | "user_id" | "date" | "created_at" | "total_salary" | "hours" | "job_count" | "work_type" | "start_time" | "end_time">;
type Spent = Pick<ExpenseEntry, "id" | "user_id" | "date" | "created_at" | "amount">;

const PAY = "id,user_id,date,created_at,total_salary,hours,job_count,work_type,start_time,end_time";
const SPENT = "id,user_id,date,created_at,amount";

// The server sends at most 1,000 rows at a time.
async function everyRow<T>(ask: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>) {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await ask(from, from + 999);
    if (error) throw error;
    rows.push(...((data || []) as T[]));
    if (((data || []) as T[]).length < 1000) return rows;
  }
}

export const isLate = (createdAt: string, approvedAt: string | null) => !!approvedAt && new Date(createdAt) > new Date(approvedAt);

export async function loadPeople(): Promise<Person[]> {
  const { data, error } = await supabase.from("profiles").select("id,full_name,email").order("full_name");
  if (error) throw error;
  return (data || []).map((p) => ({ ...p, full_name: p.full_name || p.email }));
}

// One line for each person who has entries in a month, from the first to the last month given.
export async function loadMonths(people: Person[], first: string, last = first): Promise<PersonMonth[]> {
  const from = `${first}-01`, to = getMonthDateRange(last).endDate;
  const [pay, spent, approvals] = await Promise.all([
    everyRow<Pay>((a, b) => supabase.from("timesheet_entries").select(PAY).gte("date", from).lte("date", to).order("id").range(a, b)),
    everyRow<Spent>((a, b) => supabase.from("expenses").select(SPENT).gte("date", from).lte("date", to).order("id").range(a, b)),
    everyRow<Approval>((a, b) => supabase.from("monthly_approvals").select("user_id,month,approved_at").gte("month", first).lte("month", last).order("id").range(a, b)),
  ]);
  const who = new Map(people.map((p) => [p.id, p]));
  const approved = new Map(approvals.map((a) => [a.user_id + a.month, a.approved_at]));
  const lines = new Map<string, PersonMonth>();
  const line = (userId: string, date: string, createdAt: string, amount: number) => {
    const month = date.slice(0, 7), key = userId + month;
    if (!lines.has(key)) {
      const person = who.get(userId) || { id: userId, full_name: "(No name)", email: "" };
      lines.set(key, { person, month, hours: 0, jobs: 0, pay: 0, expense: 0, approvedAt: approved.get(key) ?? null, lateCount: 0, lateTotal: 0, toCheck: 0 });
    }
    const found = lines.get(key)!;
    if (isLate(createdAt, found.approvedAt)) { found.lateCount += 1; found.lateTotal += amount; }
    return found;
  };
  pay.forEach((e) => {
    const l = line(e.user_id, e.date, e.created_at, Number(e.total_salary || 0));
    l.hours += Number(e.hours || 0);
    l.jobs += Number(e.job_count || 0);
    l.pay += Number(e.total_salary || 0);
    if (hoursDiffer(e)) l.toCheck += 1;
  });
  spent.forEach((e) => { line(e.user_id, e.date, e.created_at, Number(e.amount || 0)).expense += Number(e.amount || 0); });
  return [...lines.values()].sort((a, b) => b.pay + b.expense - a.pay - a.expense || a.person.full_name.localeCompare(b.person.full_name));
}

export const hoursDiffer = (e: Pick<TimeEntry, "work_type" | "start_time" | "end_time" | "hours">) =>
  e.work_type === "hourly" && !!e.start_time && !!e.end_time && !savedTimes(e as TimeEntry).fits;

// Earlier months, a year back, that were never approved or had something added after they were.
export async function loadOpen(people: Person[]) {
  const thisMonth = today().slice(0, 7);
  const lines = await loadMonths(people, shiftMonth(thisMonth, -12), shiftMonth(thisMonth, -1));
  return lines.filter((l) => !l.approvedAt || l.lateCount).sort((a, b) => b.month.localeCompare(a.month));
}

// Jobs in the calendar that nobody has entered, up to yesterday. Without the calendar this is simply empty.
export async function loadMissing(month: string): Promise<Suggestion[]> {
  const { startDate, endDate } = getMonthDateRange(month);
  const last = endDate < today() ? endDate : daysAgo(1);
  const [jobs, entries] = await Promise.all([
    supabase.from("job_suggestions").select("event_key,user_id,date,title,note,dismissed_at").gte("date", startDate).lte("date", last).is("dismissed_at", null),
    everyRow<Pick<TimeEntry, "user_id" | "date" | "job_description">>((a, b) => supabase.from("timesheet_entries").select("user_id,date,job_description").gte("date", startDate).lte("date", endDate).order("id").range(a, b)),
  ]);
  return openSuggestions(jobs.data || [], entries);
}

export async function approve(userId: string, month: string) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  const { error } = await supabase.from("monthly_approvals")
    .upsert({ user_id: userId, month, approved_by: user.id, approved_at: new Date().toISOString() }, { onConflict: "user_id,month" });
  if (error) throw error;
}
export async function removeApproval(userId: string, month: string) {
  const { error } = await supabase.from("monthly_approvals").delete().eq("user_id", userId).eq("month", month);
  if (error) throw error;
}

// Wages are approved in the first days of the next month, so the first week opens on the month just finished.
export function openingMonth() {
  const day = today();
  return Number(day.slice(8)) <= 7 ? shiftMonth(day.slice(0, 7), -1) : day.slice(0, 7);
}
