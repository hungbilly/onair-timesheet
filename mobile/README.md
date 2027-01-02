# Timesheet mobile app

Expo SDK 58, Expo Router, TypeScript. It uses the same Supabase project, accounts and database rules as the website.

| Who | Tabs |
| --- | --- |
| Staff | Hours (with jobs suggested from the calendar), Expense (camera, photo or PDF receipt), Account |
| Admin and manager | Payroll (check and approve), Check (who has filled in, reminder switch), Bills, More |

Staff accounts, Vendors, Company Income, Expenses, Profit/Loss and Export are on the website only.

## Run

```sh
cd mobile
npm install        # keep .npmrc
npm start          # or: npm run tunnel
```

Open the QR code with Expo Go. The app reads and writes **live** data.

## Check

`npm run check` compares the shared files, checks types and runs expo-doctor.

`src/lib/timesheet.ts`, `suggestions.ts`, `payroll.ts`, `src/types`, `src/utils/dateUtils.ts` and the Supabase types are exact copies of the website's files, so both count pay the same way. Change them on the website first, then run `npm run check:shared -- --copy`.

## Reminders

Every evening at 8 pm (Hong Kong) the function `supabase/functions/timesheet-reminders` compares `job_suggestions` (from the calendars) with the entries. A person with a job still missing the evening after it gets one notification, again after 2 and 4 more days, three at most. The admin is told who has and has not filled in. Jobs before the day the switch was turned on are left alone.

To put it live: apply `supabase/migrations/20270102030000_timesheet_reminders.sql`, deploy the function with JWT checking off (it checks a run key or the person's own sign-in itself), then run `supabase/schedules/timesheet_reminders.sql` once. Nothing is sent until an admin turns on the switch in Check.

Notifications need an installed build (TestFlight), not Expo Go, and the `projectId` that `eas init` writes into `app.json`.

## TestFlight

The bundle ID is `com.billyonair.timesheet`. Decide on it before the first upload; it cannot change afterwards.
Then `npx eas-cli@latest init` and `npx eas-cli@latest build --platform ios --profile production`.
