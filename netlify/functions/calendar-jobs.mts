import { suggestionsFrom, unknownNames, type CalendarEvent, type Phrase, type Source } from "../lib/calendarJobs";

const FIRST_DAY = "2026-12-01"; // earlier months are already paid
const DAYS_BACK = 60;
const ZONE = "Asia/Hong_Kong";
const env = (name: string) => (process.env[name] || "").trim();
const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(d);

async function json(url: string, init: RequestInit = {}) {
  const answer = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
  // The body can hold calendar text, so only the status is reported.
  if (!answer.ok) throw new Error(`${new URL(url).hostname} answered ${answer.status}`);
  return answer.json();
}

async function googleToken() {
  const body = new URLSearchParams({ client_id: env("GOOGLE_CALENDAR_CLIENT_ID"), client_secret: env("GOOGLE_CALENDAR_CLIENT_SECRET"), refresh_token: env("GOOGLE_CALENDAR_REFRESH_TOKEN"), grant_type: "refresh_token" });
  return (await json("https://oauth2.googleapis.com/token", { method: "POST", body })).access_token as string;
}

type GoogleEvent = { id: string; status?: string; summary?: string; start?: { date?: string; dateTime?: string } };

// Asks Google for titles and times only. Descriptions, guests and places never leave the calendar.
async function readCalendar(id: string, token: string, from: string, to: string): Promise<CalendarEvent[]> {
  const events: CalendarEvent[] = [];
  let page = "";
  do {
    const query = new URLSearchParams({ singleEvents: "true", maxResults: "2500", timeZone: ZONE, timeMin: `${from}T00:00:00+08:00`, timeMax: `${to}T23:59:59+08:00`, fields: "nextPageToken,items(id,status,summary,start)" });
    if (page) query.set("pageToken", page);
    const data = await json(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(id)}/events?${query}`, { headers: { authorization: `Bearer ${token}` } });
    for (const e of (data.items || []) as GoogleEvent[]) {
      const start = e.start?.dateTime || e.start?.date;
      if (!start || !e.summary || e.status === "cancelled") continue;
      const time = e.start?.dateTime?.slice(11, 16) || null;
      events.push({ id: e.id, day: start.slice(0, 10), time: time === "00:00" ? null : time, title: e.summary });
    }
    page = data.nextPageToken || "";
  } while (page);
  return events;
}

export default async function calendarJobs() {
  const url = env("SUPABASE_URL"), key = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key || !env("GOOGLE_CALENDAR_REFRESH_TOKEN")) return new Response("Not set up yet");
  const headers = { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" };
  const [sources, phrases] = (await Promise.all([json(`${url}/rest/v1/calendar_sources?select=*`, { headers }), json(`${url}/rest/v1/calendar_phrases?select=*`, { headers })])) as [Source[], Phrase[]];
  if (!sources.length) return new Response("No calendars chosen");

  const to = day(new Date());
  const back = day(new Date(Date.now() - DAYS_BACK * 864e5));
  const from = back > FIRST_DAY ? back : FIRST_DAY;
  const token = await googleToken();
  // If one calendar cannot be read nothing is saved, so a fault never removes suggestions.
  const calendars = await Promise.all(sources.map(async (source) => ({ source, events: await readCalendar(source.calendar_id, token, from, to) })));
  const rows = suggestionsFrom(calendars, phrases).filter((s) => s.date >= from && s.date <= to);
  const saved = await json(`${url}/rest/v1/rpc/save_job_suggestions`, { method: "POST", headers, body: JSON.stringify({ p_from: from, p_to: to, p_rows: rows, p_unknown: unknownNames(calendars, phrases) }) });
  return new Response(`Saved ${saved}`);
}

export const config = { schedule: "*/30 * * * *" };
