# <img src="client/public/favicon.svg" width="36" height="36" alt="" /> Sweety

[![CI](https://github.com/RevanthKumar66/sweety/actions/workflows/ci.yml/badge.svg)](https://github.com/RevanthKumar66/sweety/actions/workflows/ci.yml)

Personal blood glucose tracking for recording up to four daily readings and reviewing daily, month-to-date, and previous-month summaries. Each patient can access only their own data.

Authentication, reading management, and reporting are implemented as HTTP APIs and in the React client. The client provides registration, sign in, session restoration, sign out, the daily overview, reading entry and history, and daily, month-to-date, and previous-month reports.

[Features](#features) · [Quick start](#quick-start) · [Architecture](#architecture) · [Development](#development-guide) · [API](#api-overview) · [Testing](#testing-and-continuous-integration) · [Documentation](#documentation)

Sweety stores and summarizes measurements. It does not provide clinical interpretations, diagnoses, or treatment recommendations.

## Features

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

## Quick start

### Prerequisites

- Git
- Node.js 22.24.0, as pinned in `.nvmrc`
- npm 10
- Docker with Docker Compose, used only for Sweety PostgreSQL services

A host PostgreSQL installation is not required. Sweety binds its databases to localhost ports 5433 and 5434.

### Clone and install

```bash
git clone https://github.com/RevanthKumar66/sweety.git
cd sweety
npm ci
```

### Environment setup

The example file contains placeholder local values only. Copying it is enough for the default local ports and credentials. Never commit `.env`.

```powershell
Copy-Item .env.example .env
```

```bash
cp .env.example .env
```

### Database startup and migrations

```bash
npm run db:up
npm run db:health
npm run db:migrate
```

`npm run db:up` starts the persistent development database and waits until it is healthy. Application startup does not run migrations.

### Optional demo seed

The seed requires `NODE_ENV=development` and `SWEETY_ALLOW_DEV_SEED=1`. It creates one synthetic patient and sample readings. It does not reset the database, overwrite existing readings, or change an existing password.

```powershell
$env:SWEETY_ALLOW_DEV_SEED = "1"
npm run db:seed
```

```bash
SWEETY_ALLOW_DEV_SEED=1 npm run db:seed
```

Local demonstration credentials:

- Email: `lina.demo@example.com`
- Password: `demo-password-only`, unless `SWEETY_DEMO_PASSWORD` is set

The seed refuses production, refuses the test database, and stops if `lina.demo@example.com` already belongs to an account that cannot be reused safely.

### Development execution

```bash
npm run dev
```

This starts the API on port 3010, connected to the persistent development database, and the Vite client on port 5173. Open `http://localhost:5173`.

- `GET /api/health` reports that the API process is running
- `GET /api/ready` reports whether the configured database and required schema are available

The client uses these APIs for authentication, readings, and reports. The health and readiness endpoints can be checked with an HTTP client.

## Architecture

Sweety is a modular monolith: a React single-page application, one Express API, and PostgreSQL.

```mermaid
flowchart TB
  Browser[Browser]
  SPA[React application]
  HTTP[Express HTTP layer]
  Security[Security headers, sessions, CSRF]
  Auth[Auth]
  Readings[Readings]
  Reports[Reports]
  Pool[pg pool]
  DB[(PostgreSQL)]

  Browser --> SPA
  SPA -->|"/api"| HTTP
  HTTP --> Security
  Security --> Auth
  Security --> Readings
  Security --> Reports
  Auth --> Pool
  Readings --> Pool
  Reports --> Pool
  Security --> Pool
  Pool --> DB

  classDef frontend fill:#D7EBE7,stroke:#176B63,color:#102824
  classDef backend fill:#D9E6F5,stroke:#2F5D8C,color:#102033
  classDef security fill:#E7E0F2,stroke:#5B4B8A,color:#241B3A
  classDef database fill:#F4E7C8,stroke:#8A6A2F,color:#3A2C12

  class Browser,SPA frontend
  class HTTP,Auth,Readings,Reports,Pool backend
  class Security security
  class DB database
```

The browser talks to one origin. In development, Vite proxies `/api` to Express. When `NODE_ENV=production`, Express serves the built frontend and the API from the same origin.

| Component       | Responsibility                                                  |
| --------------- | --------------------------------------------------------------- |
| React SPA       | Authentication, daily overview, reading management, and reports |
| HTTP layer      | JSON parsing, request logging, error mapping                    |
| Security        | Headers, session lookup, CSRF, origin checks                    |
| Auth            | Register, login, logout, password change, password hashing      |
| Readings        | Owned reading create, list, retrieve, replace, delete           |
| Reports         | Daily rows and inclusive range statistics                       |
| Database access | Connection pool and parameterized SQL                           |

### Production serving

```mermaid
flowchart LR
  Browser[Browser]
  Express[Express]
  Static[Built client]
  API["/api modules"]
  Pool[pg pool]
  DB[(PostgreSQL)]

  Browser -->|"same origin"| Express
  Express --> Static
  Express --> API
  API --> Pool
  Pool --> DB

  classDef frontend fill:#D7EBE7,stroke:#176B63,color:#102824
  classDef backend fill:#D9E6F5,stroke:#2F5D8C,color:#102033
  classDef database fill:#F4E7C8,stroke:#8A6A2F,color:#3A2C12

  class Browser,Static frontend
  class Express,API,Pool backend
  class DB database
```

Unknown `/api` routes return JSON errors. Client routes fall back to `index.html`.

## Engineering decisions

Detailed records are in [docs/engineering-decisions.md](docs/engineering-decisions.md).

| Decision             | Problem                                        | Approach                                                     | Trade-off                                |
| -------------------- | ---------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------- |
| Modular monolith     | Extra services add cost for a small workload   | One Express process with auth, readings, and reports modules | Frontend and API release together        |
| Parameterized SQL    | Schema rules and aggregates must stay explicit | `pg` with parameterized queries                              | More hand-written SQL than an ORM        |
| Database constraints | Application checks can miss races              | PostgreSQL enforces keys, slots, range, and uniqueness       | Application and database checks overlap  |
| Server-side sessions | Logout and revocation need server state        | Session rows in PostgreSQL, httpOnly cookie                  | Session rows must be stored and expired  |
| Same-origin delivery | Split origins complicate cookie auth           | Vite proxy in development; Express serves both in production | Development uses two Node processes      |
| Calendar dates       | Timestamps can shift the civil day             | Store `YYYY-MM-DD`; evaluate today in Asia/Kolkata           | Other timezones may differ near midnight |
| Offset pagination    | History can grow beyond one screen             | Paginate lists; keep reports unpaginated                     | Later requests can see shifted rows      |
| On-demand reports    | Stored aggregates can go stale                 | Calculate from source readings at request time               | Each report reads current rows           |
| Daily consistency    | Daily stats and listed readings must match     | Load that date's owned rows once                             | Daily reports stay within four slots     |
| Isolated databases   | Tests must not write development data          | Separate Compose services, URLs, and storage                 | Local setup requires Docker Compose      |

## Technology stack

Technology marks are local Simple Icons SVGs, used to identify the implemented tools. `bcrypt` and `pg` are listed as text because this set does not include suitable official icons for them.

### Client

| Mark                                                                                        | Technology | Role                                |
| ------------------------------------------------------------------------------------------- | ---------- | ----------------------------------- |
| <img src="docs/assets/logos/react.svg" width="28" height="28" alt="React logo" />           | React      | Client UI                           |
| <img src="docs/assets/logos/typescript.svg" width="28" height="28" alt="TypeScript logo" /> | TypeScript | Client and API language             |
| <img src="docs/assets/logos/vite.svg" width="28" height="28" alt="Vite logo" />             | Vite       | Client development server and build |

### API and data

| Mark                                                                                                                                                                                                                 | Technology      | Role                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------- |
| <img src="docs/assets/logos/nodejs.svg" width="28" height="28" alt="Node.js logo" />                                                                                                                                 | Node.js         | API runtime               |
| <img src="docs/assets/logos/express.svg#gh-light-mode-only" width="28" height="28" alt="Express logo" /><img src="docs/assets/logos/express-dark.svg#gh-dark-mode-only" width="28" height="28" alt="Express logo" /> | Express         | HTTP API                  |
| <img src="docs/assets/logos/zod.svg" width="28" height="28" alt="Zod logo" />                                                                                                                                        | Zod             | Request validation        |
| <img src="docs/assets/logos/postgresql.svg" width="28" height="28" alt="PostgreSQL logo" />                                                                                                                          | PostgreSQL 18.7 | System of record          |
| <img src="docs/assets/logos/docker.svg" width="28" height="28" alt="Docker logo" />                                                                                                                                  | Docker          | Local PostgreSQL services |
|                                                                                                                                                                                                                      | bcrypt          | Password hashing          |
|                                                                                                                                                                                                                      | pg              | Parameterized SQL access  |

### Verification

| Mark                                                                                                        | Technology            | Role                   |
| ----------------------------------------------------------------------------------------------------------- | --------------------- | ---------------------- |
| <img src="docs/assets/logos/vitest.svg" width="28" height="28" alt="Vitest logo" />                         | Vitest                | Unit and API tests     |
| <img src="docs/assets/logos/testing-library.svg" width="28" height="28" alt="React Testing Library logo" /> | React Testing Library | Client component tests |
| <img src="docs/assets/logos/eslint.svg" width="28" height="28" alt="ESLint logo" />                         | ESLint                | Linting                |
| <img src="docs/assets/logos/prettier.svg" width="28" height="28" alt="Prettier logo" />                     | Prettier              | Formatting             |
| <img src="docs/assets/logos/github-actions.svg" width="28" height="28" alt="GitHub Actions logo" />         | GitHub Actions        | Continuous integration |

## Development guide

### Local topology

```mermaid
flowchart TB
  Browser["Browser :5173"]
  Vite[Vite dev server]
  API["Express API :PORT"]
  DevDB[("Dev PostgreSQL :5433")]
  Tests[Vitest integration tests]
  TestDB[("Test PostgreSQL :5434")]

  Browser --> Vite
  Vite -->|"proxy /api"| API
  API -->|"DATABASE_URL"| DevDB
  Tests -->|"TEST_DATABASE_URL"| TestDB

  classDef frontend fill:#D7EBE7,stroke:#176B63,color:#102824
  classDef backend fill:#D9E6F5,stroke:#2F5D8C,color:#102033
  classDef database fill:#F4E7C8,stroke:#8A6A2F,color:#3A2C12
  classDef infra fill:#E6E8EC,stroke:#4B5563,color:#1F2933

  class Browser,Vite frontend
  class API backend
  class DevDB,TestDB database
  class Tests infra
```

`npm run dev` runs `scripts/dev.mjs`, which starts the API through `tsx watch` and the Vite client. Frontend changes use HMR. Backend source changes restart the API watcher. Dockerized PostgreSQL stays independent.

The API loads the root `.env` file without overriding variables already present in the process environment. `npm run dev` applies the development values from `.env` to its child processes, so variables left by isolated verification do not redirect development to the test database. The development API listens on port 3010, and the development Vite server on port 5173 proxies `/api` to port 3010. Startup output identifies the runtime mode, API port, and database name without printing credentials.

Sign in to an existing development account at `http://localhost:5173/login`.

`npm run dev:isolated` starts isolated verification on frontend port 5174 and API port 3011, using the test database `sweety_test` on port 5434. Accounts stored in the development database do not exist there. Stop isolated verification when it finishes.

### Separate frontend and backend execution

```bash
npm run dev --workspace=server
npm run dev --workspace=client
```

Use `npm run dev` for development. It starts the API on port 3010 against the persistent development database and starts Vite on port 5173 with its proxy aimed at port 3010.

```bash
npm run dev:isolated
```

This command is reserved for isolated verification on `http://localhost:5174`.

Vite still listens on 5173 and exits if that port is occupied.

### Production-style local execution

```bash
npm run build
npm start
```

`npm run build` writes `client/dist` and `server/dist`. `npm start` runs `node dist/server.js`.

The copied local `.env` sets `NODE_ENV=development`. In that mode, `npm start` serves the API and does not serve the built client. Express serves the SPA only when `NODE_ENV=production`. A production-style run is not a public deployment, and production configuration remains enforced:

- `NODE_ENV=production`
- explicit `DATABASE_URL`
- HTTPS `APP_ORIGIN` with no path
- `SESSION_COOKIE_SECURE=true`
- `BCRYPT_COST` from 12 to 15
- a unique `CSRF_SECRET` of at least 32 characters that is not a development or test placeholder

### Command reference

| Purpose                                        | Command                              |
| ---------------------------------------------- | ------------------------------------ |
| Install from the lockfile                      | `npm ci`                             |
| Start API and client                           | `npm run dev`                        |
| Start isolated verification on 5174 and 3011   | `npm run dev:isolated`               |
| Start development database                     | `npm run db:up`                      |
| Show Compose service status                    | `npm run db:health`                  |
| Apply development migrations                   | `npm run db:migrate`                 |
| Stop development database, keep volume         | `npm run db:down`                    |
| Seed local demo data                           | `npm run db:seed`                    |
| Start test database                            | `npm run db:test:up`                 |
| Apply test migrations                          | `npm run db:migrate:test`            |
| Stop test database                             | `npm run db:test:down`               |
| Start test database, migrate, run server tests | `npm run db:test`                    |
| Lint                                           | `npm run lint`                       |
| Check formatting                               | `npm run format:check`               |
| Write formatting                               | `npm run format`                     |
| Typecheck                                      | `npm run typecheck`                  |
| Full quality gate                              | `npm run check`                      |
| Preview built client with Vite                 | `npm run preview --workspace=client` |

`npm run db:down` and `npm run db:test:down` stop containers and keep the development volume.

### Local ports

| Service                | Default          |
| ---------------------- | ---------------- |
| Vite client            | `5173`           |
| Express API            | `3010`           |
| Isolated frontend      | `5174`           |
| Isolated API           | `3011`           |
| Development PostgreSQL | `127.0.0.1:5433` |
| Test PostgreSQL        | `127.0.0.1:5434` |

`GET /api/health` does not check the database. `GET /api/ready` succeeds only when the database is reachable, migration `001_create_sweety_schema` is recorded, and tables `users`, `glucose_readings`, and `sessions` exist.

### Environment configuration

| Variable                | Requirement                       | Default or notes                                       |
| ----------------------- | --------------------------------- | ------------------------------------------------------ |
| `NODE_ENV`              | Optional locally                  | Defaults to `development`                              |
| `PORT`                  | Optional locally                  | Local development uses `3010`                          |
| `SWEETY_RUNTIME_MODE`   | Optional                          | `development`, or `isolated` for isolated verification |
| `APP_TIMEZONE`          | Must be `Asia/Kolkata` when set   | Defaults to `Asia/Kolkata`                             |
| `DATABASE_URL`          | Required to start the API         | No runtime default                                     |
| `TEST_DATABASE_URL`     | Required for tests                | Must not match `DATABASE_URL`                          |
| `APP_ORIGIN`            | Required in production            | Local default `http://localhost:5173`                  |
| `SESSION_COOKIE_SECURE` | Must not be `false` in production | Local default `false`                                  |
| `BCRYPT_COST`           | Optional                          | `12` locally, `4` in tests                             |
| `CSRF_SECRET`           | Required in production            | Minimum 32 characters                                  |
| `SWEETY_DEV_DB_PORT`    | Optional Compose override         | Defaults to `5433`                                     |
| `SWEETY_TEST_DB_PORT`   | Optional Compose override         | Defaults to `5434`                                     |
| `SWEETY_ALLOW_DEV_SEED` | Required for seed                 | Must be `1`                                            |
| `SWEETY_DEMO_PASSWORD`  | Optional seed override            | Defaults to `demo-password-only`                       |

If a Compose database port changes, update `DATABASE_URL` or `TEST_DATABASE_URL` to the same port. The API connects through those URLs.

### Troubleshooting

**API port already in use.** Development uses API port 3010. Stop the Sweety process that already owns that port, then start `npm run dev` again.

**Sign in reports invalid credentials for an existing account.** Confirm the address is `http://localhost:5173/login`. The isolated verification address `http://localhost:5174/login` uses the disposable test database, where development accounts are absent. The development API refuses to start when its database target is the test database.

**Database unavailable.** Start the development database and confirm `DATABASE_URL`. `GET /api/ready` returns `503` when the database cannot be used.

**Migrations not applied.** `GET /api/health` can succeed while `GET /api/ready` fails. Run `npm run db:migrate` or `npm run db:migrate:test`.

**Frontend cannot reach the API.** Confirm the API port Vite is proxying to, then restart Vite after changing `PORT`.

**Environment changes ignored.** Existing process variables take precedence over `.env`. Restart the API after editing `.env`.

**Formatting or line-ending failures.** Repository text files check out as LF through `.gitattributes`. Run `npm run format:check`.

## Database design

```mermaid
erDiagram
  users ||--o{ glucose_readings : user_id
  users ||--o{ sessions : user_id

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

Foreign keys keep readings and sessions attached to an existing user and cascade on user delete. Authorization is separate: every reading and report query also filters by the authenticated session user id. Missing and foreign reading ids both return not found.

| Constraint                           | Rule                                    |
| ------------------------------------ | --------------------------------------- |
| `users.email`                        | Unique, trimmed, and lowercased         |
| `glucose_mg_dl`                      | Integer from 40 to 600                  |
| `time_slot`                          | One of the four allowed storage keys    |
| `(user_id, reading_date, time_slot)` | Unique                                  |
| `sessions`                           | Hashed verifier, CSRF token, and expiry |

Four allowed slots plus composite uniqueness guarantee at most four readings per user per day.

`GET /api/readings` counts and lists inside one `REPEATABLE READ READ ONLY` transaction, so `items`, `totalItems`, and `totalPages` share one snapshot. Offset pagination can still shift across later requests if readings change between calls.

Migrations also create `schema_migrations` for applied ids and checksums.

The development database uses volume `sweety_postgres_dev_data` on port 5433. The test database uses disposable storage on port 5434. Tests require `TEST_DATABASE_URL`, verify the connected identity, and refuse to run against the development database.

The application used for manual testing must connect to the development database through `DATABASE_URL`. Automated tests delete sessions, readings, and users from the test database before each test and when a test file finishes. Do not point the manual-testing API at `TEST_DATABASE_URL`: an account registered there can disappear when tests run, so a later login reports invalid credentials and registering the same email can succeed again.

If browser verification uses the test database, start it with `npm run dev:isolated`, which uses frontend port 5174, API port 3011, and `sweety_test`. Keep it apart from manual testing, and stop it when verification ends. Do not run automated tests while that verification is in use. A development API that is pointed at the test database exits during startup.

```bash
docker compose exec sweety-postgres psql -U sweety -d sweety
docker compose exec sweety-postgres-test psql -U sweety_test -d sweety_test
```

## API overview

Base path: `/api`. Authenticated requests send the session cookie. `POST`, `PUT`, and `DELETE` send `X-CSRF-Token`. Register and login use the anonymous CSRF token from `GET /api/auth/csrf`. State-changing requests also require an exact `Origin` or `Referer` match with `APP_ORIGIN`.

Details are in [docs/api-contract.md](docs/api-contract.md).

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

List queries accept `page`, `pageSize`, `from`, `to`, and `timeSlot`. Default page size is 20; maximum is 50.

### Reports

| Method | Path                         | Auth    |
| ------ | ---------------------------- | ------- |
| `GET`  | `/api/reports/daily`         | Session |
| `GET`  | `/api/reports/month-to-date` | Session |
| `GET`  | `/api/reports/monthly`       | Session |

Each report requires `date`. Daily covers that date and includes `items`. Month-to-date covers the first day of the month through the selected date. Monthly covers the complete previous calendar month.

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

Response types:

- `count`, `highest`, and `lowest` are JSON numbers
- `average` is a one-decimal numeric string such as `"121.4"`
- empty reports use `count` `0` and null `highest`, `lowest`, and `average`
- identifiers and dates remain strings

### Health and readiness

| Method | Path          | Auth |
| ------ | ------------- | ---- |
| `GET`  | `/api/health` | None |
| `GET`  | `/api/ready`  | None |

## Testing and continuous integration

Server tests use Vitest and Supertest against PostgreSQL. Client tests use Vitest and React Testing Library.

| Area           | Coverage                                        |
| -------------- | ----------------------------------------------- |
| Validation     | Request shapes, dates, slots, glucose range     |
| Authentication | Registration, login, sessions, CSRF, throttling |
| Ownership      | Cross-user reading and report isolation         |
| Persistence    | Constraints, migrations, concurrent writes      |
| Lists          | Pagination, filters, snapshot-consistent totals |
| Reports        | Ranges, rounding, empty results, freshness      |
| Failures       | Database unavailability and safe error mapping  |

### Testing

```bash
npm run db:test:up
npm run db:migrate:test
npm test
```

```bash
npm run test --workspace=server -- tests/reports/ranges.test.ts
npm run test --workspace=client
npm run check
```

The suite contains 156 server tests and 46 client tests.

### CI stages

```mermaid
flowchart LR
  Checkout[Checkout]
  Setup[Node.js and PostgreSQL]
  Install[npm ci]
  Quality[Lint, format, typecheck]
  Migrate[Test migrations]
  Test[Tests]
  Build[Build]

  Checkout --> Setup --> Install --> Quality --> Migrate --> Test --> Build

  classDef infra fill:#E6E8EC,stroke:#4B5563,color:#1F2933
  classDef backend fill:#D9E6F5,stroke:#2F5D8C,color:#102033
  class Checkout,Setup infra
  class Install,Quality,Migrate,Test,Build backend
```

| Stage        | Workflow step                                  |
| ------------ | ---------------------------------------------- |
| Checkout     | `actions/checkout`                             |
| Runtime      | Node.js from `.nvmrc`; PostgreSQL 18.7 service |
| Install      | `npm ci`                                       |
| Code quality | `lint`, `format:check`, `typecheck`            |
| Database     | `npm run db:migrate:test`                      |
| Tests        | `npm test`                                     |
| Build        | `npm run build`                                |

These checks are not accessibility certification, penetration testing, or production load testing.

## Repository structure

```text
client/                 React application and Vite configuration
server/                 Express API, SQL migrations, seed, and tests
docs/                   Product and engineering documentation
docs/assets/logos/      Local technology marks for this README
scripts/                Development launcher and Compose helpers
.github/workflows/      GitHub Actions CI workflow
compose.yaml            Local PostgreSQL services
.env.example            Non-secret configuration template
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

- Application timezone is Asia/Kolkata.
- Calendar dates before year 0100 are rejected by the current date validator.
- There is no password recovery or email verification.
- Login and registration throttling is in-process and resets on restart.
- Concurrent edits of the same reading use last-write-wins.
- Reports are calculated on demand; separate requests may observe different committed states.
- Report charts show recorded values only and do not estimate missing readings.
- Patients can change their password from the account menu. Password recovery is not included.

Query-plan review or a shared rate-limit store should wait for measured need. Charts remain optional.
