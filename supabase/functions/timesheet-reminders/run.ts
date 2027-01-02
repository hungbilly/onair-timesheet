import { push, receipts, type Message } from "./expo.ts";
import { addDays, hkDay, plan, type Entry, type Person, type Sent } from "./reminders.ts";
import type { Suggestion } from "./suggestions.ts";

// deno-lint-ignore no-explicit-any
type Db = any; // a Supabase client with the service key
export type Options = { fetchImpl?: typeof fetch; now?: number; pause?: number };

const ok = <T>({ data, error }: { data: T; error: { message: string } | null }) => { if (error) throw new Error(error.message); return data; };

// The server sends at most 1,000 rows at a time.
async function every<T>(ask: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const part = ok(await ask(from, from + 999)) || [];
    rows.push(...part);
    if (part.length < 1000) return rows;
  }
}

// Sends, keeps the ticket numbers, and forgets phones that no longer have the app. Returns the phones that took it.
async function deliver(db: Db, messages: Message[], { fetchImpl, pause }: Options) {
  if (!messages.length) return { taken: new Set<string>(), errors: [] as string[] };
  const answers = await push(messages, fetchImpl, pause);
  const gone = answers.filter((a) => a.ticket.details?.error === "DeviceNotRegistered").map((a) => a.token);
  const good = answers.filter((a) => a.ticket.status === "ok" && a.ticket.id);
  if (gone.length) ok(await db.from("push_devices").delete().in("token", gone));
  if (good.length) ok(await db.from("push_tickets").upsert(good.map((a) => ({ id: a.ticket.id, token: a.token }))));
  return { taken: new Set(good.map((a) => a.token)), errors: [...new Set(answers.filter((a) => a.ticket.status === "error").map((a) => a.ticket.details?.error || "error"))] };
}

export async function send(db: Db, options: Options = {}) {
  const now = options.now ?? Date.now();
  const today = hkDay(now);
  const settings = ok(await db.from("reminder_settings").select("enabled,start_date").single()) as { enabled: boolean; start_date: string | null };
  if (!settings.enabled || !settings.start_date) return { off: true };
  // The day is claimed first, so that two calls never send twice.
  const claim = await db.from("reminder_runs").insert({ day: today });
  if (claim.error) {
    if (claim.error.code === "23505") return { already: true };
    throw new Error(claim.error.message);
  }
  let sentAny = false;
  try {
    const since = addDays(today, -60) > settings.start_date ? addDays(today, -60) : settings.start_date;
    const [suggestions, entries, people, sent, devices] = await Promise.all([
      every<Suggestion>((a, b) => db.from("job_suggestions").select("event_key,user_id,date,title,note,dismissed_at").gte("date", since).lt("date", today).order("event_key").order("user_id").range(a, b)),
      every<Entry>((a, b) => db.from("timesheet_entries").select("user_id,date,job_description").gte("date", since).lt("date", today).order("id").range(a, b)),
      every<Person>((a, b) => db.from("profiles").select("id,full_name,email,role").order("id").range(a, b)),
      every<Sent>((a, b) => db.from("timesheet_reminders").select("*").gte("date", since).order("event_key").order("user_id").range(a, b)),
      every<{ token: string; user_id: string }>((a, b) => db.from("push_devices").select("token,user_id").order("token").range(a, b)),
    ]);
    const { notes, report, late } = plan({ today, start: since, suggestions, entries, people, sent, withPhone: new Set(devices.map((d) => d.user_id)) });
    const phones = (id: string) => devices.filter((d) => d.user_id === id).map((d) => d.token);
    const message = (to: string, n: { title: string; body: string; url: string }): Message => ({ to, title: n.title, body: n.body, data: { url: n.url }, sound: "default", channelId: "default" });

    const staff = await deliver(db, notes.flatMap((n) => phones(n.user_id).map((t) => message(t, n))), options);
    sentAny = staff.taken.size > 0;
    const reached = notes.filter((n) => phones(n.user_id).some((t) => staff.taken.has(t)));
    const rows = reached.flatMap((n) => n.jobs.map((j) => {
      const last = sent.find((s) => s.event_key === j.event_key && s.user_id === j.user_id && s.date === j.date);
      return { event_key: j.event_key, user_id: j.user_id, date: j.date, times: (last?.times || 0) + 1, last_at: new Date(now).toISOString(), reported_at: null };
    }));
    if (rows.length) ok(await db.from("timesheet_reminders").upsert(rows));

    const admins = people.filter((p) => p.role === "admin");
    const told = await deliver(db, report ? admins.flatMap((p) => phones(p.id).map((t) => message(t, report))) : [], options);
    if (told.taken.size) {
      sentAny = true;
      for (const s of late) ok(await db.from("timesheet_reminders").update({ reported_at: new Date(now).toISOString() }).eq("event_key", s.event_key).eq("user_id", s.user_id).eq("date", s.date));
    }
    const result = { reminded: reached.length, admins: told.taken.size, errors: [...new Set([...staff.errors, ...told.errors])] };
    ok(await db.from("reminder_runs").update({ result }).eq("day", today));
    return result;
  } catch (error) {
    // Nothing went out: the day is given back, so it can be tried again.
    if (!sentAny) await db.from("reminder_runs").delete().eq("day", today);
    else await db.from("reminder_runs").update({ result: { failed: String(error) } }).eq("day", today);
    throw error;
  }
}

// A while after sending, Expo says whether Apple or Google took each one.
export async function check(db: Db, options: Options = {}) {
  const tickets = ok(await db.from("push_tickets").select("id,token").limit(1000)) as { id: string; token: string }[];
  if (!tickets.length) return { checked: 0 };
  const answers = await receipts(tickets.map((t) => t.id), options.fetchImpl, options.pause);
  const bad = tickets.filter((t) => answers[t.id]?.status === "error");
  const gone = bad.filter((t) => answers[t.id].details?.error === "DeviceNotRegistered").map((t) => t.token);
  if (gone.length) ok(await db.from("push_devices").delete().in("token", gone));
  ok(await db.from("push_tickets").delete().in("id", tickets.map((t) => t.id)));
  return { checked: tickets.length, errors: [...new Set(bad.map((t) => answers[t.id].details?.error || "error"))] };
}

// A person tries it on their own phones.
export async function test(db: Db, userId: string, options: Options = {}) {
  const devices = ok(await db.from("push_devices").select("token").eq("user_id", userId)) as { token: string }[];
  const { taken, errors } = await deliver(db, devices.map((d) => ({ to: d.token, title: "Timesheet", body: "收到呢個就代表 notification 用得。", data: { url: "/" }, sound: "default" as const, channelId: "default" })), options);
  return { phones: devices.length, sent: taken.size, errors };
}
