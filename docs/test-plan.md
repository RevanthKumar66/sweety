# Sweety test plan

This plan covers product behavior and risk. Highest risk is incorrect ownership, persisted invalid readings, wrong report ranges, and false authentication. Authentication API tests now cover registration, login, sessions, CSRF, logout, concurrent throttling, and safe seed refusal. Reading API tests cover authenticated CRUD, ownership isolation, validation, duplicate-slot and daily-limit conflicts, concurrent writes, last-write-wins updates, update-versus-delete races, pagination, one-sided date filters, snapshot-consistent list totals, and Asia/Kolkata date handling. Foundation checks cover process health, readiness without a database checker, unknown API routes, invalid JSON, and the client shell. Database integration tests cover migrations, constraints, concurrency, type handling, and isolated test-database safety. Report API tests cover daily, month-to-date, and previous-month statistics, inclusive calendar boundaries, half-up averages, empty reports, ownership isolation, freshness after reading changes, and database unavailability.

No testing framework is mandated. Use a risk-based mix of unit, API integration, frontend, and browser checks. Do not add tests that only increase counts.

## Test layers

| Layer           | Purpose                                                                               |
| --------------- | ------------------------------------------------------------------------------------- |
| Unit            | Date rules, slot rules, email normalization, report ranges, aggregation, rounding     |
| API integration | Registration, login, logout, ownership, persistence constraints, concurrency, reports |
| Frontend        | Field errors, loading, preserved form values, empty states, protected screens         |
| Browser         | Main journeys, responsive layout, keyboard access, visible focus                      |
| Manual          | Confirmation delete, interrupted requests, copy review for clinical language          |

Session tests use PostgreSQL server sessions, an httpOnly cookie, and the CSRF header on writes. Browser cookie behavior is not fully verified by `Set-Cookie` header checks alone.

## Test data and isolation

| ID    | Rule                                                                                                                                                                        |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TD-01 | Tests use `TEST_DATABASE_URL` and the dedicated test instance, never the development or personal database. Missing, unsafe, or matching development targets fail the suite. |
| TD-02 | Each test or suite starts from a known state and cleans up afterward.                                                                                                       |
| TD-03 | Fixtures include two patients so cross-user access can be proven.                                                                                                           |
| TD-04 | Date fixtures control “today” in Asia/Kolkata so future-date tests stay stable.                                                                                             |
| TD-05 | Seed data is obviously fake and contains no real patient data.                                                                                                              |

## Authentication

