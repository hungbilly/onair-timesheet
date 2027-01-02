// A copy of src/lib/suggestions.ts. Change it there, then run npm run check:shared -- --copy in mobile/.
type TimeEntry = { id: string; user_id: string; date: string; work_type: "hourly" | "job"; job_description: string; hourly_rate: number | null; job_rate: number | null };

export type Suggestion = { event_key: string; user_id: string; date: string; title: string; note: string | null; dismissed_at: string | null };

// Words that say what kind of work it was. Names of clients and places are not used to compare.
const WORK = ["assistant", "studio", "onair", "wedding", "ceremony", "banquet", "full", "half", "day", "pre", "deluxe", "signature", "platinum", "timeless", "grand", "harmony", "sonnet",
  "mini", "muse", "maternity", "family", "portrait", "personal", "flash", "xmas", "demo", "workshop", "expo", "post", "style"];
export function workWords(text: string) {
  const t = text.toLowerCase().replace(/x['’]?mas/g, "xmas").replace(/助手/g, " assistant ").replace(/pregnancy/g, "maternity").replace(/shooting|shoot/g, " ");
  const minutes = t.match(/(\d+)\s*min/)?.[1];
  return new Set([...WORK.filter((w) => new RegExp(`(?<![a-z])${w}(?![a-z])`).test(t)), ...(minutes ? [minutes + "min"] : [])]);
}
// "Studio" and "day" alone do not change what a job pays.
const payWords = (text: string) => [...workWords(text)].filter((w) => w !== "studio" && w !== "day").sort().join(" ");
const shared = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w));

const COMMON = new Set(["assistant", "studio", "onair"]);

// The person's own last entry for the same kind of work: it gives the way they write it, hourly or job, and the rate.
export function lastLike(title: string, recent: TimeEntry[]) {
  const words = workWords(title);
  const plain = title.trim().toLowerCase();
  let best: { entry: TimeEntry; score: number } | null = null;
  for (const entry of recent) {
    const theirs = workWords(entry.job_description || "");
    const same = shared(words, theirs);
    if (!same.length || (theirs.has("assistant") && !words.has("assistant"))) continue;
    // A wedding or ceremony is not a guess to make when the calendar does not say so.
    const more = [...theirs].filter((w) => !words.has(w));
    const score = same.length * 2 - more.reduce((n, w) => n + (COMMON.has(w) ? 0.25 : 1), 0) + (entry.job_description.trim().toLowerCase() === plain ? 1 : 0);
    if (!best || score > best.score) best = { entry, score };
  }
  return best && best.score > 0 ? best.entry : null;
}

const plainText = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();
// "2.5" in "Onair 2.5" is an amount of work, so its rate is not the usual one. Clock times are not.
const hasAmount = (text: string) => /\d/.test(text.replace(/\d{1,2}:\d{2}/g, "").replace(/\d+\s*min\w*/gi, ""));

// A job's rate is only filled in from the same kind of job, because a wrong amount that looks right is easily saved.
function usualJobRate(suggestion: Suggestion, recent: TimeEntry[]) {
  // A plain "Onair" lists that day's bookings as its note. Anything but one 60-minute booking pays differently.
  if (/^onair/i.test(suggestion.title) && suggestion.note && !/min/i.test(suggestion.title) && !/^[^,]*\b60\s*min[^,]*$/i.test(suggestion.note)) return null;
  const jobs = recent.filter((e) => e.work_type === "job" && e.job_rate && e.job_description);
  const kind = payWords(suggestion.title);
  return (jobs.find((e) => plainText(e.job_description) === plainText(suggestion.title))
    || jobs.find((e) => kind && payWords(e.job_description) === kind && !hasAmount(e.job_description)))?.job_rate ?? null;
}

export type FormStart = { date: string; type: TimeEntry["work_type"]; description: string; rate: number | null; note: string | null };

// What the form starts with. The times are left for the person to fill in.
export function startFrom(suggestion: Suggestion, recent: TimeEntry[]): FormStart {
  const like = lastLike(suggestion.title, recent);
  const assistant = workWords(suggestion.title).has("assistant");
  const type: TimeEntry["work_type"] = like?.work_type || (assistant ? "hourly" : "job");
  const rate = type === "hourly" ? recent.find((e) => e.work_type === "hourly" && e.hourly_rate)?.hourly_rate ?? null : usualJobRate(suggestion, recent);
  const theirWords = like?.job_description.replace(/\([^)]*\d[^)]*\)/g, "").trim();
  return { date: suggestion.date, type, rate, description: assistant && theirWords ? theirWords : suggestion.title, note: suggestion.note };
}

// Suggestions with no entry yet. One entry can cover several of the same kind, such as two demos in a morning.
export function openSuggestions(all: Suggestion[], entries: Pick<TimeEntry, "user_id" | "date" | "job_description">[]) {
  const days = new Map<string, Suggestion[]>();
  all.filter((s) => !s.dismissed_at).forEach((s) => days.set(s.user_id + s.date, [...(days.get(s.user_id + s.date) || []), s]));
  const open: Suggestion[] = [];
  days.forEach((list) => {
    const done = entries.filter((e) => e.user_id === list[0].user_id && e.date === list[0].date);
    if (done.length >= list.length) return;
    list.forEach((s) => {
      const words = workWords(s.title);
      if (!done.some((e) => shared(words, workWords(e.job_description || "")).length)) open.push(s);
    });
  });
  return open.sort((a, b) => b.date.localeCompare(a.date));
}
