# Sweety engineering decisions

This document records decisions that protect product correctness, and the technology recommendations from architecture design.

Product requirements live in `docs/requirements.md`. Runtime design lives in `docs/architecture.md`. HTTP details live in `docs/api-contract.md`.

## Technology classification

| Technology                    | Status           | Notes                                                                                   |
| ----------------------------- | ---------------- | --------------------------------------------------------------------------------------- |
| React                         | Required         | User interface                                                                          |
| Node.js                       | Required         | Server runtime                                                                          |
| Express                       | Required         | HTTP API                                                                                |
| PostgreSQL                    | Required         | System of record                                                                        |
| bcrypt                        | Required         | Password hashing                                                                        |
| TypeScript                    | Accepted         | Used by the client and API foundation                                                   |
| Vite                          | Accepted         | Minimal React toolchain                                                                 |
| `pg` parameterized SQL        | Accepted         | Three-table schema; explicit constraints and aggregation                                |
| Zod                           | Accepted         | Authoritative request validation                                                        |
| Server sessions in PostgreSQL | Accepted         | Logout, expiry, and revocation                                                          |
| httpOnly session cookie       | Accepted         | Same-origin SPA                                                                         |
| JWT                           | Rejected for now | Revocation and XSS trade-offs are worse for this app                                    |
| Prisma                        | Rejected for now | ORM is unnecessary for the current schema                                               |
| Tailwind CSS                  | Deferred         | No current requirement                                                                  |
| TanStack Query                | Deferred         | Local React state is enough                                                             |
| React Hook Form               | Deferred         | Native forms are enough                                                                 |
| Testing libraries             | Accepted         | Vitest, Supertest, and React Testing Library for foundation checks; Playwright deferred |
| Charting libraries            | Deferred         | Charts are optional                                                                     |
| Docker Compose                | Accepted         | Dedicated local PostgreSQL 18.7 services only                                           |
| Redis                         | Deferred         | No current requirement                                                                  |
| BullMQ                        | Deferred         | No current requirement                                                                  |

TypeScript, Vite, Vitest, the React/Express foundation, PostgreSQL persistence, Zod validation, cookie sessions, reading APIs, and report APIs are in place. The React client implements authentication, the daily overview, reading management, and reports.

## Decision records

### DEC-01 — Data ownership

**Context:** Patients must see and change only their own readings and reports.

**Problem:** A client could send another user’s identifier or request another user’s record by id.

**Alternatives:** Trust client-supplied ownership; scope every operation to the authenticated identity.

**Decision:** Derive the patient identity from the authenticated session. Ignore client-supplied ownership. Apply that identity to every reading and report query.

**Reasoning:** Ownership is a product rule. It must hold even if the UI is bypassed.

**Trade-offs:** Every data operation needs the authenticated identity. Client convenience fields cannot grant access.

**Verification:** Cross-user view, edit, delete, and report tests fail closed.

### DEC-02 — Database-enforced reading rules

**Context:** Invalid slots, illegal glucose values, orphan readings, and duplicate slots must not persist.

**Problem:** Application checks alone can miss races or alternate write paths.

**Alternatives:** Application checks only; database constraints plus application checks.

**Decision:** Enforce in PostgreSQL:

- each reading belongs to an existing patient
- slot is one of the four allowed values
- glucose is an integer from 40 to 600 inclusive
- `(user, date, slot)` is unique

Application validation still returns clear errors before write when possible.

**Reasoning:** These rules are data integrity rules, independent of ORM or framework.

**Trade-offs:** Application and database checks overlap. The overlap closes race windows.

**Verification:** API tests and constraint tests both reject invalid slot, range, and duplicate slot.

### DEC-03 — Daily maximum from slots and uniqueness

**Context:** A patient may store at most four readings per day, and only one reading per slot.

**Problem:** A separate daily counter can drift from the slot rules.

**Alternatives:** Maintain a redundant daily count; derive the maximum from four slots plus uniqueness.

**Decision:** Derive the four-reading maximum from the four allowed slots and uniqueness. Do not add a second enforcement mechanism unless uniqueness cannot express the rule.

On create, if all four slots already exist, return the daily-limit error. If a free slot remains and the requested slot is already used, return the duplicate-slot error.

**Reasoning:** Four unique slots cannot produce a fifth reading.

**Trade-offs:** Error wording depends on the current set of slots. The stored data model stays simpler.

**Verification:** Duplicate-slot and fifth-reading tests assert the two messages. Same slot on another date, and the same slot for another user, remain allowed.

### DEC-04 — Concurrent duplicate submissions