| Test ID    | Layer       | Case                                                                               | Expected                                                                                          | Traces                |
| ---------- | ----------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------- |
| T-AUTH-01  | Integration | Register with valid name, email, password                                          | Account created; stored password is a bcrypt hash; hash not returned; no session cookie           | FR-01, FR-03, AC-01   |
| T-AUTH-02  | Integration | Register missing name, email, or password                                          | Clear validation error; no user created                                                           | FR-01, FR-19, NFR-04  |
| T-AUTH-03  | Integration | Register invalid email format                                                      | Clear validation error                                                                            | FR-01, FR-19          |
| T-AUTH-04  | Integration | Register duplicate email with different case or spaces                             | Rejected as duplicate                                                                             | FR-05, FR-06, AC-02   |
| T-AUTH-04b | Integration | Password shorter than 8 characters, blank name, or name longer than 100 characters | Clear validation error; no user created                                                           | ASM-11, ASM-12, FR-19 |
| T-AUTH-05  | Integration | Log in with valid email and password                                               | Authenticated session established                                                                 | FR-02, AC-03          |
| T-AUTH-06  | Integration | Log in with unknown email or wrong password                                        | Clear failure; same class of error for both                                                       | FR-07, AC-03          |
| T-AUTH-07  | Integration | Protected reading or report call with no authentication                            | Rejected                                                                                          | FR-08, AC-04          |
| T-AUTH-08  | Integration | Protected call with invalid or expired authentication                              | Rejected                                                                                          | FR-08, AC-04          |
| T-AUTH-09  | Integration | Log out, then reuse the previous session                                           | Protected call fails                                                                              | FR-09, AC-24          |
| T-AUTH-10  | Integration | `GET /api/auth/me` with a valid session cookie                                     | Returns public user and CSRF token; no password hash                                              | FR-02, FR-08          |
| T-AUTH-11  | Integration | Register, login, or authenticated mutation with missing or wrong CSRF token        | `403 CSRF_FAILED`; no account, session, or reading change                                         | FR-08, DEC-11         |
| T-AUTH-15  | Integration | Session older than 7 days                                                          | Rejected and removed; later cleanup leaves no expired row                                         | FR-08, AC-04          |
| T-AUTH-12  | Integration | Password longer than 72 UTF-8 bytes                                                | Clear validation error; no user created                                                           | ASM-11                |
| T-AUTH-13  | Integration | Repeated or concurrent failed logins beyond the configured limit                   | `429 RATE_LIMITED`; concurrent failures cannot exceed the attempt cap                             | FR-07                 |
| T-AUTH-14  | Integration | Login response                                                                     | Session cookie is httpOnly; response body has no session secret                                   | FR-02, NFR-02         |
| T-AUTH-16  | Integration | Change password with the correct current password                                  | `204`; new hash stored; all sessions for that user revoked; cookie cleared; other users unchanged | FR-42                 |
| T-AUTH-17  | Integration | Change password with an incorrect current password                                 | `400 INVALID_CURRENT_PASSWORD`; password and session unchanged                                    | FR-42                 |
| T-AUTH-18  | Integration | Change password with missing or invalid new password                               | `400` with field errors; password unchanged                                                       | FR-42, ASM-11         |
| T-AUTH-19  | Integration | Change password without a session, CSRF token, or trusted Origin                   | `401` or `403`; password unchanged                                                                | FR-42, DEC-11         |
| T-AUTH-20  | Integration | Repeated incorrect current-password attempts, and concurrent password changes      | `429` after the limit; only one concurrent change using the old password succeeds                 | FR-42                 |
| T-AUTH-21  | Integration | Old-password login concurrent with a password change                               | No session created by the old password remains valid after the change                             | FR-42                 |

## Authorization

| Test ID    | Layer       | Case                                                      | Expected                                             | Traces                     |
| ---------- | ----------- | --------------------------------------------------------- | ---------------------------------------------------- | -------------------------- |
| T-AUTHZ-01 | Integration | Patient A views readings                                  | Only A’s readings returned                           | FR-04, FR-11, FR-12, AC-05 |
| T-AUTHZ-02 | Integration | Patient A views, edits, or deletes Patient B’s reading id | Not found; B’s row unchanged                         | FR-11, FR-24, AC-05        |
| T-AUTHZ-03 | Integration | Patient A requests reports                                | Statistics include only A’s readings                 | FR-31, AC-05               |
| T-AUTHZ-04 | Integration | Client sends another user’s id in body or query           | Ignored; ownership stays with the authenticated user | NFR-03, DEC-01             |

## Reading validation

| Test ID    | Layer              | Case                                                                                      | Expected                                           | Traces                     |
| ---------- | ------------------ | ----------------------------------------------------------------------------------------- | -------------------------------------------------- | -------------------------- |
| T-READ-01  | Unit + Integration | Glucose exactly 40 and exactly 600                                                        | Accepted                                           | FR-14, AC-06               |
| T-READ-02  | Unit + Integration | Missing value                                                                             | `Value is required.`                               | FR-13, FR-14, FR-19, AC-06 |
| T-READ-02b | Unit + Integration | Decimal, invalid numeric input, below 40, above 600                                       | `Value must be a whole number between 40 and 600.` | FR-13, FR-14, FR-19, AC-06 |
| T-READ-03  | Unit + Integration | Each of the four slots                                                                    | Accepted                                           | FR-15, AC-07               |
| T-READ-04  | Unit + Integration | Invalid slot or missing slot                                                              | Rejected                                           | FR-15, AC-07               |
| T-READ-05  | Unit + Integration | Invalid dates `2026-02-29`, `2026-04-31`, `2026-13-01`, malformed string                  | Rejected                                           | FR-13, AC-08               |
| T-READ-06  | Unit + Integration | Leap day `2024-02-29`                                                                     | Accepted                                           | AC-08                      |
| T-READ-07  | Unit + Integration | Future reading date in Asia/Kolkata, including the calendar day after today near midnight | `Date cannot be in the future.`                    | FR-18, AC-09, ASM-09       |
| T-READ-08  | Integration        | Valid current date and valid historical date                                              | Accepted                                           | FR-18, AC-09               |

