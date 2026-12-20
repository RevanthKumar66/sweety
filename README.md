# <img src="client/public/favicon.svg" width="36" height="36" alt="" /> Sweety — Blood Glucose Tracker

[![CI](https://github.com/RevanthKumar66/sweety/actions/workflows/ci.yml/badge.svg)](https://github.com/RevanthKumar66/sweety/actions/workflows/ci.yml)

Sweety is a web application for recording personal blood glucose readings and reviewing them over time. A person can keep up to four readings for each day, one for each supported time slot, correct or remove earlier entries, and see daily, month-to-date, and previous-month summaries.

Keeping glucose records in separate notes or spreadsheets makes it harder to find earlier values and compare periods. Sweety keeps structured daily records and historical summaries in one application. Each account can access only its own readings and reports.

Sweety stores and summarizes measurements. It does not provide clinical interpretations, diagnoses, or treatment recommendations, and it is not a replacement for professional medical care.

[Capabilities](#key-capabilities) · [Screenshots](#application-screenshots) · [Architecture](#system-architecture) · [Getting started](#getting-started) · [API](#api-overview) · [Testing](#testing-and-quality-assurance) · [Limitations](#assumptions-and-current-limitations)

## Product preview

![Sweety Overview showing four readings for the day and the daily summary](docs/assets/screenshots/overview.png)

The Overview lists the readings recorded for today in each time slot and summarizes the highest value, lowest value, average, and count.

## Key capabilities

### Account and session management

- Register with a name, email address, and password.
- Sign in, stay signed in after a page refresh, and sign out.
- Change the password from the account menu. A successful change ends every session for that account.
- Duplicate email addresses are rejected after trimming and lowercasing.

### Daily glucose tracking

- Record a reading with a calendar date, a time slot, and a glucose value in mg/dL.
- Use the four supported slots: Morning (fasting), After breakfast, After lunch, and After dinner.
- Slots that already have a reading are marked as recorded, and a day with all four slots shows the recorded values with links to edit them.
- See today's readings and today's summary on the Overview.

### Reading history and management

- Browse reading history, newest date first, with 20 readings per page.
- Filter history by an inclusive date range and by time slot.
- Edit a reading's date, time slot, or glucose value.
- Delete a reading after confirming the deletion.

### Reporting and visualization

- Daily, month-to-date, and previous-calendar-month reports.
- Highest, lowest, count, and average rounded half-up to one decimal place.
- Daily reports show recorded values by time slot. Period reports show recorded values across the selected dates.
- Empty periods show a friendly empty state. Missing readings are not shown as zero.

### Responsive and accessible experience

- Desktop navigation in the header and bottom navigation on small screens.
- Reading actions on mobile are available from a compact menu.
- Forms use visible labels, validation messages are associated with their fields, and dialogs support keyboard navigation and Escape.
- Layouts adapt to narrow screens, enlarged text, and browser zoom.

## Application screenshots

| Sign in                                                                             | Create account                                                                                           |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| ![Sign in page with email and password fields](docs/assets/screenshots/sign-in.png) | ![Create account page with name, email, and password fields](docs/assets/screenshots/create-account.png) |
| Sign in                                                                             | Create account                                                                                           |

| Overview                                                                            | Add reading                                                                                            |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| ![Overview with today's readings and summary](docs/assets/screenshots/overview.png) | ![Add reading dialog with date, time slot, and glucose value](docs/assets/screenshots/add-reading.png) |
| Overview                                                                            | Add reading                                                                                            |

| Reading history                                                                          | Reports                                                                                                |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| ![Reading history with date and time-slot filters](docs/assets/screenshots/readings.png) | ![Daily report with statistics, chart, and readings by time slot](docs/assets/screenshots/reports.png) |
| Reading history                                                                          | Daily report                                                                                           |

The screenshots use fictional accounts and readings.

## Technology stack

Technology marks are local Simple Icons SVGs, used to identify the implemented tools. `bcrypt` and `pg` are listed as text because this set does not include suitable official icons for them.

### Client

| Mark                                                                                        | Technology | Role                                |
| ------------------------------------------------------------------------------------------- | ---------- | ----------------------------------- |
| <img src="docs/assets/logos/react.svg" width="28" height="28" alt="React logo" />           | React 19   | Client UI                           |
| <img src="docs/assets/logos/typescript.svg" width="28" height="28" alt="TypeScript logo" /> | TypeScript | Client, API, and test language      |
| <img src="docs/assets/logos/vite.svg" width="28" height="28" alt="Vite logo" />             | Vite 8     | Client development server and build |

The interface uses custom CSS with shared design tokens.

### API and data

| Mark                                                                                                                                                                                                                 | Technology      | Role                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ------------------------- |
| <img src="docs/assets/logos/nodejs.svg" width="28" height="28" alt="Node.js logo" />                                                                                                                                 | Node.js 22.24.0 | API runtime               |
| <img src="docs/assets/logos/express.svg#gh-light-mode-only" width="28" height="28" alt="Express logo" /><img src="docs/assets/logos/express-dark.svg#gh-dark-mode-only" width="28" height="28" alt="Express logo" /> | Express 5       | HTTP API                  |
| <img src="docs/assets/logos/zod.svg" width="28" height="28" alt="Zod logo" />                                                                                                                                        | Zod             | Request validation        |
| <img src="docs/assets/logos/postgresql.svg" width="28" height="28" alt="PostgreSQL logo" />                                                                                                                          | PostgreSQL 18.7 | System of record          |
| <img src="docs/assets/logos/docker.svg" width="28" height="28" alt="Docker logo" />                                                                                                                                  | Docker          | Local PostgreSQL services |
|                                                                                                                                                                                                                      | bcrypt          | Password hashing          |
|                                                                                                                                                                                                                      | pg              | Parameterized SQL access  |

### Verification

| Mark                                                                                                        | Technology            | Role                       |
| ----------------------------------------------------------------------------------------------------------- | --------------------- | -------------------------- |
| <img src="docs/assets/logos/vitest.svg" width="28" height="28" alt="Vitest logo" />                         | Vitest                | Unit and API integration   |
| <img src="docs/assets/logos/testing-library.svg" width="28" height="28" alt="React Testing Library logo" /> | React Testing Library | Client component tests     |
|                                                                                                             | Supertest             | HTTP requests in API tests |
|                                                                                                             | Playwright            | Browser end-to-end tests   |
| <img src="docs/assets/logos/eslint.svg" width="28" height="28" alt="ESLint logo" />                         | ESLint                | Linting                    |
| <img src="docs/assets/logos/prettier.svg" width="28" height="28" alt="Prettier logo" />                     | Prettier              | Formatting                 |
| <img src="docs/assets/logos/github-actions.svg" width="28" height="28" alt="GitHub Actions logo" />         | GitHub Actions        | Continuous integration     |

This stack fits a single-user-data application with relational integrity rules. React provides the interactive interface, Express serves the API and, in production, the built client, and PostgreSQL enforces ownership, allowed values, and uniqueness. Parameterized SQL keeps those constraints and the report queries visible.

## System architecture

Sweety is a modular monolith: a React single-page application, one Express API, and PostgreSQL.

```mermaid
flowchart TB
  Browser[Browser]
  SPA[React frontend]
  HTTP[Express API]
  Security[Security headers, sessions, CSRF, origin checks]
  Auth[Authentication module]
  Readings[Reading management module]
  Reports[Reporting module]
  Pool[pg connection pool]
  DB[(PostgreSQL)]

  Browser --> SPA
  SPA -->|"/api requests with session cookie"| HTTP
  HTTP --> Security
  Security --> Auth
  Security --> Readings
  Security --> Reports
  Auth --> Pool
  Readings --> Pool
  Reports --> Pool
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

In development, the browser loads the client from Vite on port 5173, and Vite proxies `/api` requests to Express on port 3010. In production, Express serves the built client and the API from the same origin.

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

| Component                 | Responsibility                                                  |
| ------------------------- | --------------------------------------------------------------- |
| React frontend            | Authentication, daily overview, reading management, and reports |
| Express HTTP layer        | JSON parsing, request logging, error mapping                    |
| Security                  | Headers, session lookup, CSRF, origin checks                    |
| Authentication module     | Registration, login, logout, password change, password hashing  |
| Reading management module | Owned reading create, list, retrieve, replace, delete           |
| Reporting module          | Daily rows and inclusive range statistics                       |
| Database access           | Connection pool and parameterized SQL                           |

The modular monolith gives each module a clear responsibility, keeps deployment to one application process and one database, and keeps data integrity rules in one place. The expected workload does not require separately deployed services, queues, or a distributed cache, so that additional operational complexity was avoided.

## Engineering design decisions

Detailed records are in [docs/engineering-decisions.md](docs/engineering-decisions.md).

| Decision                                | Reason                                                                               | Trade-off                                            |
| --------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| PostgreSQL instead of document storage  | Relational constraints enforce ownership, allowed slots, value range, and uniqueness | Schema changes require migrations                    |
| Modular monolith                        | One application process with authentication, readings, and reports modules is enough | Frontend and API release together                    |
| Server-managed sessions                 | Logout, expiry, and password-change revocation need server state                     | Session rows are stored and expired in PostgreSQL    |
| Database-enforced uniqueness            | Concurrent requests for the same user, date, and slot must store only one reading    | Application and database checks overlap              |
| Parameterized SQL with `pg`             | The schema is small, and constraints and aggregates stay explicit                    | More hand-written SQL than an ORM                    |
| Shared responsive UI components         | Dialogs, popovers, selects, and form controls behave consistently across screens     | Components are maintained within the project         |
| Separate development and test databases | Automated tests must not change development data                                     | Local setup runs two PostgreSQL services             |
| Server-side report calculations         | Reports stay consistent with source readings after edits and deletions               | Each report request reads the current readings       |
| Offset pagination                       | Page numbers suit a modest history and are simple to test                            | Changes between requests can shift rows across pages |
| Same-origin production architecture     | Cookie authentication stays simple without cross-origin configuration                | The client and API are deployed together             |
| Calendar dates in Asia/Kolkata          | A reading belongs to a civil date, and a fixed timezone makes “today” predictable    | Other timezones may differ near midnight             |

## Database design

```mermaid
erDiagram
  users ||--o{ glucose_readings : "owns"
  users ||--o{ sessions : "has"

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

  schema_migrations {
    text id PK
    text checksum
    timestamptz applied_at
  }
```

| Table               | Purpose                                                                               |
| ------------------- | ------------------------------------------------------------------------------------- |
| `users`             | Account name, normalized email, and bcrypt password hash                              |
| `glucose_readings`  | Readings owned by one user, with a calendar date, time slot, and glucose value        |
| `sessions`          | Active server sessions, each with a hashed verifier, a CSRF token, and an expiry time |
| `schema_migrations` | Applied migration identifiers and checksums                                           |

- `users.id` and `glucose_readings.id` are identity primary keys. `sessions.id` is a text primary key.
- `glucose_readings.user_id` and `sessions.user_id` reference `users.id` and cascade when a user is deleted.
- `users.email` is unique and must be trimmed and lowercased.
- `glucose_readings.time_slot` accepts only `morning_fasting`, `after_breakfast`, `after_lunch`, and `after_dinner`.
- `glucose_readings.glucose_mg_dl` must be an integer from 40 to 600.
- `glucose_readings_user_date_slot_unique` makes `(user_id, reading_date, time_slot)` unique.
- `sessions.verifier_hash` is unique. Indexes on `sessions.user_id` and `sessions.expires_at` support revocation and expiry cleanup.

If concurrent requests try to create the same user, date, and slot, PostgreSQL accepts one insert and rejects the others through the unique constraint. The API converts that conflict into a `409` response, so duplicate rows are not stored.

Sessions expire after seven days. Logout deletes the current session. A password change deletes every session belonging to that user in the same transaction that stores the new password hash. Expired sessions are removed at process start, during login, and when an expired session is presented.

Migrations are versioned SQL files in `server/migrations`. A small runner applies them in order, uses an advisory lock, records SHA-256 checksums, and runs each migration in a transaction. Migrations run through explicit commands and do not run when the application starts.

## Business rules

| Rule                          | Behavior                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------ |
| Time slots                    | Morning (fasting), After breakfast, After lunch, and After dinner                                      |
| Glucose value                 | Required whole number from 40 to 600, inclusive                                                        |
| Unit                          | mg/dL                                                                                                  |
| Reading date                  | A real calendar date that is today or earlier in Asia/Kolkata                                          |
| Maximum readings per day      | Four, which follows from the four slots and the uniqueness rule                                        |
| Date and time-slot uniqueness | One reading per user, date, and time slot                                                              |
| Ownership                     | A user can view, edit, and delete only their own readings, and reports include only their own readings |
| Editing                       | Date and time slot can change if the result still satisfies the same rules                             |
| Deletion                      | Permanent after confirmation                                                                           |

### Reporting periods

Let `D` be the selected date. All ranges include both boundary dates.

| Report         | Range                                                           |
| -------------- | --------------------------------------------------------------- |
| Daily          | `D`                                                             |
| Month to date  | First day of `D`'s month through `D`                            |
| Previous month | First through last day of the calendar month before `D`'s month |

Example: if `D` is `2024-03-15`, month to date covers `2024-03-01` through `2024-03-15`, and the previous month covers `2024-02-01` through `2024-02-29`.

### Calculation example

Fictional readings for one day:

| Time slot         | Value |
| ----------------- | ----- |
| Morning (fasting) | 120   |
| After breakfast   | 212   |
| After lunch       | 104   |
| After dinner      | 304   |

The daily report returns highest `304`, lowest `104`, count `4`, and average `(120 + 212 + 104 + 304) / 4 = 185.0`.

For the values 100, 101, and 101, the average is 100.666…, which rounds half-up to `100.7`. A period without readings returns count `0` and null highest, lowest, and average values.

## Authentication and security

Authentication identifies the user. Authorization decides which data that user can access.

1. Registration stores the password as a bcrypt hash. Registration does not sign the user in.
2. Sign-in verifies the password with bcrypt and creates a session in PostgreSQL.
3. The browser receives the session identifier in an httpOnly, SameSite=Lax cookie. Production uses the `Secure` attribute and the `__Host-` cookie prefix.
4. The session cookie stores a session identifier and a verifier. The database stores a hash of the verifier.
5. Protected requests load the session and use its user id for every reading and report query.
6. State-changing requests require the `X-CSRF-Token` header and an `Origin` or `Referer` that matches `APP_ORIGIN`.

```mermaid
sequenceDiagram
  participant Browser
  participant API as Express API
  participant DB as PostgreSQL

  Browser->>API: GET /api/auth/csrf
  API-->>Browser: Anonymous CSRF token and pre-authentication cookie
  Browser->>API: POST /api/auth/login with CSRF token and Origin
  API->>DB: Verify bcrypt hash and create session
  API-->>Browser: Session cookie and session CSRF token
  Browser->>API: GET /api/readings with session cookie
  API->>DB: Select readings where user_id is the session user
  DB-->>API: Owned readings
  API-->>Browser: Reading list
```

Implemented controls:

| Control                  | Implementation                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------ |
| Password storage         | bcrypt hashes, cost 12 by default, with passwords longer than 72 UTF-8 bytes rejected            |
| Session cookie           | httpOnly, SameSite=Lax, path `/`, seven-day lifetime, Secure in production                       |
| Session storage          | Hashed verifier in PostgreSQL                                                                    |
| CSRF                     | Signed anonymous token bound to a pre-authentication cookie, and a session token after sign-in   |
| Origin validation        | State-changing requests must match `APP_ORIGIN`                                                  |
| SQL injection protection | Parameterized queries through `pg`                                                               |
| Input validation         | Zod and server-side rules for authentication, readings, filters, and report dates                |
| Ownership                | Queries are scoped to the session user. Missing and foreign reading ids both return `404`        |
| Rate limiting            | Registration, failed sign-in, and password-change attempts are limited in process memory         |
| Response headers         | `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Cross-Origin-Opener-Policy` |
| Error responses          | Consistent error codes and messages without database details                                     |
| Request logging          | Method, path without the query string, status, and duration                                      |
| Configuration            | Secrets come from environment variables. `.env` is ignored by Git                                |

Limitations of these controls:

- Rate limits are stored in process memory, reset when the process restarts, and are not shared across multiple processes.
- Registration reports that an email address is already registered.
- A stolen session cookie remains usable until logout, expiry, or password change.
- Sweety has not undergone an independent security audit. It is not clinically validated, and no claim is made about HIPAA compliance or medical certification.

## API overview

Base path: `/api`. Request and response details are in [docs/api-contract.md](docs/api-contract.md).

### Authentication

| Method | Path                 | Purpose                                            |
| ------ | -------------------- | -------------------------------------------------- |
| `GET`  | `/api/auth/csrf`     | Issue a CSRF token for the current browser context |
| `POST` | `/api/auth/register` | Create an account                                  |
| `POST` | `/api/auth/login`    | Sign in and create a session                       |
| `GET`  | `/api/auth/me`       | Return the signed-in user                          |
| `POST` | `/api/auth/logout`   | End the current session                            |
| `POST` | `/api/auth/password` | Change the password and revoke the user's sessions |

### Readings

| Method   | Path                | Purpose                                         |
| -------- | ------------------- | ----------------------------------------------- |
| `GET`    | `/api/readings`     | List owned readings with pagination and filters |
| `POST`   | `/api/readings`     | Create a reading                                |
| `GET`    | `/api/readings/:id` | Retrieve an owned reading                       |
| `PUT`    | `/api/readings/:id` | Replace an owned reading                        |
| `DELETE` | `/api/readings/:id` | Delete an owned reading                         |

List queries accept `page`, `pageSize`, `from`, `to`, and `timeSlot`. The default page size is 20, and the maximum is 50.

Create request:

```json
{
  "readingDate": "2026-03-01",
  "timeSlot": "morning_fasting",
  "glucoseMgDl": 120
}
```

### Reports

| Method | Path                         | Purpose                                             |
| ------ | ---------------------------- | --------------------------------------------------- |
| `GET`  | `/api/reports/daily`         | Statistics and readings for the selected date       |
| `GET`  | `/api/reports/month-to-date` | Statistics and readings from the first of the month |
| `GET`  | `/api/reports/monthly`       | Statistics and readings for the previous month      |

Each report requires `date`.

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

`average` is a one-decimal string. Empty reports use count `0` and null `highest`, `lowest`, and `average`. Range reports also include `items` with the readings in the period.

### Health and readiness

| Method | Path          | Purpose                                                       |
| ------ | ------------- | ------------------------------------------------------------- |
| `GET`  | `/api/health` | Report that the API process is running                        |
| `GET`  | `/api/ready`  | Report whether the database and required schema are available |

## Repository structure

```text
client/                 React application, styles, component tests, and Vite configuration
  src/                  Application code
  public/               Static files served by the client, including the favicon and fonts
server/                 Express API
  src/                  Authentication, readings, reports, database access, and configuration
  migrations/           Versioned SQL migrations
  tests/                API, database, and unit tests
e2e/                    Playwright browser tests
docs/                   Requirements, architecture, API, UI, decisions, and test plan
docs/assets/            Technology marks and application screenshots
scripts/                Development launchers, database helpers, and browser-test API launcher
.github/workflows/      GitHub Actions workflow
compose.yaml            Local PostgreSQL services
.env.example            Configuration template with placeholder values
playwright.config.ts    Browser-test configuration
```

## Getting started

### 1. Prerequisites

- Git
- Node.js 22.24.0, as pinned in `.nvmrc`
- npm 10
- Docker with Docker Compose, used only for the Sweety PostgreSQL services

Sweety binds its local databases to `127.0.0.1:5433` and `127.0.0.1:5434`.

### 2. Clone the repository

```bash
git clone https://github.com/RevanthKumar66/sweety.git
cd sweety
```

### 3. Install dependencies

```bash
npm ci
```

### 4. Configure environment variables

`.env.example` contains placeholder local values for the default ports. Never commit `.env`.

```powershell
Copy-Item .env.example .env
```

```bash
cp .env.example .env
```

| Variable                | Requirement                       | Default or notes                                           |
| ----------------------- | --------------------------------- | ---------------------------------------------------------- |
| `NODE_ENV`              | Optional locally                  | Defaults to `development`                                  |
| `PORT`                  | Optional locally                  | Local development uses `3010`                              |
| `SWEETY_RUNTIME_MODE`   | Optional                          | `development`, or `isolated` for isolated verification     |
| `APP_TIMEZONE`          | Must be `Asia/Kolkata` when set   | Defaults to `Asia/Kolkata`                                 |
| `DATABASE_URL`          | Required to start the API         | Development database connection                            |
| `TEST_DATABASE_URL`     | Required for tests                | Must differ from `DATABASE_URL`                            |
| `APP_ORIGIN`            | Required in production            | Local default `http://localhost:5173`; HTTPS in production |
| `SESSION_COOKIE_SECURE` | Must not be `false` in production | Local default `false`                                      |
| `BCRYPT_COST`           | Optional                          | `12` locally, `4` in tests, 12 to 15 in production         |
| `CSRF_SECRET`           | Required in production            | At least 32 characters and unique in production            |
| `SWEETY_DEV_DB_PORT`    | Optional Compose override         | Defaults to `5433`                                         |
| `SWEETY_TEST_DB_PORT`   | Optional Compose override         | Defaults to `5434`                                         |
| `SWEETY_ALLOW_DEV_SEED` | Required for seed                 | Must be `1`                                                |
| `SWEETY_DEMO_PASSWORD`  | Optional seed override            | Defaults to `demo-password-only`                           |

### 5. Start PostgreSQL

```bash
npm run db:up
npm run db:health
```

`npm run db:up` starts the persistent development database and waits until it is healthy.

### 6. Apply database migrations

```bash
npm run db:migrate
```

Application startup does not apply migrations.

### 7. Start the frontend and backend

```bash
npm run dev
```

This starts the API on port 3010 against the development database and the Vite client on port 5173.

### 8. Open the application

Open `http://localhost:5173`.

### 9. Load fictional demo data

The seed creates one fictional account and sample readings. It does not reset the database, overwrite existing readings, or change an existing password. It refuses production and the test database.

```powershell
$env:SWEETY_ALLOW_DEV_SEED = "1"
npm run db:seed
```

```bash
SWEETY_ALLOW_DEV_SEED=1 npm run db:seed
```

- Email: `lina.demo@example.com`
- Password: `demo-password-only`, unless `SWEETY_DEMO_PASSWORD` is set

### Development, testing, and production

| Environment | Command                        | Frontend                 | API    | Database                              |
| ----------- | ------------------------------ | ------------------------ | ------ | ------------------------------------- |
| Development | `npm run dev`                  | `http://localhost:5173`  | `3010` | Development database on `5433`        |
| Isolated    | `npm run dev:isolated`         | `http://localhost:5174`  | `3011` | Test database `sweety_test` on `5434` |
| Tests       | `npm test`, `npm run test:e2e` | Browser tests use `5175` | `3013` | Test database `sweety_test`           |
| Production  | `npm run build`, `npm start`   | Served by Express        | `PORT` | Configured `DATABASE_URL`             |

Development accounts exist only in the development database. Sign in to them at `http://localhost:5173/login`. The isolated address `http://localhost:5174` uses the test database.

### Command reference

| Purpose                                        | Command                    |
| ---------------------------------------------- | -------------------------- |
| Install from the lockfile                      | `npm ci`                   |
| Start API and client                           | `npm run dev`              |
| Start isolated verification on 5174 and 3011   | `npm run dev:isolated`     |
| Start development database                     | `npm run db:up`            |
| Show Compose service status                    | `npm run db:health`        |
| Apply development migrations                   | `npm run db:migrate`       |
| Stop development database and keep its volume  | `npm run db:down`          |
| Seed fictional demo data                       | `npm run db:seed`          |
| Start test database                            | `npm run db:test:up`       |
| Apply test migrations                          | `npm run db:migrate:test`  |
| Stop test database                             | `npm run db:test:down`     |
| Start test database, migrate, run server tests | `npm run db:test`          |
| Run server and client tests                    | `npm test`                 |
| Run browser end-to-end tests                   | `npm run test:e2e`         |
| Install the browser used by end-to-end tests   | `npm run test:e2e:install` |
| Lint                                           | `npm run lint`             |
| Check formatting                               | `npm run format:check`     |
| Write formatting                               | `npm run format`           |
| Typecheck                                      | `npm run typecheck`        |
| Build client and server                        | `npm run build`            |
| Start the built server                         | `npm start`                |
| Full quality gate                              | `npm run check`            |

### Troubleshooting

**API port already in use.** Development uses API port 3010. Stop the Sweety process that already owns that port, then start `npm run dev` again.

**Sign in reports invalid credentials for an existing account.** Confirm that the address is `http://localhost:5173/login`. The isolated address `http://localhost:5174/login` uses the test database, where development accounts do not exist.

**Database unavailable.** Start the development database and confirm `DATABASE_URL`. `GET /api/ready` returns `503` when the database cannot be used.

**Migrations not applied.** `GET /api/health` can succeed while `GET /api/ready` fails. Run `npm run db:migrate` or `npm run db:migrate:test`.

**Too many attempts.** Registration and failed sign-in attempts are limited. Wait for the limit window to pass and try again.

## Testing and quality assurance

| Layer                    | Tools                            | What it protects                                                                      |
| ------------------------ | -------------------------------- | ------------------------------------------------------------------------------------- |
| Unit tests               | Vitest                           | Date rules, validation, rounding, and configuration                                   |
| API integration tests    | Vitest and Supertest             | Authentication, sessions, CSRF, reading operations, ownership, and reports            |
| Database integrity tests | Vitest and PostgreSQL            | Constraints, migrations, and concurrent duplicate writes                              |
| Frontend component tests | Vitest and React Testing Library | Forms, validation messages, navigation, dialogs, and loading, empty, and error states |
| Browser end-to-end tests | Playwright and Chromium          | User journeys through the real client, API, and isolated PostgreSQL database          |

Automated tests use `TEST_DATABASE_URL`. They verify the connected database identity and refuse to run if the test database matches the development database. Browser tests start their own API on port 3013 and client on port 5175, and stop both when the run finishes. Each run therefore starts with fresh in-memory authentication rate limits. The tests create fictional accounts whose email addresses start with `sweety.e2e.` and remove only those accounts from the test database before and after the run.

```bash
npm run db:test:up
npm run db:migrate:test
npm test
npm run test:e2e:install
npm run test:e2e
npm run check
npm audit
```

`npm run check` runs lint, the formatting check, type checking, server and client tests, and the production build.

### Continuous integration

```mermaid
flowchart LR
  Checkout[Checkout]
  Setup[Node.js and PostgreSQL]
  Install[npm ci]
  Quality[Lint, format, typecheck]
  Migrate[Test migrations]
  Test[Server and client tests]
  Browser[Browser end-to-end tests]
  Build[Build]

  Checkout --> Setup --> Install --> Quality --> Migrate --> Test --> Browser --> Build
```

GitHub Actions runs on pushes to `main` and on pull requests to `main`. It uses Node.js from `.nvmrc` and a PostgreSQL 18.7 service containing the isolated database `sweety_test`.

Passing tests reduce risk. They do not guarantee that the application has no defects.

## Production build

```bash
npm run build
npm start
```

`npm run build` writes the client to `client/dist` and compiles the server to `server/dist`. With `NODE_ENV=production`, `npm start` runs the compiled server, which serves the built client and the API from the same origin.

Production startup requires:

- `NODE_ENV=production`
- `DATABASE_URL` for the production database
- an HTTPS `APP_ORIGIN` without a path
- `SESSION_COOKIE_SECURE=true`, which is the production default
- `BCRYPT_COST` from 12 to 15
- a unique `CSRF_SECRET` of at least 32 characters that is not a development or test placeholder

Apply migrations to the production database with the migration command before starting the application. Serve the application through HTTPS so browsers accept the Secure session cookie. Check `GET /api/health` for process health and `GET /api/ready` for database readiness.

The production server refuses to use the isolated test database. No public deployment is included in this repository.

## Assumptions and current limitations

- Readings use the four supported time slots and mg/dL only.
- “Today” and future-date checks use Asia/Kolkata.
- The previous-month report covers the complete calendar month before the selected date's month.
- Reading history uses offset pagination with 20 readings per page by default.
- Password recovery, email verification, and profile or email changes are not available. Password change is available.
- Concurrent edits of the same reading use last-write-wins.
- Rate limiting is held in process memory.
- Production requires HTTPS for secure session cookies.
- Medical interpretation, diagnosis, and treatment recommendations are outside the product's scope.

## Future improvements

- Password recovery through verified email.
- Export of reading history.
- Shared rate-limit storage if the application runs as more than one process.
- Additional glucose units with explicit conversion rules.

## Documentation

- [Product requirements](docs/requirements.md)
- [System architecture](docs/architecture.md)
- [API contract](docs/api-contract.md)
- [Engineering decisions](docs/engineering-decisions.md)
- [UI/UX specification](docs/ui-ux-spec.md)
- [Test plan](docs/test-plan.md)
