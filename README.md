# Sweety

Sweety is a responsive web application for individual patients to record blood glucose readings and review historical statistical reports. Each patient manages only their own data.

The product features are not implemented yet. This repository currently contains the engineering foundation: a React client, an Express API process, quality checks, and continuous integration configuration.

## Technology stack

- React, Vite, and TypeScript for the client
- Node.js, Express, and TypeScript for the API
- PostgreSQL for later persistence
- npm workspaces
- Custom CSS

## Repository structure

```text
client/     React application
server/     Express API
docs/       Product and engineering documentation
scripts/    Local development helpers
```

## Prerequisites

- Node.js 22.24.0, as pinned in `.nvmrc`
- npm 10 or later
- PostgreSQL will be required by the next implementation package. It is not required to start the current API process.

## Installation

```bash
npm install
```

Copy `.env.example` to `.env` if you want local overrides. The current process starts with documented defaults when `.env` is absent.

## Local development

```bash
npm run dev
```

This starts the API on port 3000 and the Vite client on port 5173. The Vite server proxies `/api` to the API so the browser stays on one origin.

`PORT` is configurable. If port 3000 is already in use, start development with the local workaround `PORT=3010`. The Vite proxy reads the same `PORT` value from the environment or the root `.env` file.

```bash
# PowerShell
$env:PORT = "3010"
npm run dev
```

Open `http://localhost:5173`. The current shell only confirms that the client renders and that `GET /api/health` responds.

## Quality checks

```bash
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
npm run check
```

`npm run check` runs lint, formatting verification, type checking, tests, and production builds. It fails if any required check fails.

## Production build

```bash
npm run build
npm start
```

In production, Express serves the built client and the API from one origin. Unknown `/api` routes return JSON errors rather than the single-page application.

## Environment configuration

| Variable                | Status         | Purpose                                                                   |
| ----------------------- | -------------- | ------------------------------------------------------------------------- |
| `NODE_ENV`              | Required now   | `development`, `test`, or `production`. Defaults to `development`.        |
| `PORT`                  | Required now   | API listen port. Defaults to `3000`. Use `3010` if `3000` is occupied.    |
| `APP_TIMEZONE`          | Required now   | Must be `Asia/Kolkata`.                                                   |
| `DATABASE_URL`          | Required later | Development database connection. Not used by the current health endpoint. |
| `TEST_DATABASE_URL`     | Required later | Isolated test database. Tests must never use the development database.    |
| `APP_ORIGIN`            | Required later | Same-origin application URL for later session and CSRF work.              |
| `SESSION_COOKIE_SECURE` | Required later | Cookie security flag for later authentication.                            |
| `BCRYPT_COST`           | Required later | Password hashing cost for later authentication.                           |

## Current status

Implemented now:

- Client and API development servers
- Process health endpoint at `GET /api/health`
- Foundation tests, lint, type checking, and production builds
- GitHub Actions workflow definition

Not implemented yet:

- Database schema, migrations, and seed data
- Registration, sign-in, sessions, and CSRF
- Reading management and reports
- Product screens and illustrations

Remote GitHub Actions results are pending repository publication.