## Data integrity

| Test ID    | Layer       | Case                                                                               | Expected                                                                                                       | Traces              |
| ---------- | ----------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------- |
| T-READ-09  | Integration | Duplicate slot on the same date for one patient                                    | `A reading already exists for After lunch on this date.` using the actual slot                                 | FR-16, AC-10        |
| T-READ-09b | Integration | Same slot on different dates for one patient                                       | Both readings stored                                                                                           | INV-12, AC-25       |
| T-READ-09c | Integration | Same slot and date for two different patients                                      | Both readings stored                                                                                           | INV-12, AC-25       |
| T-READ-10  | Integration | Fifth reading after all four slots exist                                           | `Maximum four readings per day.`                                                                               | FR-17, FR-22, AC-11 |
| T-READ-11  | Integration | Concurrent duplicate inserts                                                       | One row stored; one friendly conflict                                                                          | FR-23, AC-12        |
| T-READ-11b | Integration | Concurrent updates of the same owned reading                                       | Both requests succeed; one complete valid row remains                                                          | FR-20, FR-23        |
| T-READ-11c | Integration | Update then delete, delete then update, and concurrent update versus delete        | Ordered outcomes follow the contract; deleted rows do not reappear                                             | FR-20, FR-21, FR-24 |
| T-READ-12  | Integration | Edit owned reading glucose, date, or slot to a valid free target                   | Stored values change                                                                                           | FR-12, FR-20, AC-13 |
| T-READ-13  | Integration | Edit without changing date or slot, including unchanged glucose                    | Success; row unchanged                                                                                         | FR-25               |
| T-READ-14  | Integration | Edit into an occupied slot                                                         | Conflict; original rows preserved                                                                              | FR-16, FR-20        |
| T-READ-15  | Integration | Delete or edit a nonexistent reading                                               | Not found                                                                                                      | FR-24               |
| T-READ-16  | Integration | Delete owned reading                                                               | Row permanently gone                                                                                           | FR-21, AC-14        |
| T-READ-17  | Integration | Database rejects out-of-range glucose or duplicate slot if API checks are bypassed | Constraint failure                                                                                             | NFR-07, DEC-02      |
| T-DB-01    | Integration | Fresh test database applies migrations and re-run does not duplicate schema        | Tracking row recorded once; a failed migration leaves no partial schema or success record                      | RR-04               |
| T-DB-02    | Integration | User, reading, and session constraints, including concurrent duplicate inserts     | Invalid rows rejected; one concurrent winner                                                                   | NFR-07, FR-23       |
| T-DB-03    | Integration | Date, bigint, readiness, pool shutdown, and unsafe test configuration              | Safe representations; health stays process-only; uninitialized or incomplete reachable databases are not ready | DEC-05, DEC-19      |

## Reports

