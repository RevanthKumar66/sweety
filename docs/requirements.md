# Sweety requirements

Sweety is a responsive web application for individual patients to record blood glucose measurements and review historical statistical reports. Each patient manages only their own data.

This document describes product behavior. Architecture and HTTP details belong in `docs/architecture.md` and `docs/api-contract.md`.

## Classification

| Class | Meaning                                               |
| ----- | ----------------------------------------------------- |
| REQ   | Explicit product requirement                          |
| INV   | Derived business invariant                            |
| ASM   | Documented assumption                                 |
| OPT   | Optional enhancement                                  |
| EXC   | Out of scope                                          |
| DEC   | Proposed implementation decision, recorded separately |

## Product description and user needs

Patients need to:

- Create an account and sign in.
- Add, view, edit, and delete their own glucose readings.
- Review daily, month-to-date, and previous-month statistics.
- Receive clear errors and a usable empty state when no readings exist.

Sweety stores and summarizes measurements. It does not interpret results clinically.

## Functional requirements

### Authentication

| ID    | Class | Requirement                                                                                                                                                                                                                                                                |
| ----- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-01 | REQ   | A patient can register with name, email, and password.                                                                                                                                                                                                                     |
| FR-02 | REQ   | A registered patient can log in with email and password.                                                                                                                                                                                                                   |
| FR-03 | REQ   | Passwords are stored using bcrypt.                                                                                                                                                                                                                                         |
| FR-04 | REQ   | An authenticated patient can access only their own data.                                                                                                                                                                                                                   |
| FR-05 | ASM   | Email is trimmed and lowercased before uniqueness checks and storage.                                                                                                                                                                                                      |
| FR-06 | ASM   | Registration rejects a duplicate normalized email with a clear error.                                                                                                                                                                                                      |
| FR-07 | ASM   | Login rejects invalid credentials with a clear error that does not reveal whether the email exists.                                                                                                                                                                        |
| FR-08 | REQ   | Reading and report operations require a valid authenticated session. Missing, invalid, or expired authentication is rejected.                                                                                                                                              |
| FR-09 | REQ   | A patient can log out. After logout, protected operations require login again.                                                                                                                                                                                             |
| FR-10 | EXC   | Password recovery and email verification are out of initial scope.                                                                                                                                                                                                         |
| FR-42 | REQ   | An authenticated patient can change their password by providing the current password and a new password that follows the registration password rules. A successful change stores a new bcrypt hash, revokes all of that patient’s sessions, and requires signing in again. |

### Glucose readings

| ID    | Class | Requirement                                                                                                                                                                                                                                                                                                                   |
| ----- | ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FR-11 | REQ   | An authenticated patient can access and modify only their own readings.                                                                                                                                                                                                                                                       |
| FR-12 | REQ   | A patient can add, view, edit, and delete their own readings.                                                                                                                                                                                                                                                                 |
| FR-13 | REQ   | Each reading contains a calendar date, a time slot, and a glucose value in mg/dL.                                                                                                                                                                                                                                             |
| FR-14 | REQ   | Glucose value is required, must be a whole number, and must be from 40 to 600 inclusive.                                                                                                                                                                                                                                      |
| FR-15 | REQ   | Allowed time slots are Morning (fasting), After breakfast, After lunch, and After dinner.                                                                                                                                                                                                                                     |
| FR-16 | REQ   | Only one reading is allowed per user, date, and slot.                                                                                                                                                                                                                                                                         |
| FR-17 | REQ   | A user may store at most four readings on one date.                                                                                                                                                                                                                                                                           |
| FR-18 | REQ   | A reading date cannot be in the future.                                                                                                                                                                                                                                                                                       |
| FR-19 | REQ   | Validation failures produce clear, actionable error messages. Required reading messages are: `Value is required.`; `Value must be a whole number between 40 and 600.`; `A reading already exists for After lunch on this date.` with the actual slot label; `Maximum four readings per day.`; `Date cannot be in the future.` |
| FR-40 | REQ   | Historical reading lists are paginated on the server, 20 readings per page by default and 50 at most, newest date first, then canonical slot order.                                                                                                                                                                           |
| FR-41 | REQ   | Patients can filter historical readings by inclusive date range and, optionally, by time slot. Changing filters returns to the first page.                                                                                                                                                                                    |
| FR-20 | ASM   | Date and slot edits are permitted and must satisfy the same slot, uniqueness, and future-date rules.                                                                                                                                                                                                                          |
| FR-21 | ASM   | Deletion is permanent after user confirmation.                                                                                                                                                                                                                                                                                |
| FR-22 | ASM   | If all four slots already exist for that user and date, a fifth create returns a daily-limit error. If a free slot remains, a repeated slot returns a duplicate-slot error.                                                                                                                                                   |
| FR-23 | REQ   | Concurrent duplicate submissions cannot create two readings for the same user, date, and slot. The user receives a friendly conflict error.                                                                                                                                                                                   |
| FR-24 | ASM   | A missing reading, or a reading owned by another user, is reported as not found. The other user’s data is not revealed.                                                                                                                                                                                                       |
| FR-25 | ASM   | An edit that does not change stored values succeeds and leaves the reading unchanged.                                                                                                                                                                                                                                         |

