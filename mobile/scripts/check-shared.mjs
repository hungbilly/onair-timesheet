// The app counts pay with the same files as the website. This stops with an error when a copy is no longer the same.
// After changing one of these files on the website: npm run check:shared -- --copy
import { copyFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const files = ["lib/timesheet.ts", "lib/suggestions.ts", "lib/payroll.ts", "types/index.ts", "utils/dateUtils.ts", "integrations/supabase/types.ts"];
const web = (f) => fileURLToPath(new URL(`../../src/${f}`, import.meta.url));
const app = (f) => fileURLToPath(new URL(`../src/${f}`, import.meta.url));

if (process.argv.includes("--copy")) files.forEach((f) => copyFileSync(web(f), app(f)));
const changed = files.filter((f) => readFileSync(web(f), "utf8") !== readFileSync(app(f), "utf8"));
if (changed.length) {
  console.error("Not the same as the website:\n  " + changed.join("\n  "));
  process.exit(1);
}
console.log(`${files.length} shared files are the same as the website.`);