| Test ID  | Layer              | Case                                                              | Expected                                                                             | Traces                     |
| -------- | ------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------- |
| T-RPT-01 | Unit + Integration | Daily report with several slots                                   | Correct highest, lowest, average, count, and slot list in documented order           | FR-26, FR-27, FR-39, AC-15 |
| T-RPT-02 | Unit               | Average rounding, including a halfway value such as `x.x5`        | Half-up to one decimal; UI shows one decimal place                                   | FR-26, ASM-15              |
| T-RPT-03 | Integration        | Daily, month-to-date, or monthly range with no readings           | Empty state; count `0`; highest, lowest, average null                                | FR-30, FR-33, AC-18        |
| T-RPT-04 | Integration        | Single-reading report                                             | Highest = lowest = average = that value; count 1                                     | AC-19                      |
| T-RPT-05 | Unit + Integration | Month-to-date on the 15th                                         | Includes day 1 through 15; excludes day 16 through month end                         | FR-28, AC-16, AC-26        |
| T-RPT-06 | Unit + Integration | Month-to-date on the 1st                                          | Equals that single day                                                               | FR-28, AC-16               |
| T-RPT-07 | Unit + Integration | Monthly report                                                    | Complete previous calendar month only                                                | FR-29, AC-17               |
| T-RPT-08 | Unit + Integration | Selected date in January                                          | Monthly range is previous December of the previous year                              | FR-29, AC-17               |
| T-RPT-09 | Unit + Integration | February in a leap year and a non-leap year                       | `2024-03-15` includes `2024-02-29`; `2026-03-01` ends previous month on `2026-02-28` | FR-29, AC-08, AC-17        |
| T-RPT-10 | Integration        | Future report reference date                                      | `Date cannot be in the future.`                                                      | FR-32                      |
| T-RPT-15 | Integration        | Database unavailable during a report or reading request           | `503`; no false success                                                              | FR-37                      |
| T-RPT-11 | Integration        | Modify a historical reading, then re-run report                   | New statistics                                                                       | FR-34, AC-20               |
| T-RPT-12 | Integration        | Delete a historical reading, then re-run report                   | New statistics or empty state                                                        | FR-34, AC-20               |
| T-RPT-13 | Integration        | Another patient’s readings exist in the same range                | Excluded from this patient’s report                                                  | FR-31, AC-05               |
| T-RPT-14 | Unit + Integration | Reading on the first and last inclusive boundary dates            | Included in the report                                                               | AC-26                      |
| T-RPT-16 | Integration        | More than 20 qualifying readings in a report range                | Statistics include the complete range, not one history page                          | FR-26, FR-28               |
| T-RPT-17 | Integration        | Daily report during a concurrent reading edit                     | Returned items and statistics describe the same readings                             | FR-26, FR-27               |
| T-RPT-18 | Integration        | Missing, repeated, malformed, or future report `date`             | `400` with the documented date message                                               | FR-32                      |
| T-RPT-19 | Integration        | Unsupported dates and monthly range at the minimum supported year | Controlled `400` or a valid previous-month range without an unhandled error          | FR-32                      |
| T-RPT-20 | Integration        | Daily integer rounding compared with PostgreSQL range rounding    | Same one-decimal average text; empty average remains `null`                          | FR-26, ASM-15              |

## User experience

