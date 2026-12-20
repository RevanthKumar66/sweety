# Sweety API contract

Base path: `/api`. JSON request and response bodies. Dates are `YYYY-MM-DD`. Slot values are `morning_fasting`, `after_breakfast`, `after_lunch`, `after_dinner`.

Authenticated requests send the session cookie. `POST`, `PUT`, and `DELETE` send `X-CSRF-Token`. Register and login use the anonymous CSRF token from `GET /api/auth/csrf`. Authenticated mutations use the session CSRF token.

This product contract is accepted design. Authentication, reading management, reporting, process health, and database readiness are implemented. The React client uses these endpoints for authentication, reading management, and reports.

### `GET /api/health`

Authentication: none. CSRF: not required.

Success `200`:

```json
{
  "status": "ok"
}
```

This endpoint reports only that the API process is running.

### `GET /api/ready`

Authentication: none. CSRF: not required.

Success `200`:

```json
{
  "status": "ready"
}
```

Readiness succeeds only when the configured database is reachable, the required migration is recorded, and the required tables `users`, `glucose_readings`, and `sessions` exist. A reachable but uninitialized or incompletely migrated database is not ready. If configuration is missing or the database is unavailable, the endpoint returns `503` with `SERVICE_UNAVAILABLE` and the message `The service is not ready.` The response does not include database URLs, credentials, SQL errors, or internal exception details.

## Common conventions

Success bodies return the resource directly, except deletes, which return `204` and no body.

