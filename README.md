# Gather — Event Ticket Booking System

An Incubyte assessment project using React, TypeScript, Tailwind CSS, Express and MongoDB. Users discover events, book tickets and cancel their own bookings; admins manage events and seat availability.

**Implemented:** authentication, role-based access, event CRUD/search, ticket booking, booking history and cancellation. See [reports/TEST-REPORT.md](reports/TEST-REPORT.md) for verified results and limitations, and [SUBMISSION.md](SUBMISSION.md) for the final checklist. A live deployment is not included and is optional in the assessment.

## Quick start (macOS, Linux or Windows)

Prerequisites: Node.js 24 LTS, npm, and either Docker Desktop (for local MongoDB) or a MongoDB Atlas connection. The archive includes its new `.git` repository and actual test-first commits. Extract hidden files too; use `git log --oneline` to inspect the history.

From the project root:

```bash
npm ci
cp -n server/.env.example server/.env
```

On PowerShell use `Copy-Item server/.env.example server/.env` instead of `cp`.

Generate a JWT secret and paste it into `server/.env` as `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

For local MongoDB (persistent Docker volume, single-node replica set):

```bash
docker compose up -d --wait
npm run dev
```

Open **http://localhost:5173**. API runs at **http://localhost:5003**. Vite proxies `/api` to port 5003. Keep this port unless you also change `client/vite.config.ts`. Local development MongoDB is exposed only on 127.0.0.1 and has no database authentication; do not reuse this compose configuration on a public server. `docker compose down` stops MongoDB while retaining data. Booking and cancellation require a replica set or a transaction-capable Atlas cluster; a standalone local mongod is not sufficient.

**Atlas alternative:** Set `MONGODB_URI` in `server/.env` to your own Atlas connection string with a database name, configure the database user/network access in Atlas, then run `npm run dev`. Skip Docker. Never paste database credentials into Git or public prompts.

No events are inserted automatically. For a new database, register, promote your account, then create an event through the UI. Existing Phase 1 users and events remain available when you reuse the same database URI; do not register or promote the account again unnecessarily.

## Make your account an admin

1. Register normally through the application. All registrations become `user`, even if a malicious request sends `role: "admin"`.
2. Promote your registered email from the project root:

```bash
npm run admin -w server -- your-email@example.com
```

3. Refresh the browser. Open **Manage events**, then **Create event**.

Alternatively use MongoDB Compass: connect to the same database, open `users`, find your email and change `role` from `user` to `admin`. No public admin-registration endpoint exists. The backend reads the current role from MongoDB on every authenticated request. The UI refreshes its user details on page reload.

Suggested first event: code `MUSIC001`, name `Live Music Night`, venue `Indore Arena`, category `concert`, a future date/time, price `500`, seats `100`. Create a second ordinary account to verify the role separation.

## Commands

| Command                            | Purpose                                                                                            |
| ---------------------------------- | -------------------------------------------------------------------------------------------------- |
| `npm run dev`                      | Run frontend and backend together                                                                  |
| `npm test`                         | HTTP behaviour tests with mocked repositories; no MongoDB required                                 |
| `npm run test:coverage`            | Coverage for that suite; reports in `reports/coverage/`                                            |
| `npm run test:integration`         | Real MongoDB replica-set tests; downloads a MongoDB binary unless an external test URI is supplied |
| `npm run typecheck`                | Strict TypeScript checks for server and client                                                     |
| `npm run build`                    | Compile backend and generate production frontend assets                                            |
| `npm run format:check`             | Check formatting                                                                                   |
| `npm run admin -w server -- email` | Promote an existing account                                                                        |

Integration tests use disposable real MongoDB processes with the WiredTiger storage engine, provided by `mongodb-memory-server`; production always uses `MONGODB_URI` and persistent MongoDB. The test library name does not mean the app uses an in-memory production database.

**Environment limitation:** the build workspace blocks MongoDB startup (`open: Operation not permitted` on MongoDB 7; CPU information unavailable on MongoDB 8). Real-database integration checks have been authored but cannot be marked passed here. Run them locally or in the included GitHub Actions workflow before final submission. Unit/API test results do not establish database concurrency correctness. See `reports/TEST-REPORT.md` for exact validation results.

To use your own disposable test server instead of downloading MongoDB:

```bash
TEST_MONGODB_URI='mongodb://127.0.0.1:27017/?replicaSet=rs0' npm run test:integration
```

PowerShell: `$env:TEST_MONGODB_URI='mongodb://127.0.0.1:27017/?replicaSet=rs0'`, then `npm run test:integration`.

Tests use dedicated databases `ticket_auth_test`, `ticket_events_test` and `ticket_bookings_test` and clear their collections. **Never point test configuration at shared or production data.**

## Browser checks

Start the frontend with `npm run dev -w client` in another terminal. Then:

```bash
npx playwright install chromium
npm run test:ui
```

These checks intercept API calls using explicit fixtures and exercise navigation, auth forms, admin CRUD, seat additions, booking totals/errors, My Bookings, cancellation, started/sold-out states and mobile layout. They do not require MongoDB and are not live end-to-end tests. To use an installed Chromium, set `CHROMIUM_PATH` to its executable. Screenshots and `reports/ui-checks.json` are regenerated.

## API reference

Requests and responses use JSON. Protected routes require `Authorization: Bearer <token>`. Login/register return `{ token, user: { id, name, email, role } }`; passwords are never returned. Errors use `{ message, errors?: [{ field, message }] }`.

| Method | Endpoint                    | Permission                                   |
| ------ | --------------------------- | -------------------------------------------- |
| GET    | `/api/health`               | Public liveness only; does not probe MongoDB |
| POST   | `/api/auth/register`        | Public                                       |
| POST   | `/api/auth/login`           | Public                                       |
| GET    | `/api/auth/me`              | Logged in                                    |
| GET    | `/api/events`               | Logged in; upcoming only by default          |
| GET    | `/api/events/search`        | Logged in                                    |
| POST   | `/api/events`               | Admin                                        |
| PUT    | `/api/events/:id`           | Admin                                        |
| DELETE | `/api/events/:id`           | Admin                                        |
| POST   | `/api/events/:id/add-seats` | Admin                                        |

Phase 2 endpoints (all authenticated):

| Method | Endpoint                   | Behaviour                                                      |
| ------ | -------------------------- | -------------------------------------------------------------- |
| POST   | `/api/events/:id/book`     | Body `{ "tickets": 2 }`; returns 201 with `{ booking, event }` |
| GET    | `/api/bookings/me`         | Returns only the current user's bookings with event details    |
| POST   | `/api/bookings/:id/cancel` | Owner only, before event starts; returns `{ booking, event }`  |

Admins can book their own tickets, but cannot cancel another user's booking. Booking requests reject unknown fields, fractional/zero/negative counts, insufficient seats and started events. Invalid inputs return 400; missing records 404; insufficient seats and repeat cancellation 409; another user's cancellation 403. The client disables invalid/sold-out/started actions and displays backend errors.

Event creation body:

```json
{
  "eventCode": "MUSIC001",
  "name": "Live Music Night",
  "venue": "Indore Arena",
  "category": "concert",
  "dateTime": "2030-06-15T18:00:00+05:30",
  "ticketPrice": 500,
  "seatsAvailable": 100
}
```

`PUT` accepts a nonempty subset of event details, excluding `seatsAvailable`. Use the separate add-seats endpoint with `{ "seats": 50 }`; direct availability edits are blocked to avoid overwriting later booking changes. Codes are unique case-insensitively by uppercase normalization plus a unique database index. Prices accept up to two decimal places; UI currency is INR. Categories: `concert`, `conference`, `sports`, `theatre`. Seat counts are integers from 0 to 10,000,000; add-seats requires at least 1. These upper bounds and code normalization are documented design choices.

Search parameters: `name`, `venue`, `category`, `dateFrom`, `dateTo`, `minPrice`, `maxPrice`. Name/venue use literal case-insensitive substring matching. Filters combine with AND. Dates accept ISO timestamps with timezone or `YYYY-MM-DD` (UTC full-day boundary for date-only end dates). The frontend converts local date filters into ISO timestamps. Invalid/reversed ranges return 400. Admins can use `includePast=true` to manage older events. All lists sort by date/time.

Events with booking history (including cancelled bookings) cannot be deleted. Historical events may be created/edited, but discovery shows only upcoming events and booking rejects started events.

## Booking consistency

- A MongoDB transaction conditionally decrements available seats, increments reserved seats and permanent booking count, and saves the booking. Failure aborts the whole transaction.
- Booking records snapshot `unitPrice` and `totalPrice`; later event price edits do not change existing totals. Totals are calculated in integer paise and rejected if they exceed safe integer precision. The booking confirmation shows the actual saved total.
- Cancellation checks ownership/status, conditionally changes confirmed to cancelled, and restores seats within the same transaction. Retries recheck status and time; a second successful restoration is not permitted.
- `bookingCount` is never decremented. Deletion requires zero or absent booking count. Booking and deletion write the same event document, so competing operations cannot commit an orphaned booking. The extra history query preserves legacy history too.
- `reservedSeats` ensures capacity includes confirmed tickets. Admin seat additions cannot consume capacity needed to restore cancelled tickets. Existing Phase 1 events can omit these new counters; query guards use missing-value defaults and booking increments initialize them. No migration is needed for the supplied Phase 1 data model (which had no booking API).
- Each valid booking request intentionally creates a separate booking. The UI disables its submit button while waiting. If the booking response is lost, it directs the user to check My Bookings before retrying; server-side booking idempotency keys are not implemented.

Real concurrency/rollback tests are included but were blocked by this workspace's MongoDB startup restrictions. Passing mocks are not proof of transaction correctness; run the integration suite before submission. Payment processing, assigned seat maps and refunds are outside this assessment's required scope.

## Project structure

```text
client/src/
  api.ts                 Axios, session-expiry handling, error messages
  auth.tsx               Auth context and protected routes
  pages/AuthPage.tsx      Login and registration
  pages/EventsPage.tsx    Discovery, filters and event cards
  pages/AdminPage.tsx     CRUD, add-seats and confirmation dialogs
  pages/BookingsPage.tsx  Personal history and cancellation
  components/            Shared dialog and booking form
  hooks/useClock.ts      Started-event UI updates
  utils/format.ts        Shared date/currency formatting
