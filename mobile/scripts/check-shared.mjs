// The app and the reminder function count with the same files as the website. This stops with an error when a copy is no longer the same.
// After changing one of these files on the website: npm run check:shared -- --copy
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (path) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const read = (path) => { try { return readFileSync(at(path), "utf8"); } catch { return ""; } };
const copies = ["lib/timesheet.ts", "lib/suggestions.ts", "lib/payroll.ts", "types/index.ts", "utils/dateUtils.ts", "integrations/supabase/types.ts"]
  .map((f) => ({ path: `mobile/src/${f}`, text: read(`src/${f}`) }));
// The function runs on its own, without the website's folders, so it brings the one type it needs.
const TYPE = 'import type { TimeEntry } from "@/types";';
copies.push({
  path: "supabase/functions/timesheet-reminders/suggestions.ts",
  text: "// A copy of src/lib/suggestions.ts. Change it there, then run npm run check:shared -- --copy in mobile/.\n"
    + read("src/lib/suggestions.ts").replace(TYPE, 'type TimeEntry = { id: string; user_id: string; date: string; work_type: "hourly" | "job"; job_description: string; hourly_rate: number | null; job_rate: number | null };'),
});

if (process.argv.includes("--copy")) copies.forEach((c) => writeFileSync(at(c.path), c.text));
const changed = copies.filter((c) => read(c.path) !== c.text);
if (changed.length) {
  console.error("Not the same as the website:\n  " + changed.map((c) => c.path).join("\n  "));
  process.exit(1);
}
console.log(`${copies.length} shared files are the same as the website.`);
