// Called every evening by the database's schedule (see supabase/schedules/timesheet_reminders.sql), and by the app for a test notification.
import { createClient } from "npm:@supabase/supabase-js@2";
import { check, send, test } from "./run.ts";

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const same = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let different = 0;
  for (let i = 0; i < a.length; i += 1) different |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return different === 0;
};

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return answer({ error: "POST only" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const { mode } = await req.json().catch(() => ({}));
    if (mode === "test") {
      const { data } = await db.auth.getUser((req.headers.get("authorization") || "").replace(/^Bearer /i, ""));
      if (!data?.user) return answer({ error: "Not signed in" }, 401);
      return answer(await test(db, data.user.id));
    }
    const { data: settings, error } = await db.from("reminder_settings").select("run_key").single();
    if (error || !same(settings.run_key, req.headers.get("x-run-key") || "")) return answer({ error: "Not allowed" }, 401);
    if (mode === "send") return answer(await send(db));
    if (mode === "receipts") return answer(await check(db));
    return answer({ error: "Unknown mode" }, 400);
  } catch (error) {
    console.error("timesheet-reminders:", error instanceof Error ? error.message : error);
    return answer({ error: "Failed" }, 500);
  }
});
