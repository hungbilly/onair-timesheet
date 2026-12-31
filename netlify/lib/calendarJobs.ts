// Turns calendar events into "you worked this day" suggestions for the Timesheet.
// Only events that name a colleague are kept, and only their title and time. Descriptions are never read.

export type Source = { calendar_id: string; kind: "jobs" | "studio" | "own"; user_id: string | null; starts_with: string[] | null };
export type Phrase = { phrase: string; user_id: string | null }; // no user_id: words that look like a colleague but are not
export type CalendarEvent = { id: string; day: string; time: string | null; title: string };
export type Unknown = { event_key: string; date: string; title: string; word: string }; // word is empty when no name is written
export type Suggestion = { event_key: string; user_id: string; date: string; title: string; note: string | null };

// Days that are not a job, or not certain yet.
const NOT_WORK = /zoom|cxl|cancel|取消|無期|pencil ?mark|取一|\boff\b|\bal\b|補假|\bwfh\b|not in hk|follow ?up|\bfw\b|interview|\btrial\b|用化妝枱|？/i;
// Besides client jobs, marked (C), only these say that a colleague worked. "Dinner with Sam" does not.
const WORK = /assistant|助手|shoot|\bdemo\b|onair|wedding|ceremony|banquet|maternity|portrait|workshop|\bexpo\b/i;
const CLOCK = String.raw`\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm|nn)?`;
const TIMES = new RegExp(String.raw`${CLOCK}(?:\s*[-–/]\s*${CLOCK})+(?![\d\p{L}])|\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm|nn)(?![\p{L}])`, "giu");
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const word = (phrase: string, before = "") => new RegExp(String.raw`(?<![\p{L}\d])${before}${escape(phrase.trim()).replace(/\s+/g, "\\s*")}(?![\p{L}\d])`, "iu");
const tidy = (s: string) => s.replace(/[（]/g, "(").replace(/[）]/g, ")").replace(/\(\s*[&+,/\s]*\)/g, " ").replace(/\s+/g, " ").replace(/^(?:[\s\-–&+,:/]+|and\s)+|(?:[\s\-–&+,:/]+|\sand)+$/gi, "").trim();

// Longer phrases first, so "MUA Kay" is taken before "Kay".
function namesIn(title: string, phrases: Phrase[], before = "") {
  let left = title;
  const found: string[] = [];
  for (const { phrase, user_id } of [...phrases].sort((a, b) => b.phrase.length - a.phrase.length)) {
    const at = word(phrase, before);
    while (at.test(left)) {
      left = left.replace(at, " ");
      if (user_id && !found.includes(user_id)) found.push(user_id);
    }
  }
  return { found, left };
}

// "(C)-Ann & Bob Deluxe Pre (Kay)": the couple's own names are not colleagues.
const COUPLE = /^(\(C\)[\s-]*(?:\([^)]*\)[\s-]*)?)([\p{L}.' -]*?\p{L}+\s*(?:&|and)\s*[\p{L}.']+)/iu;

function forJobs(event: CalendarEvent, phrases: Phrase[]) {
  const title = event.title.replace(/[（]/g, "(").replace(/[）]/g, ")");
  // One or two letters, such as "K", are a colleague only on an assistant line. Elsewhere they can be a client's initial.
  const helping = /assistant|助手/i.test(title);
  const { found } = namesIn(title.replace(COUPLE, "$1 "), helping ? phrases : phrases.filter((p) => !p.user_id || p.phrase.length > 2));
  if (!found.length || !(/^\(C\)/i.test(title) || WORK.test(title))) return null;
  const times = (title.match(TIMES) || []).map((t) => t.trim()).join(", ") || null;
  if (helping) {
    const rest = tidy(namesIn(title, phrases).left.replace(TIMES, " ").split(/[：:]/)[0]);
    return { users: found, title: /\p{L}{3}/u.test(rest) ? rest[0].toUpperCase() + rest.slice(1) : "Assistant", note: times || event.time };
  }
  // The client's name helps a colleague recognise the job, so it stays. The marks, account names and colleagues' names go.
  const couple = title.match(COUPLE)?.[2] || "";
  const rest = (couple ? title.replace(COUPLE, "$1 ") : title).replace(/^\(C\)[\s-]*/i, "")
    .replace(/\*{2,}[^*]*(?:\*{2,}|$)/g, " ").replace(/\(([^)]*)\)/g, (_, inside) => (/demo/i.test(inside) ? " demo " : /_|\bIG\b|\bMUA\b|\bby\b|^[a-z0-9.\s]*$/.test(inside) || namesIn(inside, phrases).left !== inside ? " " : ` (${inside}) `))
    .replace(/\bIG\s*:\s*\S+/gi, " ").replace(/\S*_\S*|\b[a-z]+\d{2,}\b/g, " ");
  const work = tidy(namesIn(rest, phrases, String.raw`(?:by\s+)?`).left.replace(TIMES, " ").replace(/\bby\s+billy\b|\bmake ?up\b(?:\s+by\s+\p{L}+)?|\bwhatsapp\b/giu, " "));
  if (!couple && !/\p{L}{3}/u.test(work)) return null; // only names, no work
  const shown = tidy(`${couple} ${work}`);
  return { users: found, title: (shown[0].toUpperCase() + shown.slice(1)).slice(0, 120), note: times ? times + (/make ?up/i.test(title) ? " make up" : "") : event.time };
}

