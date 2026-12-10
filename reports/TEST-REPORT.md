# Phase 1 validation report

Validated on 11 December 2026 (Asia/Kolkata).

| Check | Result | Scope / limitation |
| --- | --- | --- |
| Backend HTTP behaviour | 52 passed | Vitest + Supertest with explicit mocked repositories |
| Backend statement coverage | 91.25% | Excludes startup and admin CLI; not proof of database integration |
| Backend branch coverage | 89.65% | Same isolated suite |
| Backend line coverage | 91.78% | Same isolated suite |
| TypeScript | Passed | Frontend and backend, strict mode |
| Production build | Passed | Express server compilation and Vite React build |
| Formatting | Passed | Prettier |
| Browser UI | 13 passed | Chromium, explicit API fixtures; no live database |
| Real MongoDB integration | BLOCKED | 37 tests skipped because both suites failed in setup |
| GitHub CI | Configured, not run remotely | Repository has not been pushed |

## Browser checks

- Unauthenticated admin route redirects to login
- Login API errors are visible
- Admin login reaches event management
- Create event sends numeric values and ISO time
- Add seats uses dedicated endpoint
- Editing preserves seat availability
- Delete requires explicit confirmation; Cancel preserves event
- Category filter refreshes events
- Empty search state is displayed
- 390px discovery layout has no horizontal overflow
- Logout clears session
- Normal user registration hides admin navigation and guards admin routes
- No uncaught browser JavaScript errors

No uncaught browser JavaScript errors occurred in the successful run. Desktop and 390px mobile screenshots are in `screenshots/`. Fixtures are only in the browser test; the application calls the actual REST API at runtime.

The browser checks revealed a login redirect race: after returning from a protected admin URL, the signed-in redirect could overwrite the intended admin destination with `/events`. The redirect now uses the same authorized destination and the browser check passes.

## Database limitation and next verification

MongoDB 8 could not read CPU information in this host. MongoDB 7.0.24 failed during initialization with `open: Operation not permitted` (exit 100). The suites remain real MongoDB tests and have not been replaced with claims based on mocks. `integration.txt` preserves the blocked run. On a normal host, run `npm run test:integration`, optionally with an isolated `TEST_MONGODB_URI`, or use the included CI workflow. Verify both roles through the running app before final submission.

Database uniqueness and concurrent seat updates are implemented using a unique index and a conditional atomic `$inc`, and their integration tests are authored; correctness against a live MongoDB server is still unverified here. Docker Compose, Atlas connection setup and the admin promotion CLI have not been executed against a working database in this host.

## TDD evidence

- Authentication HTTP red: 16 failing tests before route implementation.
- Authentication HTTP green: 16 passing tests after implementation.
- Event HTTP red: 35 failing, 17 passing across the combined suite before event implementation.
- Combined green: 52 passing tests after event implementation.
- Refactoring preserved the passing suite.

See the matching red/green text files and actual Git commit history. The initial database startup failure is an environment failure, not a valid behavioural red result.

## Scope and handoff

Phase 1 source is implemented. Booking, cancellation and My Bookings are deliberately left for Phase 2. `prompts/README.md` explains the required complete ChatGPT export, which is still pending; no transcript has been fabricated. This is not a final submission-ready assessment.