### Reports

| ID    | Class | Requirement                                                                                                |
| ----- | ----- | ---------------------------------------------------------------------------------------------------------- |
| FR-26 | REQ   | Reports provide highest, lowest, average rounded to one decimal place, and count.                          |
| FR-27 | REQ   | A daily report uses the selected calendar date and lists that date’s individual readings with their slots. |
| FR-28 | REQ   | A month-to-date report covers the first day of the selected month through the selected date, inclusive.    |
| FR-29 | REQ   | A monthly report covers the complete previous calendar month relative to the selected date, inclusive.     |
| FR-30 | REQ   | Empty reports display a friendly empty state.                                                              |
| FR-31 | REQ   | Reports exclude other users’ data and are calculated from the authenticated patient’s stored readings.     |
| FR-32 | ASM   | Report reference dates cannot be future dates.                                                             |
| FR-33 | REQ   | An empty report has count `0` and null highest, lowest, and average.                                       |
| FR-34 | REQ   | Reports reflect later edits or deletions of source readings.                                               |
| FR-39 | ASM   | Daily readings are listed in slot order: Morning (fasting), After breakfast, After lunch, After dinner.    |

### User interface

| ID    | Class | Requirement                                                                                                         |
| ----- | ----- | ------------------------------------------------------------------------------------------------------------------- |
| FR-35 | REQ   | The application is usable on common desktop and mobile widths.                                                      |
| FR-36 | REQ   | Unauthenticated visitors can register and log in, and cannot open reading or report screens.                        |
| FR-37 | REQ   | The UI shows validation, authentication, conflict, empty, loading, and request-failure states in readable language. |
| FR-38 | REQ   | The product does not display clinical interpretations, diagnoses, or treatment recommendations.                     |

## Non-functional requirements

| ID     | Class | Requirement                                                                                                                        |
| ------ | ----- | ---------------------------------------------------------------------------------------------------------------------------------- |
| NFR-01 | REQ   | The application uses React, Node.js, Express, and PostgreSQL.                                                                      |
| NFR-02 | REQ   | Passwords are stored only as bcrypt hashes and are never returned to clients.                                                      |
| NFR-03 | REQ   | Authorization is enforced on the server for every reading and report operation.                                                    |
| NFR-04 | REQ   | Validation errors identify the problem clearly enough for the user to correct it.                                                  |
| NFR-05 | REQ   | Primary flows remain usable on desktop and mobile viewport widths.                                                                 |
| NFR-06 | DEC   | Server-side validation is authoritative. Client checks may improve usability.                                                      |
| NFR-07 | DEC   | PostgreSQL enforces ownership, allowed slots, integer glucose range, and uniqueness of user, date, and slot.                       |
| NFR-08 | REQ   | Configuration secrets are supplied outside source control. An example env file, when present, contains no real secrets.            |
| NFR-09 | REQ   | Automated tests use isolated data and do not share the development database.                                                       |
| NFR-10 | REQ   | The design stays simple. Extra services and speculative abstractions are out of scope.                                             |
| NFR-11 | DEC   | Additional libraries are used only when architecture design records a concrete need.                                               |
| NFR-12 | REQ   | Interactive controls are keyboard accessible and show a visible focus indicator.                                                   |
| NFR-13 | REQ   | A failed submission preserves the values the patient already entered. Repeated submits of the same in-flight action are prevented. |