function forStudio(event: CalendarEvent, phrases: Phrase[]) {
  const title = event.title.replace(/[（]/g, "(").replace(/[）]/g, ")");
  const parts = title.split(/\s+-\s+|\s+-(?=\()/);
  const session = tidy((parts.find((p, i) => i > 0 && /session|portrait|flash|xmas|mini/i.test(p)) || "ONAIR").replace(/\(\s*by[^)]*\)|\(max[^)]*\)/gi, " "));
  return { users: namesIn(title, phrases, String.raw`by\s*`).found, namesSomeone: /(?<!\p{L})by\s*\p{L}/iu.test(title), title: session.slice(0, 120), note: event.time };
}

export function suggestionsFrom(calendars: { source: Source; events: CalendarEvent[] }[], phrases: Phrase[]): Suggestion[] {
  const list: Suggestion[] = [];
  const add = (key: string, user_id: string, date: string, title: string, note: string | null) => list.push({ event_key: key, user_id, date, title, note });
  const ownerOf = new Set(calendars.filter((c) => c.source.kind === "own").map((c) => c.source.user_id));
  const jobs: { day: string; id: string; users: string[]; title: string; note: string | null }[] = [];
  const studio: { day: string; id: string; users: string[]; title: string; note: string | null; namesSomeone: boolean }[] = [];
  const words = (t: string) => new Set(t.toLowerCase().match(/\p{L}{4,}/gu) || []);
  for (const { source, events } of calendars) {
    for (const e of events) {
      if (NOT_WORK.test(e.title)) continue;
      if (source.kind === "jobs") { const j = forJobs(e, phrases); if (j) jobs.push({ day: e.day, id: e.id, ...j }); }
      if (source.kind === "studio") studio.push({ day: e.day, id: e.id, ...forStudio(e, phrases) });
    }
  }
  studio.forEach((s) => s.users.filter((u) => !ownerOf.has(u)).forEach((u) => add("studio:" + s.id, u, s.day, s.title, s.note)));
  jobs.forEach((j) => j.users.filter((u) => !ownerOf.has(u)).forEach((u) => {
    // "X shoot onair" only repeats the booking of that day.
    if (/^shoot\b/i.test(j.title) && [...studio, ...jobs].some((o) => o !== j && o.day === j.day && o.users.includes(u) && !/assistant|^shoot\b/i.test(o.title))) return;
    // The same job written twice on one day.
    const twice = list.find((s) => s.user_id === u && s.date === j.day && s.event_key.startsWith("jobs:") && [...words(s.title)].filter((w) => words(j.title).has(w)).length > 1);
    if (!twice) add("jobs:" + j.id, u, j.day, j.title, j.note);
  }));
  // A colleague who keeps their own calendar is followed there. Only titles that start with an agreed word are used.
  for (const { source, events } of calendars) {
    const starts = (source.starts_with || []).filter((s) => s.trim());
    if (source.kind !== "own" || !source.user_id || !starts.length) continue;
    const begins = new RegExp(`^(?:${starts.map((s) => escape(s.trim())).join("|")})(?!\\p{Script=Han})`, "iu");
    for (const e of events) {
      if (!begins.test(e.title.trim()) || NOT_WORK.test(e.title)) continue;
      const onair = /^onair/i.test(e.title.trim());
      const same = onair
        ? studio.filter((s) => s.day === e.day && (!s.namesSomeone || s.users.includes(source.user_id!))).map((s) => [s.note, s.title.match(/\d+\s*mins?/i)?.[0]].filter(Boolean).join(" · "))
        : jobs.filter((j) => j.day === e.day && j.users.includes(source.user_id!)).map((j) => j.title);
      add("own:" + e.id, source.user_id, e.day, tidy(e.title).slice(0, 120), same.length ? same.sort().join(", ").slice(0, 200) : null);
    }
  }
  return list.sort((a, b) => a.date.localeCompare(b.date) || a.event_key.localeCompare(b.event_key));
}

// Assistant lines with a name that is not on the list: a new colleague, or a slip of the keyboard.
const PLAIN = /\b(?:assistant|onair|studio|workshop|wedding|ceremony|banquet|demo|shoot(?:ing)?|full|half|day|pre|post|expo|morning|afternoon|evening|am|pm|nn|only|for|at|the|to|from|need|with|by|billy)\b/gi;
export function unknownNames(calendars: { source: Source; events: CalendarEvent[] }[], phrases: Phrase[]): Unknown[] {
  const list: Unknown[] = [];
  for (const { source, events } of calendars) {
    if (source.kind !== "jobs") continue;
    for (const e of events) {
      if (!/assistant|助手/i.test(e.title) || NOT_WORK.test(e.title)) continue;
      const line = e.title.replace(/[（]/g, "(").replace(/[）]/g, ")").split(/[：:](?!\d)/)[0];
      const { found, left } = namesIn(line, phrases);
      const words = left.replace(TIMES, " ").replace(/\([^)]*\)/g, " ").replace(PLAIN, " , ").split(/[^\p{L}\d'. -]+|\s(?:and|-)\s|\s-|-\s/iu)
        .map((w) => tidy(w)).filter((w) => /^[a-z]/i.test(w) && w.length <= 40);
      const add = (word: string) => list.push({ event_key: "jobs:" + e.id, date: e.day, title: e.title.trim().slice(0, 120), word });
      if (words.length) [...new Set(words)].forEach(add);
      else if (!found.length) add("");
    }
  }
  return list;
}