**Context:** Two requests can pass application checks and still collide.

**Problem:** A uniqueness race must not create two rows or return an unhandled server error.

**Alternatives:** Serializable transactions for every write; rely on the unique constraint and map the conflict.

**Decision:** Treat the unique constraint as the final guard. Convert uniqueness conflicts into a friendly conflict response. If needed, re-read that day’s slots to choose daily-limit versus duplicate-slot wording.

**Reasoning:** The database already owns uniqueness. Mapping the conflict keeps behavior predictable.

**Trade-offs:** The API must handle constraint errors. Broad serializable transactions are unnecessary for this write pattern. Conflict wording is classified with a later owner-scoped read, so the message can theoretically differ if another request changes that date between the failed write and the re-read. The stored rows remain unique.

**Verification:** Concurrent duplicate creates store one row and return one conflict.

### DEC-05 — Calendar-date semantics

**Context:** Readings and reports use calendar dates, including future-date checks.

**Problem:** Timestamps and browser timezones can shift the calendar day.

**Alternatives:** Store timestamps; store calendar dates; take “today” from the browser; use a fixed application timezone.

**Decision:** Persist reading dates as calendar dates. Exchange them as `YYYY-MM-DD`. Reject future reading dates and future report reference dates. Evaluate “today” in Asia/Kolkata.

**Reasoning:** A reading belongs to a civil date, not an instant. A documented timezone makes “today” testable.

**Trade-offs:** Patients outside Asia/Kolkata may see a different local calendar day near midnight.

**Verification:** Tests cover invalid dates, leap day, year boundary, today, historical dates, and a future date relative to the documented timezone.

### DEC-06 — Report calculation from source readings

**Context:** Reports need highest, lowest, average to one decimal place, and count over inclusive ranges.

**Problem:** Stored aggregates can become stale after edits or deletes.

**Alternatives:** Persist aggregate tables; calculate from source readings on demand.

**Decision:** Calculate reports from the authenticated patient’s source readings at request time. Daily reports also return that date’s readings in the documented slot order. Empty ranges return count `0` and null highest, lowest, and average. Round averages half-up to one decimal place.

Month-to-date uses the first day of the selected month through the selected date. Monthly uses the complete previous calendar month, including year rollover and leap-year February.

**Reasoning:** On-demand calculation stays correct after reading changes and keeps one source of truth.

**Trade-offs:** Each report request reads source rows. That cost is acceptable at this product scale.

**Implementation:** Daily reports load the selected date’s owned readings once and calculate statistics from that same list. Month-to-date and monthly reports use one owner-scoped aggregate query with inclusive `reading_date` comparisons. Averages are half-up to one decimal place and returned as numeric strings.

**Verification:** Tests cover rounding, empty and single-reading reports, inclusive bounds, previous-month rules, leap February, January rollover, user isolation, updates after edit or delete, and daily consistency during a concurrent edit.

### DEC-07 — Validation responsibilities

**Context:** Patients need clear errors, and invalid readings must not persist.

**Problem:** Client-only checks can be bypassed. Database errors alone are often too opaque.

**Alternatives:** Client validation only; database errors only; server validation plus database constraints.

**Decision:** Validate on the server for every write and report date. Use client checks only to improve feedback. Keep database constraints as the persistence backstop. Return actionable messages for missing, decimal, out-of-range, invalid-date, future-date, and invalid-slot input.

**Reasoning:** Correctness and usability need both a readable API error and a durable data rule.

**Trade-offs:** Some rules are checked in more than one layer.

**Verification:** Invalid payloads receive clear errors. Constraint tests still fail if application checks are bypassed.

### DEC-08 — Isolated test and seed data

**Context:** Tests and demos need data, and development data must remain intact.

**Problem:** Shared databases make tests order-dependent and risk destroying personal records.

**Alternatives:** Reuse the development database; isolate test data.

**Decision:** Automated tests use a dedicated database or schema. Seed data is fake. Tests start from a known state and clean up afterward. Fixtures include two patients for isolation checks. Date tests control “today”.

**Reasoning:** Isolation is required for trustworthy tests and data protection.

**Trade-offs:** Local setup must provide a separate test database.

**Verification:** Test runs do not read or write the development database. Seed contents contain no real patient data.

Standard development startup uses the persistent development database from `.env`, even if a previous verification command left test connection settings in the shell. Development refuses a database target that belongs to the test database. Isolated browser verification is started separately with `npm run dev:isolated` and uses only the test database on frontend port 5174 and API port 3011. Existing development accounts are used through `http://localhost:5173/login`.

