# Timesheet mobile app

Expo SDK 58, Expo Router, TypeScript. It uses the same Supabase project, accounts and database rules as the website; nothing in the database changed for it.

| Who | Tabs |
| --- | --- |
| Staff | Hours (with jobs suggested from the calendar), Expense (camera, photo or PDF receipt), Account |
| Admin and manager | Payroll (check and approve), Bills, More |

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

## TestFlight

The bundle ID is `com.billyonair.timesheet`. Decide on it before the first upload; it cannot change afterwards.
Then `npx eas-cli@latest init` and `npx eas-cli@latest build --platform ios --profile production`.