| Test ID   | Layer              | Case                                                                                                           | Expected                                                                                                                                                                                                                 | Traces                     |
| --------- | ------------------ | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------- |
| T-UI-01   | Frontend / Browser | Register, log in, add reading, view readings, open daily report                                                | Happy path completes                                                                                                                                                                                                     | FR-01, FR-02, FR-12, FR-27 |
| T-UI-02   | Frontend           | Submit invalid glucose or slot                                                                                 | Clear field validation                                                                                                                                                                                                   | FR-19, FR-37, AC-22        |
| T-UI-03   | Frontend           | Open reports with no readings                                                                                  | Friendly empty state                                                                                                                                                                                                     | FR-30, AC-18               |
| T-UI-04   | Frontend           | Visit readings or reports while logged out                                                                     | Blocked; no data shown                                                                                                                                                                                                   | FR-36, AC-04               |
| T-UI-05   | Frontend           | Delete flow                                                                                                    | Confirmation required before removal                                                                                                                                                                                     | FR-21                      |
| T-UI-06   | Browser / Manual   | Desktop and mobile widths, including 320, 345, 360, 390, 430, 561, and 768px, short heights, and landscape     | Primary flows usable; profile popover stays anchored; mobile action menu, collapsed filters, and bottom-navigation clearance work; desktop table actions remain inline                                                   | FR-35, NFR-05, AC-21       |
| T-UI-07   | Frontend / Manual  | Slow, interrupted, or failed request                                                                           | Loading feedback, then a visible failure; no false success                                                                                                                                                               | FR-37, NFR-13, AC-22       |
| T-UI-21   | Frontend / Browser | Mobile reading action menu: open, Escape, Tab, outside interaction, Edit, Delete, and layout change while open | Menu closes without a runtime exception; Escape returns focus to the trigger; Tab and Shift+Tab close the menu and continue normal keyboard focus progression from the trigger; a layout change does not reopen the menu | FR-35, NFR-12              |
| T-UI-22   | Frontend           | Rendering failure inside the application                                                                       | Error boundary shows a reload action and logs the error                                                                                                                                                                  | NFR-13                     |
| T-UI-23   | Frontend / Browser | Period chart at narrow widths, including 320 and 345px                                                         | Date labels do not overlap; labels remain readable; markers remain visible                                                                                                                                               | FR-30                      |
| T-UI-24   | Frontend           | Add reading on a date with all four slots recorded                                                             | Completion state lists recorded slots with Edit actions; glucose input and Save are hidden; another date restores the form and preserves entered glucose                                                                 | FR-16, FR-17               |
| T-UI-25   | Frontend / Browser | Authentication fields, password visibility, email transfer between Sign in and Create account                  | Visibility icon is inside the field; email is preserved through history state, including browser back navigation; authentication URLs contain no email address or password                                               | FR-01, FR-02               |
| T-UI-08   | Manual             | UI copy                                                                                                        | No diagnosis or treatment advice                                                                                                                                                                                         | FR-38, EXC-01              |
| T-UI-09   | Frontend           | Failed submission                                                                                              | Entered values remain                                                                                                                                                                                                    | NFR-13, AC-22              |
| T-UI-10   | Frontend           | Repeated submit while a request is in flight                                                                   | Second submit is ignored or disabled                                                                                                                                                                                     | NFR-13                     |
| T-UI-11   | Browser            | Keyboard access and visible focus                                                                              | Primary flows operable; focused controls visible                                                                                                                                                                         | NFR-12, AC-27              |
| T-UI-12   | Frontend           | Error recovery after a failed request                                                                          | Patient can correct input or retry                                                                                                                                                                                       | FR-37, AC-22               |
| T-E2E-01  | Browser            | Patient A cannot open Patient B’s reading by id                                                                | Blocked or not found                                                                                                                                                                                                     | AC-05                      |
| T-PAGE-01 | Integration        | Empty readings list                                                                                            | `items: []`, `totalItems: 0`, `totalPages: 0`                                                                                                                                                                            | FR-40, AC-28               |
| T-PAGE-02 | Integration        | 21 readings                                                                                                    | Page 1 has 20 items; page 2 has 1 item                                                                                                                                                                                   | FR-40, AC-28               |
| T-PAGE-03 | Integration        | Exactly 20 readings                                                                                            | One page; UI hides pagination                                                                                                                                                                                            | FR-40                      |
| T-PAGE-04 | Integration        | Malformed, repeated, or oversized page parameters                                                              | `400`                                                                                                                                                                                                                    | FR-40, AC-28               |
| T-PAGE-05 | Integration        | `page` beyond last page                                                                                        | Empty items with accurate totals                                                                                                                                                                                         | FR-40                      |
| T-PAGE-06 | Integration        | Filter `from` after `to`                                                                                       | `400`; previous results unchanged                                                                                                                                                                                        | FR-41                      |
| T-PAGE-07 | Frontend           | Change filters                                                                                                 | Page resets to 1                                                                                                                                                                                                         | FR-41                      |
| T-PAGE-08 | Frontend           | Delete last item on page 2                                                                                     | UI moves to previous remaining page                                                                                                                                                                                      | FR-40                      |
| T-PAGE-09 | Integration        | Same date readings                                                                                             | Newest date first, then slot order, then id                                                                                                                                                                              | FR-40, ASM-19              |
| T-PAGE-10 | Integration        | Optional `timeSlot` filter                                                                                     | Only matching owned readings returned                                                                                                                                                                                    | FR-41                      |
| T-PAGE-11 | Integration        | One-sided `from` or `to` filters                                                                               | Inclusive owner-scoped items and totals                                                                                                                                                                                  | FR-41                      |
| T-PAGE-12 | Integration        | List items and totals during a concurrent insert                                                               | One `REPEATABLE READ` snapshot keeps counts and items aligned                                                                                                                                                            | FR-40                      |
| T-UI-13   | Frontend           | First-use, filtered-empty, and empty-report states                                                             | Distinct titles and actions; no zeroed report metrics                                                                                                                                                                    | FR-30, FR-37               |
| T-UI-14   | Frontend           | Initial and regional loading                                                                                   | Skeletons stay in the affected region                                                                                                                                                                                    | FR-37                      |
| T-UI-15   | Frontend           | Load failure then retry                                                                                        | Error text, then successful reload                                                                                                                                                                                       | FR-37                      |
| T-UI-16   | Frontend           | Edit form keeps current slot selectable                                                                        | Original slot remains available                                                                                                                                                                                          | FR-20, AC-13               |
| T-UI-17   | Frontend           | Rapid date or report changes                                                                                   | Stale responses do not replace newer results                                                                                                                                                                             | FR-27, FR-37               |
| T-UI-18   | Frontend           | Unsaved form changes                                                                                           | Discard confirmation only when values changed                                                                                                                                                                            | NFR-13                     |
| T-UI-19   | Browser            | Pagination labels, dialog focus restore, reduced motion                                                        | Accessible names and restored focus                                                                                                                                                                                      | NFR-12, AC-27              |
| T-UI-20   | Browser / Manual   | 320–1920px, keyboard, short height, enlarged text                                                              | No clipped controls or page overflow                                                                                                                                                                                     | FR-35, AC-21               |

