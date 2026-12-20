# Sweety architecture

This document describes the accepted system design for Sweety, including later refinements. Product behavior remains defined in `docs/requirements.md`. API details live in `docs/api-contract.md`. UI design lives in `docs/ui-ux-spec.md`.

The engineering foundation now starts a React client and an Express process. PostgreSQL persistence, migrations, database readiness, authentication, reading management, and reporting APIs are implemented. The React client implements authentication, the daily overview, reading management, and reports.

## Selected architecture

Sweety is a modular monolith:

- React single-page application
- Node.js + Express HTTP API
- PostgreSQL as the only persistent store

The browser talks to one origin. In development, the React toolchain proxies `/api` to Express. In production, Express serves the built frontend and the API. Same-origin cookies then work without a separate CORS credential design.

```text
[Browser]
   |  HTTPS, same origin
   v
[React SPA]
   |  /api/*  cookie + CSRF header on writes
   v
[Express API]
   |-- auth module
   |-- readings module
   |-- reports module
   |-- shared validation, errors, db access
   v
[PostgreSQL]
   users
   glucose_readings
   sessions
```

Microservices, caches, queues, and extra network hops are unjustified for this workload.

## Workload analysis

These figures are hypothetical planning estimates, not measured traffic.

| Pattern     | Estimate                                                           | Design implication                            |
| ----------- | ------------------------------------------------------------------ | --------------------------------------------- |
| Writes      | At most 4 reading inserts per patient per day                      | Uniqueness and simple transactions are enough |
| Reads       | List own readings; open a few reports per session                  | Indexed per-user queries, no cache            |
| Reports     | Inclusive ranges of 1 day, month-to-date, or one previous month    | Aggregate in PostgreSQL from source rows      |
| Concurrency | Double-submit or two tabs creating the same slot                   | Database unique constraint is the final guard |
| Growth      | 1,000 patients × 4 readings × 365 days ≈ 1.5 million readings/year | Still a small PostgreSQL dataset              |
| Sessions    | Login, restore, expire, logout                                     | Server-side sessions in PostgreSQL            |

Current design assumes one application process and one database. If measured load later requires it, the first options are query review, connection-pool tuning, and a second app instance with the existing session table. Those steps are future possibilities.

## Component responsibilities

| Component         | Responsibility                                                  | Depends on                      |
| ----------------- | --------------------------------------------------------------- | ------------------------------- |
| React SPA         | Forms, routing, session bootstrap, error display                | API contract                    |
| Auth module       | Register, login, logout, session lookup, CSRF, password hashing | users, sessions, bcrypt         |
| Readings module   | Create, list, get, update, delete owned readings                | auth identity, glucose_readings |
| Reports module    | Range calculation, aggregation, daily list                      | auth identity, glucose_readings |
| Shared HTTP layer | Authn middleware, CSRF, validation, error mapping, logging      | auth module                     |
| Database access   | Parameterized SQL, constraint-error mapping, pool               | PostgreSQL                      |

Dependency direction: UI → HTTP API → domain modules → database. Domain modules do not import UI code. Reports read readings; they do not own a second copy of measurement data.

## Recommended supporting technologies

| Choice                                           | Problem solved                             | Without it                               | Cost                                | Recommendation                                 |
| ------------------------------------------------ | ------------------------------------------ | ---------------------------------------- | ----------------------------------- | ---------------------------------------------- |
| TypeScript                                       | Slot, date, and payload mistakes           | Achievable in JavaScript                 | Compile step                        | Adopt                                          |
| Vite                                             | Minimal React build and dev server         | Another bundler is required              | Standard frontend toolchain         | Adopt                                          |
| `pg` with parameterized SQL                      | PostgreSQL access and explicit constraints | An ORM can also work                     | Hand-written queries                | Adopt                                          |
| Prisma or other ORM                              | Schema mapping                             | Not required for three tables            | Extra abstraction and error mapping | Reject for now                                 |
| Zod                                              | Request-shape validation                   | Manual validators work                   | One validation dependency           | Adopt                                          |
| Server sessions in PostgreSQL                    | Login, logout, expiry, revocation          | JWT is possible                          | Session table and cookie controls   | Adopt                                          |
| JWT                                              | Stateless tokens                           | Sessions already solve the need          | Harder logout and revocation        | Reject                                         |
| React local state + auth context                 | Current UI state                           | Sufficient for this app                  | None                                | Adopt                                          |
| TanStack Query, Redux, React Hook Form, Tailwind | Convenience                                | Not required                             | Extra dependencies                  | Defer                                          |
| Vitest or Node test runner + Supertest           | Unit and API tests                         | Required risk coverage needs some runner | Dev dependency                      | Choose at implementation; either is acceptable |
| Playwright                                       | Browser end-to-end checks                  | Manual checks possible                   | Heavier CI cost                     | Adopt for end-to-end journeys                  |
| Docker Compose                                   | Reproducible local PostgreSQL              | A host install can also work             | Local containers only               | Adopt for local database services              |
| Redis, charts                                    | Cache, graphs                              | Not required now                         | Extra infrastructure                | Defer                                          |