**Authentication failure during SWEETY-09R4:** Sign-in with an existing development account returned `401 INVALID_CREDENTIALS` and “Invalid email or password.” The account remained in the development database `sweety` on port 5433, with its original bcrypt hash and readings. The failed checks reached the isolated test database `sweety_test` on port 5434, where that account does not exist. An unknown email and an incorrect password return the same response, so the message did not identify the database mismatch. Isolated verification used frontend port 5174 and API port 3011. Environment variables inherited by a process can override values loaded from `.env`, which allowed a development process to receive the test database target. Request logs do not record the submitted email, so the individual failed browser request cannot be tied to an email from logs alone. The owner later manually confirmed that login with the existing account succeeds.

**Corrective measures:** `npm run dev` copies the development settings from `.env` into its child processes and forces the development database, API port 3010, and development origin. The development API and development migrations refuse the test database. Development also refuses API port 3011 and origin `http://localhost:5174`. `npm run dev:isolated` uses the test database, API port 3011, frontend port 5174, and origin `http://localhost:5174`. Startup logs identify the runtime mode, port, configured database, connected database, connected user, and origin, without credentials. The development Vite server proxies `/api` to port 3010, and the isolated Vite server proxies `/api` to port 3011.

### DEC-09 — Consistent error handling

**Context:** Validation, authentication, missing records, conflicts, and service failures must be predictable.

**Problem:** Mixed status handling and raw database errors make the UI and tests unreliable.

**Alternatives:** Generic failure messages; consistent error categories with readable messages.

**Decision:** Use consistent error categories and the wire format in `docs/api-contract.md`:

- validation failure: `400 VALIDATION_ERROR`
- invalid login: `401 INVALID_CREDENTIALS`
- missing or expired authentication: `401 UNAUTHENTICATED`
- CSRF failure: `403 CSRF_FAILED`
- missing or foreign reading: `404 NOT_FOUND`
- uniqueness or edit conflict: `409 DUPLICATE_SLOT` or `DAILY_LIMIT`
- unexpected or database failure: `500` or `503` with a safe message

**Reasoning:** Users and clients need stable outcomes and one documented wire format.

**Trade-offs:** Clients must handle the listed codes. Internal database errors stay unexposed.

**Verification:** Each documented failure produces the matching category and does not leak another user’s data.

### DEC-10 — Password hashing

**Context:** Passwords must be stored securely with bcrypt.

**Problem:** Plaintext or reversible storage would expose credentials.

**Alternatives:** Other hashing algorithms. bcrypt is required.

**Decision:** Hash passwords with bcrypt before storage. Never store or return plaintext passwords or hashes. Use cost factor 12 unless implementation measurement shows a need to retune, staying at or above OWASP’s bcrypt minimum of 10. Reject passwords longer than 72 UTF-8 bytes.

**Reasoning:** bcrypt is a product and security requirement.

**Trade-offs:** Hashing adds login latency. That cost is required.

**Verification:** Stored credentials are bcrypt hashes. Login succeeds only with the original password. Responses omit hashes.

### DEC-11 — Session lifecycle requirements

**Context:** Patients register, log in, use protected features, and log out. Sessions expire.

**Problem:** The product needs login, logout, expiry, and revocation without exposing credentials to browser JavaScript.

**Alternatives:** JWT in localStorage; JWT in an httpOnly cookie; server-side sessions.

**Decision:** Use server-side sessions in PostgreSQL. Store a hashed verifier, send the session cookie as httpOnly, SameSite=Lax, and Secure in HTTPS. Require CSRF on register, login, and authenticated mutations. Registration does not create a session. Create a new session at login. Delete the session at logout. Enforce a 7-day absolute expiry on the server and delete expired rows on lookup, process start, and login.

**Reasoning:** Logout and revocation are immediate. The cookie is not readable by JavaScript. PostgreSQL is already required, so Redis is unnecessary.

**Trade-offs:** CSRF protection is required. A stolen cookie works until expiry or logout. Login rate limiting is in-process only.

**Verification:** Tests cover register, login, invalid credentials, missing or expired sessions, CSRF rejection, session restore, and logout.

### DEC-12 — Reading lifecycle

**Context:** Patients add, view, edit, and delete their own readings.

**Problem:** Edits can create uniqueness conflicts or bypass validation.

**Alternatives:** Allow create and view only; support the full lifecycle with the same rules on edit.

**Decision:** Support create, retrieve, modify, and delete for owned readings. Date and slot edits remain allowed under ASM-03. Unchanged edits succeed. Conflicting edits leave existing rows unchanged. Delete is permanent after confirmation. Missing or foreign ids return not found.