Error body:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Value must be a whole number between 40 and 600.",
    "fields": {
      "glucoseMgDl": "Value must be a whole number between 40 and 600."
    }
  }
}
```

`fields` is present for field validation failures.

| Code                  | HTTP | Meaning                                       |
| --------------------- | ---- | --------------------------------------------- |
| `VALIDATION_ERROR`    | 400  | Malformed or invalid input                    |
| `UNAUTHENTICATED`     | 401  | Missing, invalid, or expired session          |
| `INVALID_CREDENTIALS` | 401  | Login failed                                  |
| `CSRF_FAILED`         | 403  | Missing or invalid CSRF token                 |
| `NOT_FOUND`           | 404  | Reading missing or not owned by the caller    |
| `EMAIL_TAKEN`         | 409  | Normalized email already registered           |
| `DUPLICATE_SLOT`      | 409  | Reading already exists for that date and slot |
| `DAILY_LIMIT`         | 409  | Four readings already exist for that date     |
| `RATE_LIMITED`        | 429  | Too many failed login attempts                |
| `SERVICE_UNAVAILABLE` | 503  | Database temporarily unavailable              |
| `INTERNAL_ERROR`      | 500  | Unexpected server failure                     |

User-facing reading messages:

- `Value is required.`
- `Value must be a whole number between 40 and 600.`
- `A reading already exists for After lunch on this date.` with the actual slot label inserted.
- `Maximum four readings per day.`
- `Date cannot be in the future.`
- Invalid or missing dates use `Enter a valid date.`
- Invalid or missing slots use `Select a time slot.` or `Select a valid time slot.`

Conflict precedence on create: if the patient already has four readings that date, return `DAILY_LIMIT`. Otherwise a repeated slot returns `DUPLICATE_SLOT`. On update, a unique conflict is `DAILY_LIMIT` only when the destination date is different and already has four readings; otherwise it is `DUPLICATE_SLOT`.

Public user object:

```json
{
  "id": "12",
  "name": "Asha",
  "email": "asha@example.com"
}
```

Ids are decimal strings so clients do not lose integer precision. Dates remain `YYYY-MM-DD` strings. Password hashes are never returned.

Reading object:

```json
{
  "id": "34",
  "readingDate": "2026-03-01",
  "timeSlot": "morning_fasting",
  "glucoseMgDl": 112
}
```

## Authentication

### `GET /api/auth/csrf`

Authentication: none. CSRF: not required.

Success `200`:

```json
{
  "csrfToken": "anonymous-csrf-token"
}
```

Used by the register and login screens before submit. The response is not cached publicly.

If the request has no valid session, the API sets an httpOnly pre-authentication cookie and returns a short-lived anonymous CSRF token bound to that cookie. If the request already has a valid session, the API returns the session CSRF token.

Anonymous and session tokens are not interchangeable.

### `POST /api/auth/register`

Authentication: none. CSRF: required, using the anonymous token.

Body:

```json
{
  "name": "Asha",
  "email": "Asha@Example.com",
  "password": "correct horse"
}
```

Rules: name trimmed, 1–100 characters; email trimmed, lowercased, valid format; password length at least 8 and at most 72 UTF-8 bytes.

Success `201`:

```json
{
  "user": { "id": "12", "name": "Asha", "email": "asha@example.com" }
}
```

Does not create a session or set a session cookie. The client then opens the login screen.

The request must send `Origin` matching `APP_ORIGIN` and the anonymous `X-CSRF-Token`. Registration reveals that a normalized email is already taken.

Failures: `400` validation, `403 CSRF_FAILED`, `409 EMAIL_TAKEN`, `429 RATE_LIMITED`.

Tests: T-AUTH-01 to T-AUTH-04b.

### `POST /api/auth/login`

Authentication: none. CSRF: required, using the anonymous token.

Body:

```json
{
  "email": "asha@example.com",
  "password": "correct horse"
}
```

Success `200`:

```json
{
  "user": { "id": "12", "name": "Asha", "email": "asha@example.com" },
  "csrfToken": "session-csrf-token"
}
```

Sets a new session cookie and clears the pre-authentication CSRF cookie. A previously presented valid session is replaced. Other device sessions remain active.

The session cookie is `sweety.sid` for local HTTP and `__Host-sweety.sid` when `Secure` is enabled. Cookie flags are `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` in HTTPS production. The cookie value is not returned in JSON.

Failures: `400` missing fields, `401 INVALID_CREDENTIALS`, `403 CSRF_FAILED`, `429 RATE_LIMITED`, `503 SERVICE_UNAVAILABLE`.

Unknown email and wrong password use the same `401` body: `Invalid email or password.`

Tests: T-AUTH-05, T-AUTH-06.

### `POST /api/auth/password`

Authentication: required. CSRF: required, using the session token and a trusted `Origin`.

Body:

```json
{
  "currentPassword": "correct horse",
  "newPassword": "new battery staple"
}
```

The account is always the authenticated session user. A client-supplied user id is ignored. The current password is checked with bcrypt against the stored hash. The new password follows the registration rules: at least 8 characters and at most 72 UTF-8 bytes. Confirmation of the new password is checked by the client.

Success `204`. The new password is stored as a bcrypt hash. In the same transaction, every session belonging to that user is deleted, including the session that made the request. The response clears the session cookie and the pre-authentication cookie. The client opens Sign in and shows `Password changed. Sign in with your new password.`

The user row is locked while the password is verified and updated. Login locks the same row before it verifies the password and creates a session. A login that used the previous password therefore cannot leave a valid session after the password change commits. Before changing the password, the transaction also checks that the requesting session still exists. If another password change already revoked it, the request returns `401`.

Repeated password-change attempts are limited per user, 5 attempts per 15 minutes by default. The limit is reserved before verification. A successful change clears that user's counter. This limit is in-process and resets when the process restarts.

Failures:

- `400 VALIDATION_ERROR`: missing current password, or a new password outside the accepted rules.
- `400 INVALID_CURRENT_PASSWORD`: `Current password is incorrect.` The field error is on `currentPassword`. The session remains valid.
- `401`: missing, expired, or revoked session.
- `403 CSRF_FAILED`: missing or invalid CSRF token, or an untrusted `Origin`.
- `429 RATE_LIMITED`: too many password-change attempts.
- `503 SERVICE_UNAVAILABLE`: database unavailable.

Passwords, hashes, session credentials, and request bodies are not logged.

Tests: T-AUTH-16 to T-AUTH-21.

### `POST /api/auth/logout`

Authentication: required. CSRF: required.

Success `204`. Deletes the session and clears the cookie.

The request must send the session CSRF token and a trusted `Origin`. Repeated logout after the session is gone returns `401`.

Failures: `401`, `403`, `503`.

Tests: T-AUTH-09.

### `GET /api/auth/me`

Authentication: required. CSRF: not required.

Success `200`:

```json
{
  "user": { "id": "12", "name": "Asha", "email": "asha@example.com" },
  "csrfToken": "csrf-token-value"
}
```

Used to restore the SPA session after reload. The response is not cached publicly.

Failures: `401`, `503`. Expired sessions use `Your session has expired. Sign in again.`

Tests: T-AUTH-07, T-AUTH-08.

## Readings

All reading endpoints require authentication. Writes require CSRF. Ownership always comes from the session.

List order: `readingDate` descending, then canonical slot order, then `id` descending as a stable tie-breaker.

Historical lists use offset pagination. Today’s overview and daily reports are not paginated. A single-date availability query may request `from` and `to` equal to that date; at most four items are returned.

### `GET /api/readings`

Query:

| Parameter  | Default | Rules                     |
| ---------- | ------- | ------------------------- |
| `page`     | `1`     | Integer `>= 1`            |
| `pageSize` | `20`    | Integer `1..50`           |
| `from`     | omitted | Optional `YYYY-MM-DD`     |
| `to`       | omitted | Optional `YYYY-MM-DD`     |
| `timeSlot` | omitted | Optional allowed slot key |

`from` and `to` are inclusive and may be supplied independently. If both are present, `from` must not be after `to`. Repeated query parameters, empty values, decimals, and unsafe page offsets are rejected. A same-day availability query can set `from` and `to` to the selected date.

Success `200`:

```json
{
  "items": [
    {
      "id": "34",
      "readingDate": "2026-03-01",
      "timeSlot": "morning_fasting",
      "glucoseMgDl": 112
    }
  ],
  "page": 1,
  "pageSize": 20,
  "totalItems": 1,
  "totalPages": 1
}
```

Empty result: `items: []`, `totalItems: 0`, `totalPages: 0`, `page: 1`.

If `page` is greater than `totalPages` and `totalItems > 0`, return `200` with empty `items` and the accurate totals so the client can request the last valid page.

Failures: `400` invalid page, page size, slot, or date range; `401`.

Offset pagination can skip or repeat a row if readings change between requests.

Tests: T-AUTHZ-01, T-PAGE-01 to T-PAGE-12.

### `POST /api/readings`

Body:

```json
{
  "readingDate": "2026-03-01",
  "timeSlot": "morning_fasting",
  "glucoseMgDl": 112
}
```

Success `201`: reading object.

Failures: `400` validation or future date, `401`, `403`, `409 DUPLICATE_SLOT` or `DAILY_LIMIT`.

Tests: T-READ-01 to T-READ-11.

### `GET /api/readings/:id`

Success `200`: reading object.

Failures: `401`, `404`. Malformed, zero, negative, and out-of-range bigint identifiers also return `404`.

Used by the edit screen. A foreign id returns the same `404` as a missing id.

Tests: T-AUTHZ-02.

### `PUT /api/readings/:id`

`PUT` replaces the editable fields. The edit form already contains date, slot, and value, so full replacement is simpler than partial `PATCH` semantics.

Body: same as create.

Success `200`: updated reading object. Unchanged values still succeed.

Failures: `400`, `401`, `403`, `404`, `409 DUPLICATE_SLOT`. A date change that would exceed four readings on the destination date returns `DAILY_LIMIT`.

Tests: T-READ-11b, T-READ-11c, T-READ-12 to T-READ-15.

### `DELETE /api/readings/:id`

Success `204`.

Failures: `401`, `403`, `404`.

Tests: T-READ-11c, T-READ-15, T-READ-16, T-AUTHZ-02.

## Reports

All report endpoints require authentication and a `date` query parameter. Missing `date` is rejected. Future dates are rejected. Ranges are inclusive. Results include only the caller’s readings. Ownership comes from the session. Responses use `Cache-Control: no-store`.

Shared statistics fields:

```json
{
  "count": 2,
  "highest": 140,
  "lowest": 112,
  "average": "126.0"
}
```

`count`, `highest`, and `lowest` are JSON numbers. `average` is a one-decimal numeric string so values such as `"126.0"` keep the trailing zero. Empty averages remain `null`.

Empty statistics:

```json
{
  "count": 0,
  "highest": null,
  "lowest": null,
  "average": null
}
```

Three endpoints are used instead of one typed endpoint so each route has one range rule and one response shape.

### `GET /api/reports/daily?date=2026-03-01`

Range: that date only.

Success `200`:

```json
{
  "date": "2026-03-01",
  "count": 2,
  "highest": 140,
  "lowest": 112,
  "average": "126.0",
  "items": [
    {
      "id": "34",
      "readingDate": "2026-03-01",
      "timeSlot": "morning_fasting",
      "glucoseMgDl": 112
    },
    {
      "id": "35",
      "readingDate": "2026-03-01",
      "timeSlot": "after_lunch",
      "glucoseMgDl": 140
    }
  ]
}
```

`items` is ordered by slot. Empty daily report uses empty statistics and `"items": []`.

### `GET /api/reports/month-to-date?date=2026-03-15`

Range: `2026-03-01` through `2026-03-15`.

Success `200`:

```json
{
  "from": "2026-03-01",
  "to": "2026-03-15",
  "count": 10,
  "highest": 180,
  "lowest": 90,
  "average": "121.4",
  "items": [
    {
      "id": "34",
      "readingDate": "2026-03-01",
      "timeSlot": "morning_fasting",
      "glucoseMgDl": 112
    }
  ]
}
```

`items` contains every reading owned by the authenticated user in the inclusive range. It is ordered by date ascending, then canonical slot order, then id. The statistics and `items` are read in one `REPEATABLE READ READ ONLY` transaction, so the chart and the statistics describe the same snapshot. A calendar month contains at most 124 readings, so the list is bounded and is not paginated. Historical list pagination is not used for this chart. Empty range reports include `"items": []`.

### `GET /api/reports/monthly?date=2026-03-01`

Range: complete previous calendar month. For `2026-03-01`, that is `2026-02-01` through `2026-02-28`. For `2026-01-10`, that is `2025-12-01` through `2025-12-31`.

Success `200`: same shape as month-to-date, including `items`, with `from` and `to` set to the previous month bounds.

Report failures: `400` missing, invalid, or future date; `401`; `503` when the database is unavailable.

Month-to-date and monthly statistics cover the entire inclusive range. They are not limited to one page of historical readings.

Tests: T-RPT-01 to T-RPT-20.

## Date-range semantics

Let `D` be the validated reference date.

- Daily: `D <= reading_date <= D`
- Month-to-date: first calendar day of `D`’s month `<= reading_date <= D`
- Monthly: first day of the previous month `<= reading_date <=` last day of the previous month

`D` after today in Asia/Kolkata is invalid.

## Input rules

| Field                        | Accepted                                           | Rejected                                       |
| ---------------------------- | -------------------------------------------------- | ---------------------------------------------- |
| `readingDate`, report `date` | Real `YYYY-MM-DD` calendar date, not in the future | Missing, timestamp, `2026-02-29`, `2026-04-31` |
| `timeSlot`                   | Four storage keys                                  | Any other string or missing                    |
| `glucoseMgDl`                | JSON integer 40–600                                | Missing, null, string, decimal, 39, 601        |
| `email`                      | Normalized unique email                            | Invalid format, duplicate                      |
| `password`                   | 8+ characters, ≤72 UTF-8 bytes                     | Too short or too long                          |
| `name`                       | Trimmed 1–100 characters                           | Empty or too long                              |

## Expected authorization behavior

Changing `:id`, adding `userId`, or calling the API directly cannot read or change another patient’s data. Those attempts return `401` or `404` as defined above and leave the other patient’s rows unchanged.