server/src/
  app.ts                 Express setup and routes
  auth.ts                JWT, role checks and authentication routes
  events.ts              Event routes and database operations
  event-validation.ts    Zod schemas and filter rules
  bookings.ts            Personal booking routes
  services/bookings.ts   Transactional booking and cancellation
  models/                User, Event and Booking
  errors.ts              Consistent API errors
  index.ts               Database connection and server startup
  admin.ts               Local admin-promotion utility
server/tests/            Unit/API and real-database integration suites
reports/                 TDD output, build/coverage reports and UI checks
prompts/                 Required complete AI histories (pending export)
```

Event routes stay small; booking/cancellation business logic lives in transaction services. Shared dialogs and formatting avoid duplicating UI behaviour. Authentication uses bcrypt, expiring HS256 JWTs, role checks on the server, input allowlists, and an authentication rate limit. Tokens live in sessionStorage, survive page reload and are cleared on logout/tab closure; they remain accessible to page JavaScript. A production deployment should evaluate HttpOnly-cookie authentication and corresponding CSRF controls. No secrets are included in this archive.

## Manual verification

1. Log in with an ordinary account and book 2 tickets for a future event with 10 seats. Verify 8 seats remain.
2. Open My Bookings and verify quantity, event details, saved price and confirmed status.
3. Change the event price as admin; the existing booking total must remain unchanged.
4. Cancel the booking before start; confirm 10 seats are available again and the booking remains visible as cancelled.
5. Verify another account cannot see/cancel that booking, and a cancelled booking cannot be cancelled twice.
6. Try unavailable quantities and past/sold-out events. Use integration tests for simultaneous buyers, double cancellation, rollback and booking/deletion races.

## TDD and development history

Phase 2 adds a service-test red commit, a transactional implementation green commit, route tests, UI checks and refactoring. The original fresh repository preserves real red/green steps: failing authentication HTTP tests, authentication implementation, refactor; failing event behaviour tests, event implementation, refactor. Red and green command outputs are in `reports/`. The initial attempt to run database tests failed during environment setup; that is recorded as a blocked integration run, not misrepresented as a behavioural red test. Frontend browser checks use explicit API fixtures and are not end-to-end database verification.

## Screenshots

Screenshots in `reports/screenshots/` show the rendered application. Event/admin screenshots use browser-test fixtures because MongoDB cannot start in this build workspace. The shipped app has no mock-data fallback: its runtime calls the actual backend.

![Login screen](reports/screenshots/login-desktop.png)
![Event discovery with test fixtures](reports/screenshots/events-desktop.png)
![Admin with test fixtures](reports/screenshots/admin-desktop.png)
![Mobile event discovery with test fixtures](reports/screenshots/events-mobile.png)
![My Bookings with test fixtures](reports/screenshots/bookings-desktop.png)
![Mobile My Bookings with test fixtures](reports/screenshots/bookings-mobile.png)

## My AI Usage

**Tool:** ChatGPT (Codex coding environment).

**Usage:** Discussed the assessment, divided development into phases, selected the stack, generated project scaffolding, wrote tests before backend route implementations, implemented authentication/event logic, transactional booking/cancellation services and React screens, diagnosed environment issues, reviewed validation rules, created documentation and ran automated checks. AI-assisted commits include `Co-authored-by: ChatGPT <AI@users.noreply.github.com>`.

**Reflection (draft based on my work in this conversation):** I used ChatGPT to understand the requirements, plan the work and generate much of the implementation and tests. I ran the application locally, configured MongoDB Atlas and the environment variables, promoted my account to admin and tested the user/admin flows. Debugging the configuration helped me distinguish `.env` from `.env.example`, database credentials from application login, and frontend startup from backend connectivity. AI helped me move faster, but the automated test report still distinguishes mocked checks from real database verification. I manually checked the main flows; I have not claimed that the full real-database concurrency suite passed.

This reflection is prepared from the candidate's reported actions and should be reviewed before submission.

**Required history still pending:** Export this entire ChatGPT conversation and every other assessment AI session into `prompts/`, or add their public share links. Do not summarize or edit the transcripts except allowed redactions. This environment cannot automatically export the whole ChatGPT conversation. The existing `prompts/README.md` is a checklist, not the required history.

## Submission

Submit a public GitHub repository URL or a verified Git bundle. The included Git history preserves the development commits and AI co-author trailers. Deployment is optional. Before submitting, ensure the complete AI conversation is accessible via the public link in `prompts/`; a private `/c/` URL does not satisfy that requirement.

```bash
git bundle create ../Mayank-Gupta.bundle --all
git bundle verify ../Mayank-Gupta.bundle
```

To review a bundle in a separate folder:

```bash
git clone Mayank-Gupta.bundle event-ticket-review
```

The bundle includes only committed files. It excludes `.env`, dependencies and build output. Setup instructions and application screenshots are in this README; the test report and test-first evidence are in `reports/`.