`pg` parameterized queries send values separately from SQL text, which is the documented way to avoid SQL injection in node-postgres.

## Authentication and sessions

### Comparison

| Concern             | Server session + httpOnly cookie | JWT in localStorage                        | JWT in httpOnly cookie                       |
| ------------------- | -------------------------------- | ------------------------------------------ | -------------------------------------------- |
| Logout / revocation | Delete session row               | Hard without a denylist                    | Still needs server state to revoke           |
| XSS exposure        | Cookie not readable by JS        | Token readable by JS                       | Cookie not readable by JS                    |
| CSRF                | Required                         | Lower if header-only                       | Required                                     |
| Persistence         | PostgreSQL                       | Client only                                | Cookie + optional denylist                   |
| Complexity          | Fits one same-origin app         | Simpler client storage, weaker XSS posture | Similar cookie controls plus token machinery |

Recommendation: **server-side sessions stored in PostgreSQL, session identifier in an httpOnly cookie**.

### Session record

- Generate a public session id and a separate secret verifier with a CSPRNG, at least 128 bits each. OWASP requires unpredictable session identifiers and recommends cookie transport.
- Store the session id and a SHA-256 hash of the verifier. OWASP notes that hashing stored verifiers reduces risk if the session table is read.
- Cookie value is `sessionId.verifier`. Accept the session only from the cookie.
- Cookie flags: `HttpOnly`, `SameSite=Lax`, `Path=/`. `Secure` in every HTTPS environment. Local HTTP development may omit `Secure`. No `Domain` attribute is set.
- Absolute lifetime: 7 days from creation. The server must reject any session whose `expires_at` is in the past. No sliding renewal in the first version.
- CSRF token: random, stored on the session after login, returned in JSON from login and `GET /api/auth/me`.
- Unauthenticated `POST /api/auth/register` and `POST /api/auth/login` also require CSRF. The SPA first calls `GET /api/auth/csrf`, which sets an httpOnly pre-authentication cookie and returns a two-hour HMAC token bound to that cookie. Those POSTs send `X-CSRF-Token`.
- Authenticated `POST`, `PUT`, and `DELETE` send the session CSRF token in `X-CSRF-Token`. SameSite is defense in depth; OWASP does not treat SameSite as a complete CSRF defense.
- State-changing requests also require an exact `Origin` or `Referer` match with `APP_ORIGIN`. Wildcard origins are not used.
- Local HTTP cookies are `sweety.sid` and `sweety.csrf`. When `Secure` is enabled, the cookies use the `__Host-` prefix.

### Flows

**Register.** Validate name, email, and password. Require a valid anonymous CSRF token. Normalize email. Reject duplicate email. Hash the password with bcrypt. Insert the user. Do not create a session. Return the public user profile. The UI then sends the patient to login.

**Login.** Require a valid anonymous CSRF token. Normalize email. Look up the user. Always run a bcrypt compare, using a dummy hash when the email is unknown, so missing users and wrong passwords take a similar path. On failure return the same invalid-credentials error. On success create a new session; do not reuse a pre-login identifier.

**Authenticated request.** Read the cookie, load the session, reject missing, unknown, or expired sessions, attach `userId` to the request, then run the handler.

**Restoration.** On SPA load, call `GET /api/auth/me`. `200` restores the signed-in UI. `401` shows login.

**Expiration.** The server compares `expires_at` with the current time on every session lookup and rejects expired sessions. Cleanup is a simple SQL delete: remove the expired row when it is seen, and run `DELETE FROM sessions WHERE expires_at <= now()` at process start and during login. No background worker is required.

**Logout.** Require a valid session and CSRF token. Delete the session row. Clear the cookie. Later requests fail authentication.

