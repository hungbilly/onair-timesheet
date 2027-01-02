-- Run once, after the function timesheet-reminders is deployed. Times are UTC: 12:00 is 8 pm in Hong Kong.
-- To stop: select cron.unschedule('timesheet-reminders'); select cron.unschedule('timesheet-reminders-receipts');
select cron.schedule('timesheet-reminders', '0 12 * * *', $$
  select net.http_post(
    url := 'https://gnbxsemhjiatjtwisywz.supabase.co/functions/v1/timesheet-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-run-key', (select run_key from public.reminder_settings)),
    body := '{"mode":"send"}'::jsonb, timeout_milliseconds := 30000);
$$);
select cron.schedule('timesheet-reminders-receipts', '20 12 * * *', $$
  select net.http_post(
    url := 'https://gnbxsemhjiatjtwisywz.supabase.co/functions/v1/timesheet-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-run-key', (select run_key from public.reminder_settings)),
    body := '{"mode":"receipts"}'::jsonb, timeout_milliseconds := 30000);
$$);
