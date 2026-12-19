# Sweety engineering guide

Sweety is a web application that lets individual patients record blood glucose readings and review historical statistical reports.

## Documentation

Read these before changing product behavior:

1. `docs/requirements.md` — product scope, requirements, workflows, business rules, acceptance criteria, assumptions, exclusions
2. `docs/architecture.md` — runtime design, sessions, data model, integrity, and operations
3. `docs/api-contract.md` — HTTP endpoints, payloads, and error contract
4. `docs/engineering-decisions.md` — retained engineering decisions
5. `docs/ui-ux-spec.md` — visual identity, screens, components, copy, and accessibility
6. `docs/test-plan.md` — risk-based tests and requirement traceability

If a behavior change is needed, update the relevant documents and keep them consistent. Do not silently alter product behavior.

## Required technology baseline

- React
- Node.js
- Express
- PostgreSQL
- bcrypt for password hashing

Accepted additions: TypeScript and Vite. `pg` with parameterized SQL is used for PostgreSQL access. Zod validates requests. Authentication uses bcrypt and PostgreSQL-backed server sessions with an httpOnly cookie. The UI uses a custom CSS token system. Docker Compose is accepted only for dedicated local PostgreSQL services. Prisma, JWT, TanStack Query, Redux, React Hook Form, Tailwind, charting libraries, Redis, and BullMQ are not part of the current design. Do not add a dependency without a documented problem it solves.

## Invariants to preserve

- A patient can register, log in, log out, and access only their own readings and reports.
- Passwords are stored only as bcrypt hashes.
- A reading has a calendar date, one allowed time slot, and a required whole-number glucose value from 40 to 600 mg/dL inclusive.
- Allowed slots are Morning (fasting), After breakfast, After lunch, and After dinner.
- `(user, date, slot)` is unique. Four allowed slots plus uniqueness guarantee at most four readings per user per day. Do not add a redundant daily counter unless uniqueness cannot provide the same guarantee.
- Reading dates cannot be in the future.
- Reports use inclusive date ranges, isolate the authenticated user’s data, and calculate highest, lowest, average to one decimal place, and count from source readings.
- Empty reports use count `0` and null highest, lowest, and average, and show a friendly empty state.
- Do not present clinical interpretations, diagnoses, or treatment recommendations. The 40–600 range is a validation rule.

## Security and data

- Enforce authorization on the server. Scope every reading and report operation to the authenticated session user id. Ignore client-supplied ownership. Missing and foreign reading ids both return not found.
- Use cookie sessions, CSRF protection on state-changing requests, and bcrypt. Reject passwords longer than 72 UTF-8 bytes.
- Enforce applicable PostgreSQL constraints for ownership, slots, glucose range, and uniqueness.
- Return clear, actionable errors for validation, authentication, missing resources, and conflicts.
- Keep secrets in environment variables. Never commit real credentials.
- Use fake seed data only. Protect development and personal data. Tests must use an isolated database.
- Never run destructive test cleanup against `DATABASE_URL`. Require `TEST_DATABASE_URL`, verify the connected database identity, and refuse to continue if development and test targets resolve to the same database.
- Keep Sweety PostgreSQL ports bound to localhost. Do not stop, modify, or inspect unrelated databases. Do not remove the development database volume.

## UI conventions

- Follow `docs/ui-ux-spec.md` for layout, tokens, copy, and interaction.
- Keep React + Vite + TypeScript and custom CSS. Do not add a component framework for visual preference.
- Use semantic HTML, visible labels, and keyboard-accessible controls.
- Keep dates as `YYYY-MM-DD` and identifiers as strings at application boundaries.
- Display report averages with one decimal place. Do not color glucose values as clinical status.
- Preserve form values after a failed save. Do not announce success before the server confirms it.
- Use the shared validation messages in `docs/requirements.md`. Paginate historical readings; do not paginate today’s slots or report statistics.
- Keep empty, filtered-empty, loading, and failure states distinct.

## Implementation standards

- Understand the requirements before coding.
- Prefer simple, maintainable solutions with clear responsibilities.
- Avoid unnecessary abstractions and unrelated file changes.
- Handle validation failures, auth failures, missing records, database conflicts, and interrupted requests.
- Write meaningful tests for business rules, ownership, date ranges, and failure paths.
- Verify behavior before claiming completion. Do not fabricate test results, screenshots, or status.
- Keep commits focused and do not rewrite published history unless explicitly requested.

## Documentation maintenance

Keep requirements, architecture, API, UI, decisions, and tests aligned when behavior changes. Do not treat deferred tools as mandatory.

## Git and attribution

- Create a commit only after the owner approves it.
- Use the repository-local owner identity for commits.
- Do not add unsolicited automatic tool-attribution trailers.