**Password change.** `POST /api/auth/password` requires a valid session, the session CSRF token, and a trusted `Origin`. The account comes from the session. The new password is hashed with bcrypt before the transaction. Inside one transaction, the user row is locked with `FOR UPDATE`, the requesting session is checked, and the current password is verified against the locked hash. The password update and deletion of all sessions for that user commit together. The response clears the session cookie.

Login locks the same user row before verifying the password and inserting a session. This serializes login with password change, so a login verified against the old password cannot create a session after the change has committed. Incorrect current-password attempts are limited per user in process.

**Invalid credentials.** `401` with a generic message. Do not reveal whether the email exists.

**Repeated login attempts.** In-process rate limit by IP and normalized email, for example 10 failed attempts per 15 minutes. Login attempts are reserved before password verification so concurrent failures cannot bypass the limit. A successful login clears the account counter and does not clear the source counter. This is a single-instance control. It is not a distributed lockout service.

### Password handling

- bcrypt is required. OWASP lists a bcrypt work factor of at least 10 for systems that use bcrypt. Start at cost 12 and measure login time during implementation.
- bcrypt accepts at most 72 bytes. OpenBSD documents that maximum; longer inputs can be truncated. Reject passwords whose UTF-8 encoding exceeds 72 bytes.
- Minimum length remains 8 characters. Do not trim passwords.
- Never log or return passwords or hashes.

### Environment-specific configuration

| Setting                 | Development                         | Production                    |
| ----------------------- | ----------------------------------- | ----------------------------- |
| HTTPS                   | Optional locally                    | Required                      |
| Cookie `Secure`         | Off only for local HTTP             | On                            |
| Session secret material | Local env var                       | Secret env var, not committed |
| CORS                    | Same-origin proxy                   | Same origin                   |
| Rate limit              | Enabled, looser if needed for tests | Enabled                       |

Limitations: a stolen cookie works until expiry or logout. XSS can still perform actions in the victim’s browser. In-memory login throttling resets on process restart and is not shared across instances.

## Authorization and ownership

The authenticated session user id is the only owner identity.

- Create uses that user id. Ignore any client `userId`.
- Get, update, and delete use `WHERE id = $readingId AND user_id = $sessionUserId`.
- List and reports always filter by session user id.
- A missing id and another user’s id both return `404` with the same body.
- Direct API calls without a valid session return `401` before any ownership lookup.

Bypass attempts through changed ids, bodies, query parameters, or missing cookies fail closed. Authorization tests use two patients and assert both the HTTP result and that the other patient’s row is unchanged.

## Data model

Use `BIGINT GENERATED ALWAYS AS IDENTITY` keys. UUIDs are unnecessary for this private dataset. Public sequential ids are acceptable because every lookup is ownership-scoped and foreign ids return `404`. JSON represents every bigint identifier as a decimal string.

### `users`

| Column          | Type         | Rules                               |
| --------------- | ------------ | ----------------------------------- |
| `id`            | bigint       | Primary key                         |
| `name`          | varchar(100) | Required, trimmed, length 1–100     |
| `email`         | varchar(320) | Required, stored normalized, unique |
| `password_hash` | text         | Required bcrypt hash                |
| `created_at`    | timestamptz  | Default `now()`                     |
| `updated_at`    | timestamptz  | Default `now()`                     |

Implemented checks also require a trimmed name of length 1–100, a normalized email equal to `lower(btrim(email))`, and a non-empty password hash. Application registration will still normalize and validate before insert.

### `glucose_readings`

| Column          | Type        | Rules                                          |
| --------------- | ----------- | ---------------------------------------------- |
| `id`            | bigint      | Primary key                                    |
| `user_id`       | bigint      | Required FK to `users.id`, `ON DELETE CASCADE` |
| `reading_date`  | date        | Required calendar date                         |
| `time_slot`     | text        | Required, check constraint                     |
| `glucose_mg_dl` | integer     | Required, check `40..600`                      |
| `created_at`    | timestamptz | Default `now()`                                |
| `updated_at`    | timestamptz | Default `now()`                                |

PostgreSQL `date` stores a calendar day with no time of day.

Unique: `(user_id, reading_date, time_slot)`.

Slot check: `morning_fasting`, `after_breakfast`, `after_lunch`, `after_dinner`.

No future-date check in the database. “Today” depends on the application timezone, so the API owns that rule.

### `sessions`

