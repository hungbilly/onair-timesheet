import { supabase } from "@/integrations/supabase/client";
import type { Person } from "./payroll";
import { openSuggestions, type Suggestion } from "./suggestions";
import { daysAgo } from "./timesheet";

export type Status = "missing" | "filled" | "off";
export type CheckedJob = Suggestion & { person: string; status: Status; times: number; remindedAt: string | null; phone: boolean };

// Every job in the calendar for a stretch of days up to yesterday, and whether its Timesheet entry is there.
export async function loadChecked(people: Person[], days: number): Promise<CheckedJob[]> {
  const from = daysAgo(days), to = daysAgo(1);
  const [jobs, entries, reminders, phones] = await Promise.all([
    supabase.from("job_suggestions").select("event_key,user_id,date,title,note,dismissed_at").gte("date", from).lte("date", to).order("date", { ascending: false }).order("event_key"),
    supabase.from("timesheet_entries").select("user_id,date,job_description").gte("date", from).lte("date", to),
    supabase.from("timesheet_reminders").select("event_key,user_id,date,times,last_at").gte("date", from),
    supabase.from("push_devices").select("user_id"),
  ]);
  const failed = [jobs, entries, reminders, phones].find((x) => x.error);
  if (failed) throw failed.error;
  const key = (x: { event_key: string; user_id: string; date: string }) => [x.event_key, x.user_id, x.date].join("|");
  const open = new Set(openSuggestions(jobs.data || [], entries.data || []).map(key));
  const sent = new Map((reminders.data || []).map((r) => [key(r), r]));
  const names = new Map(people.map((p) => [p.id, p.full_name]));
  const withPhone = new Set((phones.data || []).map((p) => p.user_id));
  return (jobs.data || []).map((j) => ({
    ...j, person: names.get(j.user_id) || "(No name)", phone: withPhone.has(j.user_id),
    status: open.has(key(j)) ? "missing" : j.dismissed_at ? "off" : "filled",
    times: sent.get(key(j))?.times || 0, remindedAt: sent.get(key(j))?.last_at || null,
  }));
}
export async function loadSwitch() {
  const { data, error } = await supabase.from("reminder_settings").select("enabled,start_date").single();
  if (error) throw error;
  return data;
}