**Reasoning:** These operations are now explicit product requirements. The remaining details are lifecycle rules.

**Trade-offs:** Edit flows need the same conflict handling as create.

**Verification:** Lifecycle tests cover unchanged edit, conflicting edit, confirmation delete, and nonexistent ids.

### DEC-13 — Modular monolith and same-origin delivery

**Context:** Sweety is one patient-facing web app with a small API.

**Problem:** Extra deployable services would add operational cost without a workload need.

**Alternatives:** Separate SPA origin plus CORS; modular monolith on one origin.

**Decision:** Keep one repository and one Express process. Serve the SPA and `/api` from the same origin. Split code into auth, readings, and reports modules.

**Reasoning:** Same-origin cookies stay simple. The hypothetical write and report load does not need distribution.

**Trade-offs:** Frontend and API release together.

**Verification:** Review the running topology against `docs/architecture.md` after implementation.

### DEC-14 — Parameterized SQL instead of an ORM

**Context:** Persistence is three tables plus straightforward aggregates.

**Problem:** The data rules must stay visible and map cleanly to PostgreSQL constraints.

**Alternatives:** Prisma or another ORM; `pg` with parameterized SQL.

**Decision:** Use `pg` and parameterized SQL.

**Reasoning:** The schema is small. Unique violations and report SQL remain explicit. Parameterized queries are the documented node-postgres injection control.

**Trade-offs:** More hand-written queries than an ORM.

**Verification:** Constraint and report integration tests; no string-concatenated SQL.

### DEC-15 — PUT for reading updates

**Context:** A reading has three editable fields, and the edit form shows all of them.

**Problem:** Partial updates add “at least one field” rules without a product need.

**Alternatives:** PATCH; PUT.

**Decision:** Use `PUT /api/readings/:id` with date, slot, and glucose value.

**Reasoning:** Replacement matches the form and reuses create validation.

**Trade-offs:** Clients must send the full editable representation.

**Verification:** Update tests send all three fields, including unchanged edits.

### DEC-17 — Dedicated local PostgreSQL services

**Context:** Local development needs a reproducible PostgreSQL instance, and the host already has an unrelated database on port 5432.

**Problem:** Reusing or inspecting an unrelated database would risk other projects and Sweety data.

**Alternatives:** Require a host PostgreSQL install; reuse port 5432; add dedicated Compose services on free localhost ports.

**Decision:** Use Docker Compose only for Sweety PostgreSQL. Pin `postgres:18.7`. Bind development to `127.0.0.1:5433` with a named volume, and tests to `127.0.0.1:5434` with disposable storage. Do not containerize the API or client.

**Reasoning:** The existing 5432 instance is unrelated and must remain untouched. Distinct ports, names, credentials, and storage keep development and tests isolated.

**Trade-offs:** Local setup now requires Docker Compose. The API and frontend still run through Node.js.

**Verification:** Compose health checks, localhost port bindings, and confirmation that unrelated containers remain running.

### DEC-18 — Small SQL migration runner

**Context:** The schema is three tables plus migration metadata.

**Problem:** Schema changes must be ordered, transactional, and safe to re-run.

**Alternatives:** An established migration library; a small SQL runner.

**Decision:** Use a small runner that applies versioned SQL files with one connection, an advisory lock, SHA-256 checksums, and one transaction per migration. Record success only after commit. Do not run migrations on application startup.

**Reasoning:** The migration set is small. A short runner keeps transaction and failure behavior visible without another framework.

**Trade-offs:** The project owns a little migration code. Applied files must not be edited.

**Verification:** Fresh apply, safe re-run, checksum stability, and failed-migration tests that leave no partial schema and no success record.

### DEC-19 — Separate readiness from process health

**Context:** The API can be running while PostgreSQL is unavailable.

**Problem:** One health endpoint cannot distinguish process liveness from database readiness.

**Alternatives:** Put database status on `/api/health`; add `/api/ready`.

**Decision:** Keep `GET /api/health` as process health. Add `GET /api/ready` for a bounded database and schema check that requires the recorded migration and the required tables. Return a safe `503` when unreadiness occurs, including when a reachable database is uninitialized or incompletely migrated.

**Reasoning:** Operators and later deployment checks need both signals. Clients must not receive connection details.

**Trade-offs:** Callers must use the correct endpoint.

**Verification:** Health stays `200` when the database is down or the schema is incomplete. Readiness returns `200` only for a reachable, fully prepared schema, otherwise a safe `503`.

### DEC-20 — Bound anonymous CSRF tokens to a pre-authentication cookie