| Column          | Type        | Rules                                          |
| --------------- | ----------- | ---------------------------------------------- |
| `id`            | text        | Primary key, public session id                 |
| `user_id`       | bigint      | Required FK to `users.id`, `ON DELETE CASCADE` |
| `verifier_hash` | text        | Required SHA-256 of the cookie verifier        |
| `csrf_token`    | text        | Required                                       |
| `expires_at`    | timestamptz | Required                                       |
| `created_at`    | timestamptz | Default `now()`                                |

`verifier_hash` is unique. Raw session bearer credentials are never stored.

Sessions exist only because server-side authentication was selected.

### Slot identifiers and order

| Storage key       | Display label     | Order |
| ----------------- | ----------------- | ----- |
| `morning_fasting` | Morning (fasting) | 1     |
| `after_breakfast` | After breakfast   | 2     |
| `after_lunch`     | After lunch       | 3     |
| `after_dinner`    | After dinner      | 4     |

API requests and responses use the storage keys. The UI shows the labels.

Four allowed keys plus uniqueness means a patient cannot store a fifth reading on one date. A separate daily counter is unnecessary.

## Indexes and access patterns

| Access                                    | Index                                        |
| ----------------------------------------- | -------------------------------------------- |
| User by email                             | Unique `users.email`                         |
| Reading by id and owner                   | Primary key, plus `user_id` predicate in SQL |
| Readings for one user, optionally by date | Unique `(user_id, reading_date, time_slot)`  |
| Duplicate-slot protection                 | Same unique constraint                       |
| Report range for one user                 | Same unique constraint leading columns       |
| Session lookup                            | Primary key `sessions.id`                    |
| Session lookup by verifier                | Unique `sessions.verifier_hash`              |
| Session cleanup / logout-all later        | `sessions.user_id`, `sessions.expires_at`    |

Do not add a second `(user_id, reading_date)` index unless measurement shows the unique index is insufficient. Do not add `(id, user_id)`.

## Validation responsibilities

| Layer    | Responsibility                                                                |
| -------- | ----------------------------------------------------------------------------- |
| Frontend | Required fields, accessible inputs, immediate messages, disable repeat submit |
| API      | Authoritative types, ranges, dates, slots, authn, authz, business errors      |
| Database | Required columns, FKs, slot check, integer range, uniqueness                  |

Create and update use the same field rules. `PUT` replaces date, slot, and value together.

Accepted representations:

- Dates: `YYYY-MM-DD` strings only. Reject timestamps and impossible dates.
- Glucose: JSON integer. Reject missing, `null`, strings, decimals, and out-of-range numbers.
- Slots: the four storage keys.

Missing `glucoseMgDl` uses `Value is required.` Invalid numeric values use `Value must be a whole number between 40 and 600.` Duplicate-slot messages insert the actual slot label.

“Today” is the current calendar date in Asia/Kolkata on the server. The frontend may display local dates but must not decide whether a date is in the future. Send and store `YYYY-MM-DD` without converting through a JavaScript `Date` instant. Configure the database driver to return `date` values as strings.

Around midnight, a browser in another timezone may show a different local day. The server still applies Asia/Kolkata.

## Integrity, concurrency, and transactions

A read-before-insert check is not a uniqueness guarantee.

Create path:

1. Validate input.
2. Optionally read that day’s slots to choose the user-facing conflict message.
3. Insert.
4. If PostgreSQL reports unique violation `23505`, re-read the day’s slots and return either `Maximum four readings per day.` or `A reading already exists for After lunch on this date.` with the actual slot label, using the documented precedence.

Update path: apply the same validation, then `UPDATE ... WHERE id AND user_id`. Unique violation means the destination date and slot are occupied. Zero updated rows means `404`.

Delete path: `DELETE ... WHERE id AND user_id`. Zero rows means `404`.

Two edits racing for the same destination slot: one succeeds, one conflicts. Two edits of different fields on the same reading: last write wins. That limitation is accepted.

Daily report: load that user’s rows for the date in one query, then compute statistics from those same rows so the list and summary match. Additional locking is unnecessary because one statement sees one committed snapshot of at most four rows.

Month-to-date and monthly reports: one aggregate query and one owner-scoped query for the readings in the same inclusive range. Both run in one `REPEATABLE READ READ ONLY` transaction, so the statistics and the readings used by the period chart share one snapshot. The range is at most one calendar month, which contains at most 124 readings. Separate report requests may observe different committed states.