## Repository reproducibility

These items support setup and verification. They are not user-facing product features.

| ID    | Class | Requirement                                                            |
| ----- | ----- | ---------------------------------------------------------------------- |
| RR-01 | REQ   | README setup instructions sufficient to run the application locally.   |
| RR-02 | REQ   | Example environment file without secrets.                              |
| RR-03 | REQ   | Seed script that loads clearly fake demo data.                         |
| RR-04 | REQ   | Meaningful automated tests for business rules, ownership, and reports. |
| RR-05 | REQ   | Documented assumptions and known limitations.                          |

## Optional enhancements

| ID     | Class | Enhancement                                                                                                                                                                                                                                                              |
| ------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| OPT-02 | REQ   | Daily reports show recorded values by time slot. Month-to-date and previous-month reports show the recorded values across the selected period, using every reading in that period. Missing readings are not plotted as zero, and unrecorded values are not interpolated. |
| OPT-03 | OPT   | Reproducible local database setup, such as a containerized PostgreSQL instance.                                                                                                                                                                                          |
| OPT-04 | OPT   | Additional frontend unit or component test coverage.                                                                                                                                                                                                                     |

## User workflows

### Register and sign in

1. Visitor registers with name, email, and password.
2. The system stores a bcrypt hash and a unique normalized email.
3. After successful registration, the patient is directed to login.
4. Patient logs in with email and password and reaches the authenticated overview.
5. Invalid registration or login shows a clear error and creates no authenticated session.

### Record a reading

1. Authenticated patient enters date, slot, and glucose value.
2. A valid unique reading for today or a past date is stored.
3. Future dates, invalid slots, missing or invalid glucose values, duplicate slots, and a fifth reading for the same date are rejected with a clear error.

### View, correct, or remove a reading

1. Patient views their readings, using pagination and optional date or slot filters.
2. Patient edits date, slot, or glucose on an owned reading, or deletes it after confirmation.
3. Uniqueness, slot, range, and future-date rules still apply.
4. Another patient’s reading cannot be viewed, changed, or deleted.

### Review reports

1. Patient selects a date and opens daily, month-to-date, or monthly reports.
2. Daily view lists that date’s readings with slots and shows highest, lowest, average to one decimal, and count.
3. Month-to-date uses day 1 of the selected month through the selected date.
4. Monthly uses the full previous calendar month.
5. A range with no readings shows the friendly empty state and the empty-statistics contract.

### Session end

1. Patient logs out, or a session expires.
2. Protected reading and report actions are rejected until the patient logs in again.

## Domain model

```text
Patient
  identity
  name
  email                 unique after normalization
  password hash         bcrypt; never returned

Reading
  identity
  owning patient
  calendar date
  time slot             one of the four allowed slots
  glucose mg/dL         whole number, 40..600

Uniqueness: one reading per patient, date, and slot
Ownership: every reading belongs to exactly one patient
```

Reports are derived from stored readings. They are not stored aggregates.

Persistence field names, identifier format, and slot storage keys are architecture choices. Product behavior depends on the four slot meanings above.

### Report ranges

Let `D` be the selected calendar date. All ranges are inclusive.

| Report        | Range                                                           | Extra output                           |
| ------------- | --------------------------------------------------------------- | -------------------------------------- |
| Daily         | `D` through `D`                                                 | Individual readings with slots for `D` |
| Month-to-date | First day of `D`’s month through `D`                            | Statistics                             |
| Monthly       | First through last day of the calendar month before `D`’s month | Statistics                             |

Example: `D = 2026-03-01`

- Daily: 2026-03-01
- Month-to-date: 2026-03-01 through 2026-03-01
- Monthly: 2026-02-01 through 2026-02-28

Example: `D = 2024-03-15`

- Monthly: 2024-02-01 through 2024-02-29

