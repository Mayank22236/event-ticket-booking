# Gather — Event Ticket Booking System

A fresh Incubyte assessment project. Phase 1 implements authentication, role-based access, event discovery and admin event management using React, TypeScript, Tailwind CSS, Express and MongoDB.

**Current scope:** register/login, protected upcoming events, search/filter, admin create/edit/delete and add seats. Ticket booking, cancellation, My Bookings and booking transactions are Phase 2. This is a Phase 1 handoff, not a final assessment submission.

## Quick start (macOS, Linux or Windows)

Prerequisites: Node.js 24 LTS, npm, and either Docker Desktop (for local MongoDB) or a MongoDB Atlas connection. The archive includes its new `.git` repository and actual test-first commits. Extract hidden files too; use `git log --oneline` to inspect the history.

From the project root:

```bash
npm ci
cp server/.env.example server/.env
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

Open **http://localhost:5173**. API runs at **http://localhost:5003**. Vite proxies `/api` to port 5003. Keep this port unless you also change `client/vite.config.ts`. Local development MongoDB is exposed only on 127.0.0.1 and has no database authentication; do not reuse this compose configuration on a public server. `docker compose down` stops MongoDB while retaining data. The replica set is ready for Phase 2 transactions.

**Atlas alternative:** Set `MONGODB_URI` in `server/.env` to your own Atlas connection string with a database name, configure the database user/network access in Atlas, then run `npm run dev`. Skip Docker. Never paste database credentials into Git or public prompts.

No events are inserted automatically. Register, promote your account, then create an event through the UI.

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

Tests use dedicated databases `ticket_auth_test` and `ticket_events_test` and clear their collections. **Never point test configuration at shared or production data.**

## Browser checks

Start the frontend with `npm run dev -w client` in another terminal. Then:

```bash
npx playwright install chromium
npm run test:ui
```

These checks intercept API calls using explicit fixtures and exercise navigation, auth forms, admin CRUD, seat additions and mobile layout. They do not require MongoDB and are not live end-to-end tests. To use an installed Chromium, set `CHROMIUM_PATH` to its executable. Screenshots and `reports/ui-checks.json` are regenerated.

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

Events with booking history cannot be deleted. Phase 2 must make booking/deletion coordination transactional; the current pre-check is not a concurrency guarantee for future booking writes. Historical events may be created/edited, but normal discovery only shows upcoming events. Booking of started/past events will be rejected in Phase 2.

## Project structure

```text
client/src/
  api.ts                 Axios, session-expiry handling, error messages
  auth.tsx               Auth context and protected routes
  pages/AuthPage.tsx      Login and registration
  pages/EventsPage.tsx    Discovery, filters and event cards
  pages/AdminPage.tsx     CRUD, add-seats and confirmation dialogs
server/src/
  app.ts                 Express setup and routes
  auth.ts                JWT, role checks and authentication routes
  events.ts              Event routes and database operations
  event-validation.ts    Zod schemas and filter rules
  models/                User, Event and Phase 2 Booking foundation
  errors.ts              Consistent API errors
  index.ts               Database connection and server startup
  admin.ts               Local admin-promotion utility
server/tests/            Unit/API and real-database integration suites
reports/                 TDD output, build/coverage reports and UI checks
prompts/                 Required complete AI histories (pending export)
```

Phase 1 keeps modules small and directly uses Mongoose. Phase 2 should extract booking business logic into services and use transactions. Authentication uses bcrypt, expiring HS256 JWTs, role checks on the server, input allowlists, and an authentication rate limit. Tokens live in sessionStorage, survive page reload and are cleared on logout/tab closure; they remain accessible to page JavaScript. A production deployment should evaluate HttpOnly-cookie authentication and corresponding CSRF controls. No secrets are included in this archive.

## TDD and development history

The fresh repository preserves real red/green steps: failing authentication HTTP tests, authentication implementation, refactor; failing event behaviour tests, event implementation, refactor. Red and green command outputs are in `reports/`. The initial attempt to run database tests failed during environment setup; that is recorded as a blocked integration run, not misrepresented as a behavioural red test. Frontend browser checks use explicit API fixtures and are not end-to-end database verification.

## Screenshots

Screenshots in `reports/screenshots/` show the rendered application. Event/admin screenshots use browser-test fixtures because MongoDB cannot start in this build workspace. The shipped app has no mock-data fallback: its runtime calls the actual backend.

![Login screen](reports/screenshots/login-desktop.png)
![Event discovery with test fixtures](reports/screenshots/events-desktop.png)
![Admin with test fixtures](reports/screenshots/admin-desktop.png)
![Mobile event discovery with test fixtures](reports/screenshots/events-mobile.png)

## My AI Usage

**Tool:** ChatGPT (Codex coding environment).

**Usage:** Discussed the assessment, divided development into phases, selected the stack, generated project scaffolding, wrote tests before backend route implementations, implemented authentication/event logic and React screens, diagnosed environment issues, reviewed validation rules, created documentation and ran automated checks. AI-assisted commits include `Co-authored-by: ChatGPT <AI@users.noreply.github.com>`.

**Reflection:** AI sped up implementation and edge-case enumeration. The MongoDB startup failure demonstrates why generated code and passing mocks are insufficient evidence of integration correctness. The handoff distinguishes verified HTTP/build/UI behaviour from database checks still to be run. This text describes the assistant's contribution; Mayank should add his own review, changes and reflection after running and understanding the project. Do not claim to have manually performed work that was AI-generated.

**Required history still pending:** Export this entire ChatGPT conversation and every other assessment AI session into `prompts/`, or add their public share links. Do not summarize or edit the transcripts except allowed redactions. This environment cannot automatically export the whole ChatGPT conversation. The existing `prompts/README.md` is a checklist, not the required history.

## Remaining before the full assessment submission

- Run the real MongoDB integration tests and manually verify both roles against the database.
- Complete Phase 2 booking/cancellation/My Bookings and transaction/concurrency tests.
- Complete Phase 3 polishing and final tests/screenshots/report.
- Add every complete AI conversation and your own reflection.
- Submit a public GitHub repository or verified Git bundle. Deployment is optional.

To create a bundle after committing your final work:

```bash
git bundle create Mayank-Gupta.bundle --all
git bundle verify Mayank-Gupta.bundle
```