Create and update statements run without a wrapping transaction. If PostgreSQL reports unique violation `23505` for `glucose_readings_user_date_slot_unique`, a follow-up owner-scoped read classifies the conflict. That follow-up is not issued inside an aborted transaction. The classification snapshot can change concurrently; uniqueness remains guaranteed by the database. List queries use a short `REPEATABLE READ READ ONLY` transaction so items and filtered totals share one snapshot. Offset pagination can still shift rows between separate requests. Do not use distributed locks or an idempotency-key system. The UI disables repeat submits. A retried successful create becomes a duplicate-slot conflict, which is acceptable.

Read committed isolation is enough. A report requested during an update sees either the old or new committed row.

## Reporting

Reports are computed on demand from `glucose_readings`.

| Report        | Inclusive range                                       |
| ------------- | ----------------------------------------------------- |
| Daily         | selected date                                         |
| Month-to-date | first day of that month through selected date         |
| Monthly       | first through last day of the previous calendar month |

Empty result: `count = 0`, `highest = null`, `lowest = null`, `average = null`, daily `items = []`.

Average: month-to-date and monthly reports use PostgreSQL `AVG` over integers, cast to `numeric`, then `ROUND(..., 1)`. Daily reports compute the same half-up average from the loaded integer readings with integer arithmetic, avoiding floating-point rounding. For `numeric`, PostgreSQL rounds halfway values away from zero, which matches the half-up rule for these non-negative averages. Do not round `double precision` averages. The API returns a non-null average as a one-decimal string such as `"126.0"`. The UI always displays that value with one decimal place.

Reference dates after Asia/Kolkata today are rejected. January monthly reports use December of the previous year. February uses 28 or 29 days according to the calendar.

Later edits and deletes appear in the next report request. Snapshots and caches are not used.

## Errors, logging, and reliability

See `docs/api-contract.md` for the wire format.

| Condition                           | Status |
| ----------------------------------- | ------ |
| Malformed JSON or invalid fields    | 400    |
| Missing or expired session          | 401    |
| CSRF failure                        | 403    |
| Missing or foreign reading          | 404    |
| Duplicate email or reading conflict | 409    |
| Login rate limit                    | 429    |
| Database unavailable                | 503    |
| Unexpected failure                  | 500    |

Clients never receive SQL text, stack traces, hashes, or another user’s readings.

Log request id, route, status, and error class. Do not log passwords, session cookies, CSRF tokens, or glucose values.

If the database is down, return `503` and keep the UI recoverable. Request timeout belongs at the HTTP server and client fetch layer; exact durations can be chosen during implementation after measuring local behavior.

## Performance considerations

Use parameterized queries, the unique index for per-user date access, and database aggregation for month reports. Daily reports read at most four rows.

The SPA should refresh only the affected list or report after a mutation. Do not reload the whole application.

Measure during implementation, without invented targets:

- report query plans and execution behavior
- API response time on a local dataset
- request count for login, add reading, and open report
- production frontend bundle size
- browser responsiveness of the main screens
- modest concurrent duplicate-create behavior

Add infrastructure only for a measured bottleneck.

## Frontend architecture

| Area             | Behavior                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------- |
| Public routes    | Register, login                                                                          |
| Protected routes | Overview, readings, reading form, reports                                                |
| Auth bootstrap   | `GET /api/auth/me` before rendering protected pages                                      |
| Server state     | Paginated readings and reports fetched from the API                                      |
| Local state      | Form fields, reading filters, page number, selected report date, loading and error flags |
| Mutations        | Create/update/delete, then refresh the relevant query                                    |
| Failures         | Keep entered values; show API messages; allow retry                                      |
| Session loss     | `401` returns the user to login                                                          |

No global state library is required. Visual design is specified in `docs/ui-ux-spec.md`.

## Repository and operations

Proposed layout:

```text
client/          React application
server/          Express API, modules, SQL, migrations, seed
docs/            requirements, architecture, API, decisions, tests
.env.example     non-secret configuration template
README.md        local setup
```

Current process configuration uses `NODE_ENV`, `PORT`, `APP_TIMEZONE`, `DATABASE_URL`, `APP_ORIGIN`, `SESSION_COOKIE_SECURE`, `BCRYPT_COST`, and `CSRF_SECRET`. The runtime is pinned to Node.js 22.24.0. Local development uses API port 3010. `npm run dev` sets that port and restores `DATABASE_URL`, `APP_ORIGIN`, and related development settings from `.env`, overriding values inherited from isolated verification. Development Vite on port 5173 proxies `/api` to port 3010.

