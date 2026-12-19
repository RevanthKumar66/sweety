# Sweety UI/UX specification

This document defines the proposed product experience for Sweety. It is a design specification. Nothing here has been implemented or verified in a browser.

Product rules remain in `docs/requirements.md`. API behavior remains in `docs/api-contract.md`.

## 1. Product design direction

Sweety uses a visual direction called **Calm Precision**.

The product should feel quiet, exact, and easy to repeat every day. A patient opens the app to record a value or check a period summary. The interface should make the next action obvious and then get out of the way.

Design intent:

- One primary task per screen
- Measurements and dates more prominent than decoration
- Familiar forms, lists, and navigation
- Short copy
- Visible status without clinical interpretation

Sweety is not a marketing site and not an analytics dashboard. Authenticated screens contain no hero banners or greeting essays. Illustrations appear only for meaningful empty or failure states.

## 2. Design reference research

Sources actually reviewed for this specification:

- [Atlassian Design foundations](https://atlassian.design/foundations/), including [color](https://atlassian.design/foundations/color), [typography](https://atlassian.design/foundations/typography), and [spacing](https://atlassian.design/foundations/spacing)
- [IBM Carbon accessibility overview](https://carbondesignsystem.com/guidelines/accessibility/overview), [typography](https://carbondesignsystem.com/elements/typography/overview), and [spacing](https://carbondesignsystem.com/elements/spacing/overview)
- [WCAG 2.2](https://www.w3.org/TR/WCAG22/)
- [Inter typeface documentation](https://rsms.me/inter/)

Apple Human Interface Guidelines pages were requested, but the fetched pages did not return usable guideline text. Apple guidance is therefore not treated as reviewed evidence.

Findings applied to Sweety, without copying another product’s visual identity:

- Tokens should name purpose, not raw color fashion. Atlassian separates brand, neutral, and semantic roles, and keeps selected and focused states distinct.
- Carbon treats accessibility as part of default product quality, including contrast, keyboard use, and low cognitive load.
- Carbon and Atlassian both use a limited spacing scale so related items stay visually grouped.
- WCAG 2.2 AA requires 4.5:1 contrast for normal text, 3:1 for user-interface component boundaries, visible focus, reflow at 320 CSS pixels, labelled errors, and a 24 by 24 CSS pixel minimum target size. Sweety aims higher for primary mobile actions.
- Inter is a screen-oriented open-source family with tabular numbers, which suits repeated measurement reading.

No healthcare product UI was copied. No claim is made that competitor applications were visually audited.

## 3. Navigation and information architecture

Authenticated destinations:

1. Overview
2. Readings
3. Reports

Authentication screens stay outside that set: Register and Sign in.

Account access is limited to Sign out in the header. There is no settings section.

Desktop and tablet use a compact top header:

```text
[Sweety]     Overview   Readings   Reports                 Sign out
```

Mobile uses the same three destinations in a bottom bar, with Sign out remaining in the top header. Destinations are not duplicated in a second menu.

Each screen has one purpose:

| Screen             | Purpose                                                   |
| ------------------ | --------------------------------------------------------- |
| Register           | Create an account, then go to Sign in                     |
| Sign in            | Start a session and open Overview                         |
| Overview           | Record or review today’s slots                            |
| Readings           | Find, edit, or delete historical readings                 |
| Add / edit reading | Enter or correct one reading                              |
| Reports            | Review daily, month-to-date, or previous-month statistics |

Add and edit use one focused form. On narrow screens it is a full page. On wide screens it is a dialog over the current page so the patient keeps context.

## 4. Key user journeys

### Registration

1. Open Register.
2. Enter name, email, and password.
3. Submit.
4. Field errors appear beside the relevant inputs.
5. On success, open Sign in with a short confirmation: `Account created. Sign in to continue.`

No onboarding, verification, or profile setup.

### Login

1. Enter email and password.
2. Submit.
3. On success, open Overview.
4. On failure, keep the email value, clear the password, and show a form-level error.

### Add today’s reading

1. Open Overview.
2. Select an available slot, or choose Add reading.
3. Date defaults to today in Asia/Kolkata.
4. Slot is preselected when the patient started from a slot.
5. Enter the glucose value and save.

The patient should not re-enter information already known from context.

### Add a historical reading

1. Choose Add reading.
2. Change the date.
3. The form reloads slot availability for that date.
4. Select an available slot, enter the value, and save.

If the chosen date already has four readings, show the completion state and keep historical editing available from Readings.

### Edit a reading

1. From Overview or Readings, choose Edit.
2. The form opens with date, slot, and value populated.
3. Save changes.

### Delete a reading

1. Choose Delete.
2. Confirm: `Delete this reading? This cannot be undone.`
3. Confirm or cancel.

### View reports

1. Open Reports.
2. Choose Daily, Month to date, or Previous month.
3. Choose a reference date.
4. Read the displayed inclusive range and the four statistics.

The patient never calculates month boundaries.

## 5. Screen compositions

### Register and Sign in

```text
+--------------------------------------+
| Sweety                               |
| Create your account                  |
| Name                                 |
| [                                  ] |
| Email                                |
| [                                  ] |
| Password                     [Show]  |
| [                                  ] |
| [ Create account                   ] |
| Already have an account? Sign in     |
+--------------------------------------+
```

Compact centered form, visible labels, no marketing panel, no social login, no password-recovery link.

### Overview

Sample values below are fictional interface examples, not patient data.

```text
Overview                         19 Dec 2026
Today
[ Morning (fasting) ]  112 mg/dL     Edit
[ After breakfast   ]  Add
[ After lunch       ]  Add
[ After dinner      ]  Add

Today’s summary     1 reading
Highest 112 mg/dL   Lowest 112 mg/dL   Average 112.0 mg/dL

[ Add reading ]          View reports
```

Today’s four slots are the main content. Available slots are direct actions. Recorded slots show the value and Edit. When all four exist, replace Add encouragement with `All four readings are recorded for today.` Add reading remains available for another date.

A compact daily summary appears only when at least one reading exists. Do not repeat the same numbers in multiple cards.

### Readings

Desktop:

```text
Readings     From [ 2026-12-01 ]  To [ 2026-12-19 ]  Slot [ All ]  [ Add reading ]
Date          Slot                 Value        Actions
19 Dec 2026   Morning (fasting)    112 mg/dL    Edit  Delete
19 Dec 2026   After lunch          140 mg/dL    Edit  Delete
Showing 1–2 of 2 readings
```

Mobile: stacked rows grouped by date, not a squeezed table.

```text
19 Dec 2026
Morning (fasting)          112 mg/dL
[ Edit ]  [ Delete ]
After lunch                140 mg/dL
[ Edit ]  [ Delete ]
```

List order matches the API: newest date first, then canonical slot order within a date. These two fictional rows are internally consistent: highest 140, lowest 112, average 126.0, count 2.

### Reading form

```text
Add reading
Date            [ 2026-12-19 ]
Time slot       ( ) Morning (fasting)
                ( ) After breakfast
                (•) After lunch
                ( ) After dinner
Glucose value   [ 140 ] mg/dL
[ Save reading ]   Cancel
```

On create, recorded slots for the selected date are unavailable. On edit, the current record’s own slot remains selectable; other occupied slots stay unavailable. The currently selected slot has a check mark and stronger border, not color alone. Glucose uses a numeric keypad (`inputmode="numeric"`).

### Reports

Daily example, fictional values:

```text
Reports
[ Daily ] [ Month to date ] [ Previous month ]
Reference date   [ 2026-12-19 ]
Showing 19 Dec 2026

Highest     Lowest     Average     Readings
140 mg/dL   112 mg/dL  126.0 mg/dL  2

Morning (fasting)   112 mg/dL
After breakfast     Not recorded
After lunch         140 mg/dL
After dinner        Not recorded
```

Month-to-date example, fictional values:

```text
Reports
[ Daily ] [ Month to date ] [ Previous month ]
Reference date   [ 2026-12-19 ]
Showing 1 Dec 2026 – 19 Dec 2026

Highest     Lowest     Average     Readings
180 mg/dL   90 mg/dL   121.4 mg/dL  10
```

Month-to-date and previous-month views show statistics only. Daily slot details appear only on the daily report.

## 6. Color and typography tokens

The starting palette was evaluated for contrast. Results below are calculated ratios, not browser verification.

| Pair                   | Ratio   | Use                        |
| ---------------------- | ------- | -------------------------- |
| `#202B30` on `#FFFFFF` | 14.49:1 | Primary text               |
| `#59676D` on `#FFFFFF` | 5.86:1  | Secondary text             |
| `#FFFFFF` on `#176B63` | 6.33:1  | Primary button label       |
| `#176B63` on `#EAF3F0` | 5.60:1  | Brand text on tint         |
| `#B42318` on `#FFFFFF` | 6.57:1  | Error text                 |
| `#237A50` on `#FFFFFF` | 5.29:1  | Success text               |
| `#946200` on `#FFFFFF` | 5.24:1  | Warning text               |
| `#DEE5E7` on `#FFFFFF` | 1.28:1  | Decorative divider only    |
| `#7D8A90` on `#FFFFFF` | 3.55:1  | Interactive control border |

`#DEE5E7` is too light for input boundaries. Interactive borders use `#7D8A90`.

```css
:root {
  --canvas: #f5f7f8;
  --surface: #ffffff;
  --surface-elevated: #ffffff;
  --text-primary: #202b30;
  --text-secondary: #59676d;
  --text-muted: #59676d;
  --border-default: #dee5e7;
  --border-interactive: #7d8a90;
  --action-primary: #176b63;
  --action-primary-hover: #125950;
  --action-primary-tint: #eaf3f0;
  --action-secondary: #426b79;
  --focus: #176b63;
  --selected: #eaf3f0;
  --disabled-bg: #eef2f3;
  --disabled-text: #59676d;
  --success: #237a50;
  --warning: #946200;
  --error: #b42318;
  --info: #2866a6;
  --chart-series: #176b63;
}
```

Muted text uses the secondary text color so it remains readable. Semantic colors communicate interface state only. Glucose values stay in primary text. Do not color a reading green or red to imply a clinical category.

Surfaces stay flat. A selected overview summary may use a very light teal fade at the bottom of a white card. Do not apply that treatment to every card.

Typography: Inter Variable, self-hosted, with `system-ui`, `Segoe UI`, and `sans-serif` fallbacks. One family throughout. Enable tabular numerals for measurements and report metrics.

| Role            | Size            | Weight | Line height |
| --------------- | --------------- | ------ | ----------- |
| Page title      | 1.5–1.75rem     | 600    | 1.25        |
| Section heading | 1.125–1.25rem   | 600    | 1.3         |
| Card heading    | 0.9375–1rem     | 600    | 1.35        |
| Body            | 0.9375–1rem     | 400    | 1.5         |
| Label / button  | 0.875–0.9375rem | 500    | 1.4         |
| Supporting text | 0.8125–0.875rem | 400    | 1.45        |
| Primary metric  | 1.75–2.25rem    | 600    | 1.2         |

Use rem units so browser text resizing works. Do not use ultra-light weights, tiny captions, or forced single-line truncation of slot names.

## 7. Spacing, grid, radius, elevation

Spacing tokens: 4, 8, 12, 16, 20, 24, 32, 48px.

Layout:

- Content max width about 72rem, centered on wide screens
- Page margins: 16px on small screens, 24px on medium, 32px on large
- Breakpoints follow content fit, approximately 48rem and 64rem, and should be adjusted if a layout fails earlier
- Forms stay single column
- Overview slots may use two columns only when each slot remains comfortably readable

Radius:

- Small controls: 6px
- Inputs and buttons: 8px
- Cards and slot rows: 12px
- Dialogs: 16px

Elevation:

- Default surfaces: border, no shadow
- Dialogs: restrained shadow
- No nested shadows

## 8. Component specifications

Only components required by current screens are specified.

### Buttons

Primary, secondary, tertiary, destructive, and icon buttons. Height at least 44px for primary mobile actions. Visible label, or accessible name for icon-only buttons.

States: default, hover, focus, active, disabled, loading. Loading keeps width stable and disables repeat submit.

### Inputs

Text, password, numeric, and date inputs always have a visible label. Placeholder text is not a label. Glucose uses `inputmode="numeric"` because only whole numbers are accepted. Unit `mg/dL` sits beside the field. Authentication fields use `autocomplete="name"`, `email`, `new-password`, or `current-password` as appropriate.

Password fields include a Show/Hide control with an accessible name.

Error state: border and text, plus `aria-describedby` pointing to the error.

### Slot selector

Four options in canonical order. Each option shows icon, label, and status text: Available, Recorded, Selected, or Unavailable. Status is never color-only.

### Navigation

Header links and mobile bottom bar use `aria-current="page"` on the active destination.

### Report type tabs

Daily, Month to date, and Previous month use a segmented button group, not mixed tab semantics. Each option is a button. The selected option exposes `aria-pressed="true"`. Arrow keys may move selection; Tab moves through the group normally.

### Cards, rows, lists

Slot rows and reading rows share alignment: label left, value right, actions after the value. Desktop readings use a table with column headers. Mobile uses grouped lists.

### Dialogs

Used for delete confirmation and, on wide screens, the reading form. Focus moves into the dialog, stays trapped while open, and returns to the trigger on close. Escape cancels. The dialog remains within the viewport, including when the mobile keyboard is open.

### Feedback

Inline field error, form-level error, page-level error with Try again, short success toast, empty state, and content-region loading. One event produces one feedback pattern.

### Report metrics

Four metrics in a single summary row or 2×2 grid. Average always shows one decimal place. Empty values show an em dash in the UI while the API continues to return null.

## 9. Iconography

Use a small first-party SVG set with consistent 1.75px stroke. No icon library is required for this set. No emoji icons. No third-party logos.

| Meaning           | Icon                           |
| ----------------- | ------------------------------ |
| Morning (fasting) | Sunrise                        |
| After breakfast   | Cup                            |
| After lunch       | Sun                            |
| After dinner      | Moon                           |
| Add reading       | Plus                           |
| Edit              | Pencil                         |
| Delete            | Trash                          |
| Date              | Calendar                       |
| Reports           | Simple bars                    |
| Back              | Arrow left                     |
| Success           | Check                          |
| Error             | Alert circle, always with text |

Icons support labels. Slot and navigation items keep visible text.

## 10. UX copy and feedback

Voice: calm, short, and direct. No internal codes, SQL, or record ids.

Frontend, API, and requirements use one message contract. API codes stay machine-readable and are never shown to patients.

| Situation                                    | Message                                                |
| -------------------------------------------- | ------------------------------------------------------ |
| Missing glucose                              | Value is required.                                     |
| Non-integer, out of range, or invalid number | Value must be a whole number between 40 and 600.       |
| Duplicate slot                               | A reading already exists for After lunch on this date. |
| Daily limit                                  | Maximum four readings per day.                         |
| Future date                                  | Date cannot be in the future.                          |

The duplicate-slot sentence uses the actual slot label.

Other copy:

- Titles: Overview, Readings, Reports, Add reading, Edit reading, Sign in, Create account
- Actions: Add reading, Save reading, Save changes, Delete reading, Cancel, Try again, Sign in, Sign out
- Success: Reading saved. Changes saved. Reading deleted.
- Empty history: No readings yet. Add your first glucose reading.
- Filtered empty: No matching readings. Try a different date range.
- Empty report: No readings for this period.
- Session: Your session has expired. Sign in again.
- Load failure: Couldn’t load your readings. Try again.
- Save failure: Couldn’t save the reading. Your changes are still here.

Display dates as `19 Dec 2026`. Exchange and store dates as `YYYY-MM-DD`.

Feedback rules:

- Keep entered values after a failed save
- Do not clear the form before server success
- Disable the submit control while a request is in flight
- Announce errors and success with a polite live region
- Do not stack a toast and a form error for the same failure

## 11. Responsive behavior

Review widths: 320, 360, 390, 430, 768, 1024, 1280, 1440, and 1920px. Also review portrait, landscape, short-height screens, on-screen keyboards, zoom, and enlarged text.

| Width   | Expected adaptation                                                                   |
| ------- | ------------------------------------------------------------------------------------- |
| 320–430 | Bottom navigation, single column, list rows, 16px margins, full-page reading form     |
| ~768    | Header navigation may replace bottom bar if labels fit; slots may use two columns     |
| 1024+   | Header navigation, readings table, reading form as dialog, summary metrics in one row |

Avoid page-wide horizontal scrolling, clipped actions, and dialogs taller than the viewport. Bottom navigation must not hide the last list row or focused control. Preserve the current date, slot, and form values when orientation changes.

## 12. Accessibility requirements

Target WCAG 2.2 AA. Do not claim compliance until the implemented UI is tested.

Requirements:

- Normal text at least 4.5:1; large text at least 3:1
- Interactive borders and focus indicators at least 3:1 against adjacent colors
- Visible keyboard focus on every control
- Logical heading order, one `h1` per screen
- Persistent labels
- Errors identified in text and associated with fields
- Dialogs named and keyboard operable
- Status messages announced without moving focus unexpectedly
- Primary mobile targets preferably 44 by 44 CSS pixels; never below the WCAG 2.2 AA 24 by 24 minimum
- Reflow at 320 CSS pixels without two-dimensional scrolling, except for genuine data tables on wide layouts
- Information available without color alone
- `prefers-reduced-motion` disables non-essential transitions

## 13. Motion principles

Use short state transitions only:

- Hover and press: 120–180ms
- Buttons and icons: 140–200ms
- Tab indicator: 150–220ms
- Dialog: 180–240ms

Animate color, opacity, or a small transform. No bounce, no continuous motion, no layout-shifting hover. Touch users must see actions without hover. Reduced-motion preference turns transitions off.

## 14. Data visualization decisions

Mandatory statistics work without charts.

Approved for the first implementation:

- Four-slot completion indicator on Overview, using text and icon state
- Daily report slot list with values and units
- Optional simple CSS bar for the day’s recorded values, if it remains readable on mobile

Not approved for the first implementation:

- Monthly trend chart
- Charting library
- Smoothed or interpolated lines
- Invented target ranges or clinical bands

If a monthly chart is approved later, it must include a title, axes, mg/dL units, text alternative, empty and single-point states, and no fabricated points for missing dates.

## 15. UI/UX acceptance criteria

These are implementation verification criteria. They are not yet tested.

### Journeys

- Add reading is visible on Overview without opening a menu
- An available today slot can be selected directly
- Historical readings can be added and edited
- Occupied slots are recognizable by text, not color alone
- Delete confirmation is concise
- Reports are reachable in one navigation step

### Visual quality

- One type family and consistent hierarchy
- Shared spacing, radius, and alignment
- Neutral base with restrained teal accents
- No clinical color coding of glucose values
- No marketing hero on authenticated screens

### Responsive quality

- No unintended overflow at the review widths
- Mobile readings remain readable as lists
- Dialogs and the on-screen keyboard do not hide actions
- Bottom navigation does not obscure focused controls

### Interaction quality

- Focus is visible
- Failed saves keep entered values
- Duplicate submits are blocked
- Loading and retry states are present
- Success appears only after server confirmation

### Data presentation

- Units remain attached to values
- Report screens show the actual inclusive range
- Averages display one decimal place
- Slot labels match the four product names
- Empty states offer a next action
- Statistics remain available if no chart is present
- Historical lists paginate at 20 rows and keep filters when returning from a form
- Sample counts, ranges, and averages match the rows shown in the same example

## 16. Pagination and reading filters

Historical readings use server-side offset pagination. Default page size is 20. Today’s four slots and the four report metrics are never paginated.

Readings controls:

- Default: no date or slot filter, page 1, 20 rows
- Filters: inclusive `from` and `to` dates, optional time slot
- No free-text search
- Desktop: filters and Add reading share one compact row when space allows
- Mobile: controls wrap; active filters remain visible; Clear filters is available
- Invalid ranges such as `from` after `to` are not applied
- Changing filters resets to page 1
- Filters persist when returning from add or edit

Pagination UI:

- Hidden when there are 0 records or only one page
- Desktop: Previous, numbered pages with ellipsis when needed, Next, and `Showing 21–40 of 86 readings`
- Mobile: Previous, `Page 2 of 5`, Next
- Last page may contain fewer than 20 rows
- After deleting the last row on a non-first page, go to the previous remaining page
- After add or an edit that changes order, refresh the current filters and return to a valid page
- Ignore stale page responses during rapid navigation

Offset pagination can skip or repeat a row if records change between requests. That limitation is accepted.

## 17. Empty, completion, loading, and error states

These states are distinct: no data, no matching filters, loading, and load failure.

| State                | Treatment                                                                                                |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| First use            | Illustration, `No readings yet`, `Add your first glucose reading.`, Add reading                          |
| Filtered empty       | Illustration, `No matching readings`, `Try a different date range.`, Clear filters                       |
| Empty report         | Illustration, `No readings for this period`, Choose another date; Add reading only as a secondary action |
| Today complete       | Compact text: `All four readings are recorded for today.` No large illustration                          |
| Historical date full | Explain that all four slots are recorded; offer Edit existing readings or Choose another date            |
| Loading              | Region skeleton matching the expected layout                                                             |
| Load failure         | Region error and Try again                                                                               |

Empty reports never show zero-valued highest, lowest, or average.

Illustrations use original restrained teal line work, local assets only, and empty alt text when the adjacent text already explains the state. Sizes: desktop 120–160px, tablet 104–128px, mobile 80–112px, compact 48–72px. Inline validation and toasts use an icon and text only.

Loading rules:

- Keep surrounding chrome visible
- Slot selector shows its own loading state and disables stale availability
- Ignore older availability responses after a newer date change
- Submit buttons show loading and block duplicate submits
- If previous list data remains visible, mark it as updating so it is not mistaken for the new filter

Error rules:

- Region errors for list, report, or form failures
- Global errors only for session expiry or whole-app failure
- Do not call a server failure an internet problem unless that is known
- Save and update failures keep entered values
- One event, one feedback pattern

## 18. Form, navigation, and layout refinements

The shared form defaults the date to Asia/Kolkata today. Overview slot entry preselects that slot. Values survive validation failure, request failure, orientation change, and unrelated refresh.

If the patient tries to leave with meaningful unsaved changes, confirm discard. No confirmation if nothing changed.

After save or cancel, return to the originating Overview, Readings page, or Reports context, preserving filters, page, reference date, and scroll position where practical. Browser Back should restore that context. Logout clears private client state. Cached views must not show another user’s readings.

Resize between mobile full-page form and desktop dialog keeps the same form state.

Comparable metric cards in one row stay visually balanced. Do not nest cards. Use the subtle bottom tint only on the overview summary when it helps.

Desktop tables keep headings, stable row height, right-aligned values with units, and always-visible Edit and Delete actions. Mobile groups rows by date, including dates that continue onto the next page. Do not invent filler rows.

## 19. Responsive and accessibility refinements

Account for safe areas, bottom-navigation padding, on-screen keyboards, short viewports, dialog scrolling, landscape, tablet orientations, zoom, enlarged text, and long names. Do not lock orientation. Keep Save and Cancel reachable. Prefer fluid widths.

Pagination controls have accessible names such as `Previous page` and `Page 2`. The current page is announced. Loading and empty states use polite live regions. Failed submit moves focus to the first invalid field or the form error. Dialogs restore focus to the trigger. Escape closes cancelable dialogs. Icon-only buttons have accessible names.

## Known design limitations

- Asia/Kolkata still defines today, which can differ from the browser’s local date near midnight.
- Offset pagination can shift rows if data changes between requests.
- No monthly chart in the first version.
- Contrast ratios were calculated from token values, not measured in a rendered UI.
- WCAG compliance is a target, not a verified result.
- Illustration assets are specified, not created.