## Requirement traceability

| Requirement                                          | Tests                                                                                |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------ |
| FR-01, FR-03                                         | T-AUTH-01, T-AUTH-02                                                                 |
| FR-02, FR-07                                         | T-AUTH-05, T-AUTH-06                                                                 |
| FR-04, FR-11, FR-12, NFR-03                          | T-AUTHZ-01 through T-AUTHZ-04, T-RPT-13, T-E2E-01                                    |
| FR-05, FR-06                                         | T-AUTH-04                                                                            |
| FR-08, FR-09                                         | T-AUTH-07 through T-AUTH-11, T-AUTH-14, T-AUTH-15, T-UI-04                           |
| FR-10, ASM-11, ASM-12                                | T-AUTH-04b, T-AUTH-12; recovery and verification remain out of scope                 |
| FR-07                                                | T-AUTH-06, T-AUTH-13                                                                 |
| FR-13, FR-14, FR-15                                  | T-READ-01 through T-READ-04, T-READ-02b                                              |
| FR-16, FR-17, FR-22, FR-23, INV-12                   | T-READ-09, T-READ-09b, T-READ-09c, T-READ-10, T-READ-11, T-READ-14                   |
| FR-18, FR-32                                         | T-READ-07, T-READ-08, T-RPT-10                                                       |
| FR-19, NFR-04                                        | T-AUTH-02, T-READ-02, T-UI-02                                                        |
| FR-20, FR-21, FR-24, FR-25                           | T-READ-12 through T-READ-16, T-UI-05                                                 |
| FR-26, FR-27, FR-28, FR-29, FR-39                    | T-RPT-01, T-RPT-02, T-RPT-05 through T-RPT-09, T-RPT-14                              |
| FR-30, FR-33                                         | T-RPT-03, T-UI-03                                                                    |
| FR-31, FR-34                                         | T-RPT-11, T-RPT-12, T-RPT-13                                                         |
| FR-35, NFR-05                                        | T-UI-06                                                                              |
| FR-36, FR-37, FR-38                                  | T-UI-04, T-UI-07, T-UI-08, T-UI-12                                                   |
| NFR-01, NFR-02                                       | T-AUTH-01; setup verification                                                        |
| NFR-06                                               | Server rejects the same invalid payloads the UI would send                           |
| NFR-07                                               | T-READ-17, T-DB-01, T-DB-02                                                          |
| Database foundation                                  | T-DB-01, T-DB-02, T-DB-03                                                            |
| NFR-08                                               | Example env file review; no secrets in source                                        |
| NFR-09                                               | TD-01, TD-02                                                                         |
| NFR-12                                               | T-UI-11                                                                              |
| NFR-13                                               | T-UI-07, T-UI-09, T-UI-10                                                            |
| AC-08, leap year, year boundary                      | T-READ-05, T-READ-06, T-RPT-08, T-RPT-09                                             |
| RR-01 through RR-05                                  | Repository review after implementation                                               |
| FR-40, FR-41, AC-28                                  | T-PAGE-01 through T-PAGE-10                                                          |
| UI states, forms, reports, accessibility, responsive | T-UI-13 through T-UI-25                                                              |
| OPT-02                                               | Range report tests check complete `items`; frontend report tests check chart content |
| OPT-03 through OPT-04                                | Not required for initial completion                                                  |