Isolated verification uses `npm run dev:isolated`: frontend port 5174, API port 3011, origin `http://localhost:5174`, and the test database. It sets `SWEETY_RUNTIME_MODE=isolated`.

The API prints its runtime mode, port, configured database target, connected database name, connected user, and origin at startup. Credentials are omitted. A development or production API refuses to start if its database target is the isolated test database. Development also refuses port 3011 and origin `http://localhost:5174`. Isolated verification refuses to start unless it uses the test database, port 3011, and origin `http://localhost:5174`. Development migrations apply the same database-target check. `APP_TIMEZONE` must be `Asia/Kolkata`. The process health endpoint `GET /api/health` reports only that the API process is running. `GET /api/ready` reports database readiness only when the required migration is recorded and the required tables exist. It does not run migrations. Request logs record method, path, status, and duration. Query strings are omitted.

Local development uses Docker Compose services `sweety-postgres-dev` on `127.0.0.1:5433` and `sweety-postgres-test` on `127.0.0.1:5434`, both on PostgreSQL 18.7. The development service keeps a named volume. The test service uses disposable storage. An unrelated host or container PostgreSQL instance on port 5432 is not used.

The API uses one `pg` pool with a maximum of 10 connections, a 5 second connection timeout, and a 10 second idle timeout. Checked-out clients are released in `finally` blocks. Transactions use one checked-out connection. Pool shutdown runs after HTTP shutdown.

Migrations are versioned SQL files under `server/migrations`. An explicit command applies them with one connection, a PostgreSQL advisory lock, checksum tracking in `schema_migrations`, and one transaction per migration. Schema changes and the matching `schema_migrations` row commit together. A failed migration is rolled back and is not recorded as applied. Application startup does not run migrations.

`pg` returns `date`, `timestamptz`, `int8`, and `numeric` values as strings. Calendar dates stay `YYYY-MM-DD`. Bigint identifiers stay decimal strings at application boundaries. Report counts convert integer strings with an explicit safe-integer parser. Report averages keep PostgreSQL `numeric` text and are returned as one-decimal strings.

Repository text files are checked out as LF through `.gitattributes`, including on Windows when `core.autocrlf` is true. SQL migrations remain LF so checksums stay stable.

Production requires HTTPS `APP_ORIGIN`, `SESSION_COOKIE_SECURE=true`, bcrypt cost 12 or higher, and a unique `CSRF_SECRET`. Automated tests use a reduced bcrypt cost only under `NODE_ENV=test`. Seed data must be fake. The development demo seed writes only synthetic data and refuses production or the test database. Tests use `TEST_DATABASE_URL` only, verify the connected database identity, and refuse to run if the test target matches `DATABASE_URL`.

Continuous integration installs dependencies from the lockfile, then runs lint, formatting verification, type checks, test-database migrations, database and foundation tests, and production builds against an isolated PostgreSQL 18.7 service. Browser smoke tests can be added if they stay cheap enough to run regularly.

## Threat and failure notes

| Threat or failure   | Control                                      |
| ------------------- | -------------------------------------------- |
| Cross-user access   | Session user id on every query               |
| SQL injection       | Parameterized queries                        |
| XSS token theft     | httpOnly cookie; still prevent XSS in the UI |
| CSRF                | SameSite cookie plus CSRF header             |
| Session fixation    | New session after login                      |
| Credential stuffing | bcrypt, generic errors, login rate limit     |
| Duplicate writes    | Unique constraint                            |
| DB outage           | 503, no false success                        |

## Known limitations

- Asia/Kolkata is a fixed application timezone.
- Login rate limiting is in-process only, resets on restart, and is not shared across instances.
- Registration discloses whether a normalized email is already registered.
- Concurrent edits of the same reading are last-write-wins.
- Historical reading lists use offset pagination, which can shift rows if data changes between requests.
- Session theft remains possible until expiry or logout.
- No password reset or email verification.
- Local synthetic query plans are evidence for this dataset only. They are not production latency guarantees.
- Calendar dates before year 0100 are rejected by the current `YYYY-MM-DD` validator because JavaScript `Date.UTC` remaps years 0 through 99.

## Future options

If usage grows: review query plans, add a shared rate-limit store, or run more than one API instance against the same PostgreSQL sessions. Report charts use inline SVG and do not require a charting library.