Example: `D = 2026-01-10`

- Monthly: 2025-12-01 through 2025-12-31

## Business rules and invariants

| ID     | Class | Rule                                                                                                              |
| ------ | ----- | ----------------------------------------------------------------------------------------------------------------- |
| INV-01 | INV   | A reading belongs to exactly one patient.                                                                         |
| INV-02 | INV   | Time slot is one of the four allowed values.                                                                      |
| INV-03 | INV   | Glucose is a required whole number and `40 <= value <= 600`.                                                      |
| INV-04 | INV   | User, date, and slot together are unique.                                                                         |
| INV-05 | INV   | A patient has at most four readings on any calendar date. This follows from INV-02 and INV-04.                    |
| INV-06 | INV   | Reading date is a real calendar date and is not after today in the documented timezone.                           |
| INV-07 | INV   | Normalized email is unique.                                                                                       |
| INV-08 | INV   | Stored secrets are bcrypt hashes. Plaintext passwords are not stored or returned.                                 |
| INV-09 | INV   | A patient can read or change only their own readings and reports.                                                 |
| INV-10 | INV   | For a non-empty range, `count >= 1`, `lowest <= average <= highest`, and average is rounded to one decimal place. |
| INV-11 | INV   | Empty-range statistics use count `0` and null highest, lowest, and average.                                       |
| INV-12 | INV   | The same slot may exist on different dates for one patient, and on the same date for different patients.          |

## Acceptance criteria

### Authentication

- **AC-01** Valid name, email, and password create an account whose stored secret is a bcrypt hash.
- **AC-02** Duplicate normalized email is rejected.
- **AC-03** Valid credentials log the patient in. Invalid credentials fail with a clear error.
- **AC-04** Missing or expired authentication blocks reading and report operations.
- **AC-05** Patient A cannot view, create, edit, or delete Patient B’s readings, and cannot obtain Patient B’s reports.
- **AC-24** Logout ends the session. Later protected operations require login.

### Readings

- **AC-06** Values 40 and 600 are accepted. Missing values return `Value is required.` 39, 601, decimals, and non-numeric values return `Value must be a whole number between 40 and 600.`
- **AC-07** Only the four named slots are accepted.
- **AC-08** Invalid dates such as `2026-02-29` or `2026-04-31` are rejected. `2024-02-29` is accepted.
- **AC-09** A date after today in the documented timezone is rejected with `Date cannot be in the future.` Today and valid historical dates are accepted.
- **AC-10** A second reading for the same patient, date, and slot is rejected with `A reading already exists for After lunch on this date.`, using the actual slot label.
- **AC-28** A historical list with more than 20 readings returns 20 items on page 1 and the correct totals. Empty lists hide pagination. Invalid page parameters are rejected.
- **AC-11** A fifth reading on a date that already has all four slots is rejected with `Maximum four readings per day.`
- **AC-12** Two concurrent creates for the same patient, date, and slot yield one stored reading and one friendly conflict.
- **AC-13** An owned reading can be edited, including date and slot, when the result still satisfies the invariants.
- **AC-14** Deleting an owned reading after confirmation removes it permanently.
- **AC-25** The same slot is allowed on a different date for the same patient, and on the same date for a different patient.

### Reports

- **AC-15** Daily report for a date with readings lists those readings with slots in the documented order and returns highest, lowest, one-decimal average, and count.
- **AC-16** Month-to-date includes readings from day 1 of the selected month through the selected date, and excludes later days in that month.
- **AC-17** Monthly report includes every day of the previous calendar month, including January selected date to previous December, and February in leap and non-leap years.
- **AC-18** A range with no readings shows the friendly empty state and the empty-statistics contract in INV-11.
- **AC-19** A range with one reading returns that value as highest, lowest, and average, with count 1.
- **AC-20** After an edit or delete, a later report reflects the new source data.
- **AC-26** Inclusive boundaries include readings on the first and last dates of the range.

### UI and reproducibility