## Edge-case checklist

| Edge case                                        | Covering tests                                    |
| ------------------------------------------------ | ------------------------------------------------- |
| Invalid registration or login                    | T-AUTH-02, T-AUTH-03, T-AUTH-06                   |
| Normalized duplicate email                       | T-AUTH-04                                         |
| Missing or expired authentication                | T-AUTH-07, T-AUTH-08, T-AUTH-15                   |
| CSRF failure                                     | T-AUTH-11                                         |
| Session restore                                  | T-AUTH-10                                         |
| Logout                                           | T-AUTH-09                                         |
| bcrypt 72-byte limit                             | T-AUTH-12                                         |
| Login rate limit                                 | T-AUTH-13                                         |
| Cross-user view, edit, delete, report            | T-AUTHZ-01 through T-AUTHZ-04, T-RPT-13, T-E2E-01 |
| Missing glucose                                  | T-READ-02                                         |
| Decimal, invalid, out-of-range glucose           | T-READ-02b                                        |
| Exact 40 and 600                                 | T-READ-01                                         |
| Invalid calendar date                            | T-READ-05                                         |
| Future date                                      | T-READ-07, T-RPT-10                               |
| Valid current and historical dates               | T-READ-08                                         |
| Invalid slot                                     | T-READ-04                                         |
| Duplicate slot                                   | T-READ-09                                         |
| Same slot on different dates or users            | T-READ-09b, T-READ-09c                            |
| Fifth reading                                    | T-READ-10                                         |
| Concurrent duplicate insert                      | T-READ-11                                         |
| Unchanged edit                                   | T-READ-13                                         |
| Conflicting edit                                 | T-READ-14                                         |
| Nonexistent reading                              | T-READ-15                                         |
| Empty reports                                    | T-RPT-03, T-UI-03                                 |
| Single reading                                   | T-RPT-04                                          |
| Daily slot ordering                              | T-RPT-01                                          |
| Inclusive range boundaries                       | T-RPT-05, T-RPT-14                                |
| Year boundary                                    | T-RPT-08                                          |
| Leap year and February                           | T-READ-06, T-RPT-09                               |
| Updated or deleted historical data               | T-RPT-11, T-RPT-12                                |
| Network or interrupted request                   | T-UI-07                                           |
| Database unavailable                             | T-RPT-15                                          |
| Failed submit preserves values                   | T-UI-09                                           |
| Repeated submission                              | T-UI-10                                           |
| Keyboard and focus                               | T-UI-11                                           |
| Test database isolation                          | TD-01, TD-02                                      |
| Pagination and filters                           | T-PAGE-01 through T-PAGE-10                       |
| Distinct empty, loading, and failure states      | T-UI-13, T-UI-14, T-UI-15                         |
| Edit keeps current slot; stale responses ignored | T-UI-16, T-UI-17                                  |

## Completion criteria for later execution

Testing is complete only when:

1. Required unit and integration tests pass on an isolated database.
2. Cross-user and unauthenticated cases fail closed.
3. Report tests cover inclusive bounds, month-to-date, previous month, January rollover, and February in leap and non-leap years.
4. Empty and single-reading reports match the documented contract.
5. Browser end-to-end tests cover registration, sign-in, reading entry, editing, deletion, reports, filters, pagination, protected routes, sign-out, password change, user isolation, completed days, and mobile navigation and action menus. Run them with `npm run test:e2e` against the isolated test database.
6. Failures are fixed or recorded. Results are never invented.