**Context:** Register and login need CSRF protection before a session exists. The accepted architecture required a short-lived anonymous token but did not fully specify how that token is bound to one browser.

**Problem:** An unbound anonymous token could be copied or substituted across browsers.

**Alternatives:** Store anonymous CSRF state in PostgreSQL; use an unsigned double-submit cookie; bind a signed token to an httpOnly pre-authentication cookie.

**Decision:** `GET /api/auth/csrf` sets an httpOnly pre-authentication cookie and returns an HMAC token bound to that cookie for two hours. Register and login require that anonymous token, a matching cookie, and an exact `APP_ORIGIN`. After login, the session CSRF token replaces the anonymous context. Authenticated and anonymous tokens cannot be substituted for each other.

**Reasoning:** This keeps CSRF protection without a new table, binds the token to one browser, and follows the synchronizer-token approach already chosen for sessions.

**Trade-offs:** The SPA must call `GET /api/auth/csrf` before register or login. Direct API clients must send `Origin`. Registration still discloses duplicate emails.

**Verification:** Tests cover bootstrap, missing or foreign tokens, origin rejection, token expiry, tampering, anonymous versus session tokens, rotation after login, expired-session recovery, and logout with the session token.

## Remaining implementation choices

1. Whether Playwright smoke tests are added to CI.
2. Monthly and daily report charts are implemented with inline SVG from report readings. No charting library was added.

### DEC-21 — Serialize password changes and login on the user row

**Context:** A password change must revoke existing sessions. A login that checked the old password must not create a session after that change commits.

**Decision:** Password change and login lock the user row with `SELECT ... FOR UPDATE`. Password change updates the hash and deletes that user’s sessions in the same transaction, after confirming that the requesting session still exists. Login verifies the password against the locked row before inserting its session.

**Trade-offs:** Logins and password changes for one user wait for each other briefly. The password-change attempt limit is in-process.

**Verification:** Password-change tests cover revocation, concurrent changes, and a concurrent old-password login.

### DEC-22 — Return period readings with range reports

**Context:** The period chart needs every reading in the selected inclusive range. Paginated history returns at most 50 readings per response.

**Decision:** Month-to-date and previous-month responses add `items`, containing all owned readings in the range. The items and statistics are read in one repeatable-read transaction. Existing statistic fields are unchanged. A month contains at most 124 readings.

**Verification:** Range report tests check the returned items and inclusive boundaries. 3. Browser smoke tests remain optional.

### DEC-16 — Offset pagination for historical readings

**Context:** Historical lists can grow beyond a comfortable single screen.

**Problem:** Returning every reading is unnecessary for routine review and will become slower as history grows.

**Alternatives:** No pagination; cursor pagination; offset pagination.

**Decision:** Paginate `GET /api/readings` with `page` and `pageSize`. Default 20, maximum 50. Return `totalItems` and `totalPages`. Keep newest-date-first order, then slot order, then `id` descending.

**Reasoning:** The dataset per patient is modest, page numbers are useful, and offset pagination is simple to implement and test.

**Trade-offs:** Concurrent inserts or deletes can shift rows between pages. Reports remain unpaginated aggregates.

**Implementation:** `GET /api/readings` counts and lists inside one short `REPEATABLE READ READ ONLY` transaction. If the requested offset is already past the filtered total, the list query is skipped and the accurate totals are still returned. Window counts were not used because an out-of-range page would otherwise lose the total.

**Verification:** Pagination API tests cover empty lists, multiple pages, out-of-range pages, filtered totals, and cross-user isolation. UI page-control tests remain deferred.

### DEC-21 — Repository line endings

**Context:** Prettier requires LF. Windows `core.autocrlf=true` can check out tracked text files as CRLF, so local `format:check` fails even when CI on Linux passes.

**Problem:** Formatting verification depended on one machine’s Git line-ending configuration.

**Alternatives:** Rely on each developer’s global Git settings; convert files ad hoc before each check; disable the formatting gate; record a repository line-ending policy.

**Decision:** Set `.gitattributes` so text files check out as LF on every platform. Keep SQL migrations on LF. Do not change global Git configuration.

**Reasoning:** A version-controlled policy is reproducible and leaves Prettier checks enabled.

**Trade-offs:** Developers with existing CRLF working copies need one refresh of those files after the policy is applied. Binary detection remains Git’s `text=auto` behavior.

**Verification:** Local `format:check` passes without temporarily rewriting unrelated files. Migration checksums stay unchanged.

## Out of scope

Doctor roles, clinical advice, notifications, background jobs, Redis, BullMQ, password recovery, and email verification remain out of scope unless the product requirements change.