- **AC-21** Primary flows are usable on a desktop width and a mobile width.
- **AC-22** Empty, validation, authentication, loading, and request-failure states are visible and understandable. A failed submit keeps entered values.
- **AC-23** The repository contains README setup steps, an example env file without secrets, a fake-data seed script, meaningful tests, and notes on assumptions and limitations.
- **AC-27** Keyboard users can complete primary flows, and focused controls are visibly indicated.

## Assumptions

| ID     | Assumption                                                                                                                                                                       |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ASM-03 | Date and slot edits are permitted.                                                                                                                                               |
| ASM-04 | Reading deletion is permanent after confirmation.                                                                                                                                |
| ASM-05 | Email is trimmed and lowercased before storage and comparison.                                                                                                                   |
| ASM-06 | Password recovery and email verification are out of initial scope.                                                                                                               |
| ASM-07 | Report reference dates cannot be future dates.                                                                                                                                   |
| ASM-08 | If four slots already exist, show the daily-limit error; otherwise show the duplicate-slot error.                                                                                |
| ASM-09 | “Today” and future-date checks use calendar dates in Asia/Kolkata.                                                                                                               |
| ASM-10 | Slots are labels. They do not encode clock times or allowed time-of-day windows.                                                                                                 |
| ASM-11 | Minimum password length is 8 characters. No extra complexity rules are required. Passwords longer than 72 UTF-8 bytes are rejected because bcrypt ignores input beyond 72 bytes. |
| ASM-12 | Name is required, trimmed, and 1–100 characters.                                                                                                                                 |
| ASM-15 | Average rounding uses half-up to one decimal place.                                                                                                                              |
| ASM-16 | Cross-user access to a specific reading returns the same not-found outcome as a missing reading.                                                                                 |
| ASM-17 | Calendar dates are exchanged as `YYYY-MM-DD`, independent of how a browser displays local time.                                                                                  |
| ASM-18 | Profile and email changes are out of scope. An authenticated password change is supported. Password recovery remains excluded.                                                   |
| ASM-19 | Daily slot order is Morning (fasting), After breakfast, After lunch, After dinner.                                                                                               |
| ASM-20 | Historical reading pagination defaults to 20 items per page and accepts at most 50.                                                                                              |
| ASM-21 | Successful registration does not start a session. The patient is directed to Sign in.                                                                                            |
| ASM-22 | Authenticated sessions expire after seven days.                                                                                                                                  |

## Exclusions

| ID     | Exclusion                                                                    |
| ------ | ---------------------------------------------------------------------------- |
| EXC-01 | Clinical interpretation, diagnosis, targets, or treatment advice             |
| EXC-02 | Doctor, caregiver, or admin roles                                            |
| EXC-03 | Password recovery, email verification, social login                          |
| EXC-04 | Notifications, sharing, export, device integrations                          |
| EXC-05 | Background jobs and unrelated infrastructure                                 |
| EXC-06 | Multi-unit glucose conversion; values remain mg/dL                           |
| EXC-07 | Profile and email management beyond registration, login, and password change |

Local database containers and extra frontend tests remain optional.

## Failure handling

| Failure                           | Expected behavior                                   |
| --------------------------------- | --------------------------------------------------- |
| Validation failure                | Clear field or form error; entered values remain    |
| Invalid login                     | Clear error; no session created                     |
| Missing or expired authentication | Protected action rejected; patient can log in again |
| Missing reading                   | Not-found outcome                                   |
| Duplicate or conflicting write    | Friendly conflict; existing data unchanged          |
| Slow or interrupted request       | Loading or failure state; no false success          |
| Empty report                      | Friendly empty state and empty-statistics contract  |

## Accepted product baseline

The following product assumptions are accepted:

1. Application timezone is Asia/Kolkata.
2. Passwords must be at least 8 characters and at most 72 UTF-8 bytes. Names are required, trimmed, and 1–100 characters.
3. Report averages use half-up rounding to one decimal place.
4. Historical reading pagination defaults to 20 items and accepts at most 50.
5. Successful registration directs the patient to Sign in.
6. Authentication uses PostgreSQL-backed server sessions that expire after seven days.
7. Report charts show actual recorded values for the daily, month-to-date, and previous-month reports.
8. Illustration assets are created during frontend implementation.
