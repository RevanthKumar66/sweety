# Sweety

[![CI](https://github.com/RevanthKumar66/sweety/actions/workflows/ci.yml/badge.svg)](https://github.com/RevanthKumar66/sweety/actions/workflows/ci.yml)

Sweety is a personal blood glucose tracking application. A patient records up to four daily readings and reviews daily, month-to-date, and previous-month summaries. Each patient can access only their own data.

The intended workflow is register, sign in, record a reading for a calendar date and time slot, then review history and reports. Authentication, reading management, and reporting are implemented as HTTP APIs. Product screens are not implemented yet. The current React client is an application shell that checks API process health.

Sweety stores and summarizes measurements. It does not provide clinical interpretations, diagnoses, or treatment recommendations.

## Features

Implemented now:

- Registration, login, logout, and session restoration
- Server-side sessions in PostgreSQL with an httpOnly cookie
- CSRF protection on state-changing requests
- User-owned reading create, list, retrieve, replace, and delete
- Four reading slots: Morning (fasting), After breakfast, After lunch, and After dinner
- Whole-number glucose validation from 40 to 600 mg/dL
- Calendar-date validation, including rejection of future dates in Asia/Kolkata
- Paginated reading history with optional date and slot filters
- Daily, month-to-date, and previous-calendar-month reports
- Highest, lowest, count, and half-up average to one decimal place
- Empty reports with count `0` and null highest, lowest, and average

Pending:

- Product screens for authentication, daily recording, history, and reports
- Frontend empty, loading, and error journeys
- Optional charts and illustrations

## Quick start

### Prerequisites

- Git
- Node.js 22.24.0, as pinned in `.nvmrc`
- npm 10, as provided with that Node.js release
- Docker with Docker Compose, used only for Sweety's PostgreSQL services

A host PostgreSQL installation is not required. Leave any unrelated database on port 5432 unchanged. Sweety binds its own databases to localhost ports 5433 and 5434.

### Clone and install

```bash
git clone https://github.com/RevanthKumar66/sweety.git
cd sweety
npm ci
```

Create a local environment file from the example. The example contains placeholder local values only.

```bash
# PowerShell
Copy-Item .env.example .env
```

```bash
# Bash
cp .env.example .env
```

Copying `.env.example` is enough for the default local ports and credentials. Change values only when a local port is already occupied. Never commit `.env`.

### Start the development database

```bash
npm run db:up
npm run db:health
npm run db:migrate
```

`npm run db:up` starts the persistent development database and waits until it is healthy. `npm run db:migrate` applies versioned SQL migrations. Application startup does not run migrations.

### Optional demo seed

The development seed creates one synthetic patient and sample readings. It does not reset the database, overwrite existing readings, or change an existing password.

```bash
# PowerShell
$env:SWEETY_ALLOW_DEV_SEED = "1"
npm run db:seed
```

```bash
# Bash
SWEETY_ALLOW_DEV_SEED=1 npm run db:seed
```

Local demonstration credentials:

- Email: `lina.demo@example.com`
- Password: `demo-password-only`, unless `SWEETY_DEMO_PASSWORD` is set

These credentials are for local demonstration only. The seed requires `NODE_ENV=development` and `SWEETY_ALLOW_DEV_SEED=1`. It refuses production, refuses the test database, and stops if `lina.demo@example.com` already belongs to an account that cannot be reused safely.

### Start the application

```bash
npm run dev
```

This starts the API on port 3000 and the Vite client on port 5173. Open `http://localhost:5173`.

Check the API:

- `GET /api/health` reports that the API process is running
- `GET /api/ready` reports whether the configured database and required schema are available

The current client shell displays the health result. Product recording and report screens are not available yet. API behavior can be exercised with an HTTP client after authentication.

## Architecture

Sweety is a modular monolith: a React single-page application, one Express API, and PostgreSQL.

```mermaid
flowchart TB
  Browser[Browser]
  SPA[React SPA]
  API[Express API]
  Auth[Auth module]
  Readings[Readings module]
  Reports[Reports module]
  Shared[Validation, sessions, CSRF, errors]
  Pool[pg pool and parameterized SQL]
  DB[(PostgreSQL)]

  Browser --> SPA
  SPA -->|"/api, cookie, CSRF on writes"| API
  API --> Auth
  API --> Readings
  API --> Reports
  API --> Shared
  Auth --> Pool
  Readings --> Pool
  Reports --> Pool
  Shared --> Pool
  Pool --> DB
```

The browser talks to one origin. In development, Vite proxies `/api` to Express. In production, Express serves the built frontend and the API from the same origin.

| Component         | Responsibility                                                          |
| ----------------- | ----------------------------------------------------------------------- |
| React SPA         | Current shell checks API health. Product screens remain pending.        |
| Auth module       | Register, login, logout, session lookup, CSRF, and password hashing     |
| Readings module   | Create, list, retrieve, replace, and delete owned readings              |
| Reports module    | Daily rows and inclusive range statistics for the authenticated patient |
| Shared HTTP layer | Request validation, session checks, CSRF, error mapping, and logging    |
| Database access   | Connection pool and parameterized SQL                                   |

Local Docker Compose runs PostgreSQL independently of the Node.js processes. The API and client are not containerized.

## Engineering decisions

These are the decisions that most affect correctness and local operation. Detailed records are in [docs/engineering-decisions.md](docs/engineering-decisions.md).

| Decision                 | Problem                                                                | Approach                                                            | Trade-off                                                                  |
| ------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Modular monolith         | Extra services would add operational cost for a small patient workload | One repository, one Express process, auth/readings/reports modules  | Frontend and API release together                                          |
| Parameterized SQL        | Schema rules and aggregates must stay explicit                         | `pg` with parameterized queries                                     | More hand-written SQL than an ORM                                          |
| Database constraints     | Application checks alone can miss races                                | PostgreSQL enforces ownership, slots, glucose range, and uniqueness | Application and database checks overlap                                    |
| Server-side sessions     | Logout, expiry, and revocation need server state                       | Session id and verifier hash in PostgreSQL, httpOnly cookie         | Session rows must be stored and expired                                    |
| Same-origin delivery     | Separate frontend and API origins complicate cookie auth               | Vite proxy in development; Express serves both in production        | Local development uses two processes behind one browser origin             |
| Calendar dates           | Timestamps and browser timezones can shift the day                     | Store and exchange `YYYY-MM-DD`; evaluate today in Asia/Kolkata     | Patients outside that timezone may see a different local day near midnight |
| Offset pagination        | Historical lists can grow beyond one screen                            | Paginate `GET /api/readings`; keep reports unpaginated              | Concurrent inserts or deletes can shift rows between pages                 |
| On-demand reports        | Stored aggregates can become stale after edits or deletes              | Calculate statistics from source readings at request time           | Each report request reads current rows                                     |
| Daily report consistency | Daily statistics and listed readings must match                        | Load the date's owned readings once and calculate from that list    | Daily reports are limited to the four allowed slots                        |
| Isolated databases       | Tests must not write development or personal data                      | Separate Compose services, URLs, credentials, and storage           | Local setup requires Docker Compose                                        |

## Technology stack

- React, Vite, and TypeScript for the client
- Node.js, Express, and TypeScript for the API
- PostgreSQL 18.7 for persistence
- `pg` with parameterized SQL
- Zod for request validation
- bcrypt for password hashing
- Docker Compose for dedicated local PostgreSQL services
- npm workspaces
- Custom CSS

## Development guide

### Development mode

`npm run dev` runs `scripts/dev.mjs`, which starts two processes:

- the API through `tsx watch src/server.ts`
- the Vite client on port 5173

Vite proxies `/api` to `http://127.0.0.1:$PORT`. Frontend changes use Vite HMR. Backend source changes restart the API watcher. Dockerized PostgreSQL stays independent. Restart the affected process after changing environment variables.

The API loads the root `.env` file without overriding variables already present in the process environment. Vite reads `PORT` from the process environment first, then the root `.env` file, then `3000`.

If port 3000 is already in use:

```bash
# PowerShell
$env:PORT = "3010"
npm run dev
```

```bash
# Bash
PORT=3010 npm run dev
```

Vite still listens on 5173. `strictPort` is enabled, so Vite exits if 5173 is occupied.

Separate workspace commands:

```bash
npm run dev --workspace=server
npm run dev --workspace=client
```

### Production-style local execution

```bash
npm run build
npm start
```

`npm run build` creates `client/dist` and `server/dist`. `npm start` runs `node dist/server.js`. Express serves the built client only when `NODE_ENV=production`. Unknown `/api` routes then return JSON errors. Source edits require a rebuild and restart.

A production-style local run is not a public deployment. Production configuration remains enforced:

- `NODE_ENV=production`
- explicit `DATABASE_URL`
- HTTPS `APP_ORIGIN` with no path
- `SESSION_COOKIE_SECURE=true`
- `BCRYPT_COST` from 12 to 15
- a unique `CSRF_SECRET` of at least 32 characters that is not a development or test placeholder

Copied local `.env` values are not valid production credentials. Do not weaken these checks to make a local preview easier.

### Command reference

| Purpose                                        | Command                              |
| ---------------------------------------------- | ------------------------------------ |
| Install from the lockfile                      | `npm ci`                             |
| Start API and client                           | `npm run dev`                        |
| Start API only                                 | `npm run dev --workspace=server`     |
| Start client only                              | `npm run dev --workspace=client`     |
| Start development database                     | `npm run db:up`                      |
| Show Compose service status                    | `npm run db:health`                  |
| Apply development migrations                   | `npm run db:migrate`                 |
| Stop development database, keep volume         | `npm run db:down`                    |
| Seed local demo data                           | `npm run db:seed`                    |
| Start test database                            | `npm run db:test:up`                 |
| Apply test migrations                          | `npm run db:migrate:test`            |
| Stop test database                             | `npm run db:test:down`               |
| Start test database, migrate, run server tests | `npm run db:test`                    |
| Run server and client tests                    | `npm test`                           |
| Run server tests only                          | `npm run test --workspace=server`    |
| Run client tests only                          | `npm run test --workspace=client`    |
| Lint                                           | `npm run lint`                       |
| Check formatting                               | `npm run format:check`               |
| Write formatting                               | `npm run format`                     |
| Typecheck client and server                    | `npm run typecheck`                  |
| Production builds                              | `npm run build`                      |
| Full quality gate                              | `npm run check`                      |
| Start built API                                | `npm start`                          |
| Preview built client with Vite                 | `npm run preview --workspace=client` |

`npm run db:down` and `npm run db:test:down` stop containers. They do not remove the development volume. Do not use `docker compose down -v` against the development service as a normal startup step.

### Local ports

| Service                | Default          |
| ---------------------- | ---------------- |
| Vite client            | `5173`           |
| Express API            | `3000`           |
| Development PostgreSQL | `127.0.0.1:5433` |
| Test PostgreSQL        | `127.0.0.1:5434` |

`GET /api/health` does not check the database. `GET /api/ready` succeeds only when the database is reachable, migration `001_create_sweety_schema` is recorded, and tables `users`, `glucose_readings`, and `sessions` exist. A running Vite server does not by itself mean the API or database is ready.

### Environment configuration

| Variable                | Requirement                                                      | Default or notes                                                                                       |
| ----------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `NODE_ENV`              | Optional locally                                                 | `development`, `test`, or `production`. Defaults to `development`.                                     |
| `PORT`                  | Optional locally                                                 | API listen port. Defaults to `3000`.                                                                   |
| `APP_TIMEZONE`          | Must be `Asia/Kolkata` when set                                  | Defaults to `Asia/Kolkata`.                                                                            |
| `DATABASE_URL`          | Required to start the API and run development migrations or seed | No runtime default. Local example: `postgresql://sweety:local-dev-only@127.0.0.1:5433/sweety`          |
| `TEST_DATABASE_URL`     | Required for tests and test migrations                           | Must not resolve to the development database.                                                          |
| `APP_ORIGIN`            | Required in production                                           | Local default `http://localhost:5173`. Production requires HTTPS.                                      |
| `SESSION_COOKIE_SECURE` | Must not be `false` in production                                | Local default `false`. Production forces `true`.                                                       |
| `BCRYPT_COST`           | Optional                                                         | Defaults to `12`, or `4` when `NODE_ENV=test`. Development allows 10–15, tests 4–15, production 12–15. |
| `CSRF_SECRET`           | Required in production                                           | Local and test placeholders exist only outside production. Minimum 32 characters.                      |
| `SWEETY_DEV_DB_PORT`    | Optional Compose override                                        | Defaults to `5433`. Update `DATABASE_URL` to the same port.                                            |
| `SWEETY_TEST_DB_PORT`   | Optional Compose override                                        | Defaults to `5434`. Update `TEST_DATABASE_URL` to the same port.                                       |
| `SWEETY_ALLOW_DEV_SEED` | Required for seed                                                | Must be `1`.                                                                                           |
| `SWEETY_DEMO_PASSWORD`  | Optional seed override                                           | Defaults to `demo-password-only`. Minimum 8 characters.                                                |

Docker Compose interpolates `SWEETY_DEV_DB_PORT` and `SWEETY_TEST_DB_PORT` from the environment and the root `.env` file. The API does not use those port variables directly; it connects through `DATABASE_URL` or `TEST_DATABASE_URL`.

### Troubleshooting

**API port already in use.** The API logs `Port 3000 is already in use.` Set `PORT` to a free port such as `3010` and restart `npm run dev`. Vite proxies to the same `PORT` value.

**Database unavailable.** Start the development database with `npm run db:up` and confirm `npm run db:health`. Check that `DATABASE_URL` matches the Compose host, port, user, and database name. `GET /api/ready` returns `503` when the database cannot be used.

**Migrations not applied.** `GET /api/health` can succeed while `GET /api/ready` fails. Run `npm run db:migrate` for development or `npm run db:migrate:test` for tests.

**Frontend cannot reach the API.** Confirm the API is running on the port Vite is proxying to. Restart Vite after changing `PORT` in the environment or `.env`. Open the client at `http://localhost:5173` so `/api` stays on the same origin.

**Environment changes ignored.** Restart the API after editing `.env`. Existing process variables take precedence over `.env`. Restart Vite after changing `PORT`.

**Formatting or line-ending failures.** Repository text files check out as LF through `.gitattributes`, including on Windows when `core.autocrlf` is true. Run `npm run format:check`. Do not change global Git configuration to work around a local checkout.

## Database design

```mermaid
erDiagram
  users ||--o{ glucose_readings : owns
  users ||--o{ sessions : owns

  users {
    bigint id PK
    varchar name
    varchar email UK
    text password_hash
    timestamptz created_at
    timestamptz updated_at
  }

  glucose_readings {
    bigint id PK
    bigint user_id FK
    date reading_date
    text time_slot
    integer glucose_mg_dl
    timestamptz created_at
    timestamptz updated_at
  }

  sessions {
    text id PK
    bigint user_id FK
    text verifier_hash UK
    text csrf_token
    timestamptz expires_at
    timestamptz created_at
  }
```

Important constraints:

- `users.email` is unique and stored trimmed and lowercased
- `glucose_readings.glucose_mg_dl` is an integer from 40 to 600
- `glucose_readings.time_slot` is one of `morning_fasting`, `after_breakfast`, `after_lunch`, or `after_dinner`
- `(user_id, reading_date, time_slot)` is unique
- `sessions` stores a hashed verifier, CSRF token, and `expires_at`

Four allowed slots plus composite uniqueness guarantee at most four readings per user per day. A separate daily counter is unnecessary while that uniqueness holds.

Migrations also create `schema_migrations`, which records applied migration ids and checksums. That table is operational metadata.

The development database uses the named volume `sweety_postgres_dev_data` on port 5433. The test database uses disposable storage on port 5434. Tests require `TEST_DATABASE_URL`, verify the connected database identity, and refuse to run if the test target matches `DATABASE_URL`. Test cleanup never uses the development database.

If host `psql` is unavailable:

```bash
docker compose exec sweety-postgres psql -U sweety -d sweety
docker compose exec sweety-postgres-test psql -U sweety_test -d sweety_test
```

## API overview

Base path: `/api`. Authenticated requests send the session cookie. `POST`, `PUT`, and `DELETE` send `X-CSRF-Token`. Register and login use the anonymous CSRF token from `GET /api/auth/csrf`. State-changing requests also require an exact `Origin` or `Referer` match with `APP_ORIGIN`.

Detailed payloads and errors are in [docs/api-contract.md](docs/api-contract.md).

### Authentication

| Method | Path                 | Auth             |
| ------ | -------------------- | ---------------- |
| `GET`  | `/api/auth/csrf`     | None             |
| `POST` | `/api/auth/register` | Anonymous CSRF   |
| `POST` | `/api/auth/login`    | Anonymous CSRF   |
| `GET`  | `/api/auth/me`       | Session          |
| `POST` | `/api/auth/logout`   | Session and CSRF |

### Reading management

| Method   | Path                | Auth             |
| -------- | ------------------- | ---------------- |
| `GET`    | `/api/readings`     | Session          |
| `POST`   | `/api/readings`     | Session and CSRF |
| `GET`    | `/api/readings/:id` | Session          |
| `PUT`    | `/api/readings/:id` | Session and CSRF |
| `DELETE` | `/api/readings/:id` | Session and CSRF |

List queries accept `page`, `pageSize`, `from`, `to`, and `timeSlot`. Missing and foreign reading ids both return not found.

### Reports

| Method | Path                         | Auth    |
| ------ | ---------------------------- | ------- |
| `GET`  | `/api/reports/daily`         | Session |
| `GET`  | `/api/reports/month-to-date` | Session |
| `GET`  | `/api/reports/monthly`       | Session |

Each report requires a `date` query value. Daily covers that date. Month-to-date covers the first day of the month through the selected date. Monthly covers the complete previous calendar month.

```json
{
  "from": "2026-03-01",
  "to": "2026-03-15",
  "count": 10,
  "highest": 180,
  "lowest": 90,
  "average": "121.4"
}
```

`count`, `highest`, and `lowest` are JSON numbers. `average` is a one-decimal numeric string. Empty reports use `count` `0` and null `highest`, `lowest`, and `average`.

### Health and readiness

| Method | Path          | Auth |
| ------ | ------------- | ---- |
| `GET`  | `/api/health` | None |
| `GET`  | `/api/ready`  | None |

## Testing and continuous integration

Server tests use Vitest and Supertest against PostgreSQL. Client tests use Vitest and React Testing Library. Database tests use the isolated test database only.

Coverage includes:

- Request validation
- Authentication and sessions
- CSRF
- Ownership isolation
- Database constraints
- Concurrent writes
- Pagination and filters
- Report ranges and calendar boundaries
- Statistical rounding
- Report freshness after reading changes
- Database failure handling

Start the test database, apply migrations, then run the suite:

```bash
npm run db:test:up
npm run db:migrate:test
npm test
```

Focused examples:

```bash
npm run test --workspace=server -- tests/reports/ranges.test.ts
npm run test --workspace=client
```

The complete local quality gate is:

```bash
npm run check
```

`npm run check` runs lint, formatting verification, type checking, tests, and production builds. After the reporting merge, that suite contained 156 server tests and 1 client test. Those counts describe the current repository; they are not a permanent guarantee.

GitHub Actions runs the `CI` workflow on pushes and pull requests targeting `main`. The workflow installs dependencies with `npm ci`, then runs lint, formatting verification, type checking, test-database migrations, tests, and production builds against an isolated PostgreSQL 18.7 service.

These checks do not constitute full accessibility certification, penetration testing, or production load testing.

Local report-query measurements, when recorded, belong in [docs/architecture.md](docs/architecture.md). Database execution time is not HTTP response latency, and a local synthetic dataset does not guarantee production performance.

## Repository structure

```text
client/                 React application and Vite configuration
server/                 Express API, SQL migrations, seed, and tests
docs/                   Product and engineering documentation
scripts/                Development launcher and Compose helpers
.github/workflows/      GitHub Actions CI workflow
compose.yaml            Local PostgreSQL services
.env.example            Non-secret configuration template
.gitattributes          LF checkout policy
.nvmrc                  Pinned Node.js version
package.json            Workspace scripts
README.md               Setup and repository overview
```

## Documentation

- [Product requirements](docs/requirements.md)
- [System architecture](docs/architecture.md)
- [API contract](docs/api-contract.md)
- [Engineering decisions](docs/engineering-decisions.md)
- [UI/UX specification](docs/ui-ux-spec.md)
- [Test plan](docs/test-plan.md)

## Notes

Assumptions and current limitations:

- Application timezone is Asia/Kolkata.
- Calendar dates before year 0100 are rejected by the current date validator.
- There is no password recovery or email verification.
- Login and registration throttling is in-process, resets on restart, and is not shared across instances.
- Historical lists use offset pagination, which can shift rows if data changes between requests.
- Concurrent edits of the same reading use last-write-wins.
- Reports are calculated on demand from source readings.
- Separate report requests may observe different committed states.
- Product screens and manual usability verification remain pending.

Future work follows the product, not extra infrastructure by default:

- Implement the authenticated frontend journeys in the UI specification
- Add real application screenshots after those screens exist
- Review query plans if measured load requires it
- Consider a shared rate-limit store only if more than one API instance is needed

Charts remain optional.

### Screenshots

Screenshots will be added after the product screens are implemented. Planned captures:

- Overview and daily recording
- Reading history
- Reports
- Mobile layout

Those images should come from the running application with fictional demo readings. Placeholder image files are omitted until real captures exist.
