# Upgrade your working Phase 1 project

This archive contains the complete updated frontend/backend and preserves the original Git history. It does not contain your `.env`, credentials, node_modules or MongoDB data. Keep your working Phase 1 folder as a backup. Extract the new archive to `~/Desktop/event-ticket-booking-phase2`.

## 1. Stop the old frontend and backend

Press Ctrl+C in both old running terminals to avoid Vite/process/port conflicts. Do not run Phase 1 and Phase 2 simultaneously against the same database: Phase 1 does not know the new booking counters/deletion guard.

## 2. Copy your working configuration and install dependencies

For your existing Mac folder names:

```bash
cd ~/Desktop/event-ticket-booking-phase2
cp -n ../event-ticket-booking-phase1/server/.env server/.env
npm ci
```

If your old folder has a different name, adjust only the source path. Copy the actual `.env`, NOT `.env.example`. Keep the same MONGODB_URI including database name. Your existing users, admin role and events live in Atlas and will remain available; no reset or reseed is performed. Do not share the file or commit it.

If you have unshared source changes or a linked Git remote, retain them in your old folder and merge the updated source into that repository rather than replacing its `.git`. This archive's Git history includes the original Phase 1 and new Phase 2 commits.

## 3. Backend — terminal 1

```bash
cd ~/Desktop/event-ticket-booking-phase2/server
npm run dev
```

Wait for `API listening on http://localhost:5003`. Atlas supports the transactions needed by this implementation. For local MongoDB, use the supplied replica-set Docker Compose configuration; standalone MongoDB cannot run these transactions.

## 4. Frontend — terminal 2

```bash
cd ~/Desktop/event-ticket-booking-phase2/client
npm run dev
```

Open http://127.0.0.1:5173 and log in. You should see Book tickets on event cards and My Bookings in navigation. Already-sold-out/started events have a disabled button.

Alternatively, one `npm run dev` from the new project ROOT starts both services. Use either that combined command or the separate-terminal approach, not both.

## 5. First live check

Create a future event with 10 seats. Book 2 tickets. Expect 8 seats and one confirmed entry in My Bookings. Cancel it before start. Expect 10 seats and cancelled status. No payment gateway is required. Event deletion is blocked once any booking history exists.

From the new project root run:

```bash
npm test
npm run test:integration
npm run typecheck
npm run build
```

The default integration command launches disposable local MongoDB test databases, not your application database. It may download a binary on first run. The new code passed unit/API and browser-fixture tests here, but real MongoDB integration was blocked by the build host. Run the integration suite on your Mac or CI before treating concurrency as verified.

## Submission items still pending

Export this complete ChatGPT session and every other AI session into `prompts/` (or include public share links), with only permitted redactions. Complete your own AI reflection and final validation. Do not treat the supplied history checklist as a transcript.
