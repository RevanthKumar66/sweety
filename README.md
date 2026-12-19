# Sweety

Sweety is a responsive web application for individual patients to record blood glucose readings and review historical statistical reports. Each patient manages only their own data.

Product screens are not implemented yet. This repository currently contains the engineering foundation, PostgreSQL persistence, authentication, reading management APIs, reporting APIs, migrations, and continuous integration configuration.

## Technology stack

- React, Vite, and TypeScript for the client
- Node.js, Express, and TypeScript for the API
- PostgreSQL 18.7 for persistence
- `pg` with parameterized SQL
- Docker Compose for dedicated local PostgreSQL services
- npm workspaces
- Custom CSS

## Repository structure

```text
client/     React application
server/     Express API, SQL migrations, and database access
docs/       Product and engineering documentation
scripts/    Local development helpers
```

## Prerequisites

- Node.js 22.24.0, as pinned in `.nvmrc`
- npm 10 or later
- Docker Desktop with Docker Compose, used only for Sweety's PostgreSQL services

A host PostgreSQL installation is not required. If another PostgreSQL instance is already listening on port 5432, leave it unchanged. Sweety uses separate localhost ports.

## Installation

```bash
npm install
```

Copy `.env.example` to `.env` for local overrides. The example file contains placeholder local credentials only.

Git checks out repository text files as LF through `.gitattributes`. That keeps local Prettier checks aligned with CI even when Windows `core.autocrlf` is enabled.

## Local database

Start the persistent development database:

```bash
npm run db:up
```

Check service health:

```bash
npm run db:health
```

Apply development migrations:

```bash
npm run db:migrate
```

Stop the development database without deleting data:

```bash
npm run db:down
```

`npm run db:down` stops the development container and keeps the named volume `sweety_postgres_dev_data`. Do not run `docker compose down -v` against the development service.

The development database listens on `127.0.0.1:5433`. The isolated test database listens on `127.0.0.1:5434` and uses disposable storage.

Start and migrate the test database:

```bash
npm run db:test:up
npm run db:migrate:test
```

Stop the test database:

```bash
npm run db:test:down
```

If host `psql` is unavailable, inspect a Sweety database through its container:

```bash
docker compose exec sweety-postgres psql -U sweety -d sweety
docker compose exec sweety-postgres-test psql -U sweety_test -d sweety_test
```

## Local development

Start the databases and apply migrations first. Then start the API and client:

```bash
npm run db:up
npm run db:migrate
npm run dev
```

This starts the API on port 3000 and the Vite client on port 5173. The Vite server proxies `/api` to the API so the browser stays on one origin. The API requires `DATABASE_URL`. Authentication also requires `APP_ORIGIN`, `CSRF_SECRET`, `SESSION_COOKIE_SECURE`, and `BCRYPT_COST`. Local defaults are documented in `.env.example`.

`PORT` is configurable. If port 3000 is already in use, start development with the local workaround `PORT=3010`. The Vite proxy reads the same `PORT` value from the environment or the root `.env` file.

```bash
# PowerShell
$env:PORT = "3010"
npm run dev
```

Open `http://localhost:5173`. `GET /api/health` reports process health. `GET /api/ready` reports whether the configured database and required schema are available.

## Demo seed

The development seed creates one synthetic patient and sample readings. It does not reset the database, overwrite existing readings, or change an existing password.

```bash
# PowerShell
$env:SWEETY_ALLOW_DEV_SEED = "1"
npm run db:seed
```

Local demonstration credentials:

- Email: `lina.demo@example.com`
- Password: `demo-password-only`, unless `SWEETY_DEMO_PASSWORD` is set

These credentials are for local demonstration only. The seed refuses production, refuses the test database, and stops if `lina.demo@example.com` already belongs to an account that cannot be reused safely.

## Quality checks

Database tests require the isolated test database:

```bash
npm run db:test:up
npm run db:migrate:test
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
npm run check
```

`npm run db:test` starts the test database, applies test migrations, and runs the server tests. `npm run check` runs lint, formatting verification, type checking, tests, and production builds. It fails if any required check fails. Database tests do not fall back to `DATABASE_URL`.

## Production build

```bash
npm run build
npm start
```

In production, Express serves the built client and the API from one origin. Unknown `/api` routes return JSON errors rather than the single-page application. Production must set an explicit `DATABASE_URL`. Development and test defaults are not used as production credentials.

## Environment configuration

| Variable                | Status       | Purpose                                                                                 |
| ----------------------- | ------------ | --------------------------------------------------------------------------------------- |
| `NODE_ENV`              | Required now | `development`, `test`, or `production`. Defaults to `development`.                      |
| `PORT`                  | Required now | API listen port. Defaults to `3000`. Use `3010` if `3000` is occupied.                  |
| `APP_TIMEZONE`          | Required now | Must be `Asia/Kolkata`.                                                                 |
| `DATABASE_URL`          | Required now | Development or production database connection. Required to start the API.               |
| `TEST_DATABASE_URL`     | Required now | Isolated test database. Tests must never use the development database.                  |
| `APP_ORIGIN`            | Required now | Exact browser origin used for CSRF checks. Local Vite uses `http://localhost:5173`.     |
| `SESSION_COOKIE_SECURE` | Required now | Must be `true` in production. Local HTTP development uses `false`.                      |
| `BCRYPT_COST`           | Required now | Password hashing cost. Defaults to `12`, or `4` in automated tests.                     |
| `CSRF_SECRET`           | Required now | HMAC secret for anonymous CSRF tokens. Production must not use the example placeholder. |
| `SWEETY_ALLOW_DEV_SEED` | Seed only    | Must be `1` to run the development demo seed.                                           |
| `SWEETY_DEMO_PASSWORD`  | Seed only    | Optional local demo password. Defaults to `demo-password-only`.                         |

## Current status

Implemented now:

- Client and API development servers
- Process health endpoint at `GET /api/health`
- Database readiness endpoint at `GET /api/ready`
- Dedicated local PostgreSQL services, versioned migrations, and connection pooling
- Registration, login, logout, session restoration, CSRF protection, and demo seed data
- Authenticated reading create, list, retrieve, replace, and delete APIs with ownership checks
- Authenticated daily, month-to-date, and previous-month report APIs
- Database constraint tests, authentication tests, reading tests, report tests, foundation tests, lint, type checking, and production builds
- GitHub Actions workflow definition with an isolated PostgreSQL service

Not implemented yet:

- Product screens and illustrations

Database tests use independent synthetic fixtures and do not write to the development database. In-memory login throttling resets when the API process restarts and is not shared across instances.

GitHub Actions runs the quality workflow against an isolated PostgreSQL service.
