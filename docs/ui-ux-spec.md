# Sweety UI/UX specification

This document defines the product experience for Sweety. The React client implements the authentication, overview, reading, report, and password-change screens described here. Daily and period reports include charts of recorded values.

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

Account access uses a compact profile button at the right of the header. Its menu shows the patient’s name and email, Change password, and Sign out. There is no settings page, profile editor, or email change.

Desktop and tablet use a compact top header with three regions aligned to the same content width as the page:

```text
[Sweety]              Overview   Readings   Reports                  [initials]
```

The brand is on the left, the main navigation is centered, and the profile button is on the right. The active navigation item uses a restrained teal-tinted background.

Mobile uses the same three destinations in a bottom bar, with the profile button remaining in the top header. The active mobile destination highlights its icon with a compact teal tint and keeps its text label. Destinations are not duplicated in a second menu.

The account menu is 272px wide on desktop and mobile, and narrows to the available width with at least 8px from the viewport edges. It is anchored to the profile trigger, aligned with the trigger’s right edge, and separated from the trigger by about 7px. The shared anchored popover positioning keeps it inside the viewport. The header avatar is 34px. A long email wraps at its dots, hyphens, underscores, and `@`, and the full address remains available as the element’s title and to assistive technology. Long names wrap and remain fully visible, and the full name is available as the element’s title. The profile trigger keeps the same background when the menu is open or closed. Change password remains available. Sign out uses red text and a red icon. The menu closes on an outside interaction or Escape, supports arrow-key movement, and returns focus to the profile button.

Change password asks for the current password, new password, and confirmation, with password visibility icons inside the fields. On wide screens it is a dialog over the current page. On narrow screens it is a focused page. After the server confirms the change, the patient returns to Sign in with `Password changed. Sign in with your new password.`

Each screen has one purpose:

| Screen             | Purpose                                                   |
| ------------------ | --------------------------------------------------------- |
| Register           | Create an account, then go to Sign in                     |
| Sign in            | Start a session and open Overview                         |
| Overview           | Record or review today’s slots                            |
| Readings           | Find, edit, or delete historical readings                 |
| Add / edit reading | Enter or correct one reading                              |
| Change password    | Replace the account password, then sign in again          |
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

If the chosen date already has four readings while adding a reading, show `All four slots are recorded for this date. Choose another date or edit a reading.` The recorded slots are listed with their values and Edit actions, without disabled radio controls. The glucose field and Save action are hidden in this state. The date can still be changed, and the normal slot controls, glucose field, and Save action return when the selected date has an available slot. An entered glucose value remains in the form while it is hidden. Edit operations keep their normal controls.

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
|              Sweety                  |
|        Create your account           |
| Name                                 |
| [                                  ] |
| Email address                        |
| [                                  ] |
| Password                             |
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

Today’s four slots are the main content. Available slots are direct actions. Recorded slots show the value and Edit. When all four exist, replace Add encouragement with `4 of 4 recorded`. Add reading remains available for another date.

On desktop, today’s readings and the compact daily summary sit side by side, aligned with the application content. Today’s readings use about 59% of the row and the summary uses about 41%. The heading, completion status, and progress indicator sit together at the top of the readings container. In the summary, Average is the prominent metric, and Highest and Lowest are secondary. When the two containers sit side by side, they share the same height as described in section 5.1. They stack when two columns no longer fit naturally, and stacked containers use content-driven heights. The summary remains visible when today has no readings, with an em dash for each null statistic and a count of 0 readings. Do not repeat the same numbers in multiple cards. When all four readings are recorded, show the completion message once.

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
Date             [ 2026-12-19 ]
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
Date             [ 2026-12-19 ]
Showing 1 Dec 2026 – 19 Dec 2026

Highest     Lowest     Average     Readings
180 mg/dL   90 mg/dL   121.4 mg/dL  10
```

The daily report shows a bar chart of recorded values in canonical slot order, with a zero baseline and mg/dL units. A missing slot is labelled `Not recorded` and has no bar. The daily slot list remains below or beside the chart.

Month-to-date and previous-month views show the statistics and a scatter plot of every recorded value in the inclusive period. Each point is placed on its reading date, and marker shapes distinguish the four time slots. Missing dates have no point. Values are not interpolated or connected by an invented line. The chart uses the complete `items` list returned with the range report.

The daily chart uses restrained teal bars, subtle gridlines, and a text description for assistive technology. On an ordinary desktop layout, its plotting area is about 200–240px high. The daily readings list uses the same card structure as the chart, with its heading inside the card.

Month-to-date and previous-month markers distinguish time slots by shape and by a coordinated palette: teal for Morning (fasting), blue for After breakfast, slate for After lunch, and restrained amber for After dinner. These colors identify time slots and do not classify glucose values. The monthly plotting area is about 240–280px high on an ordinary desktop layout. When the selected period contains readings on only one day, the chart keeps the selected period on the axis and may show `Readings recorded on 1 day`. Charts do not show clinical ranges or risk colors.

The period chart sizes its drawing area to the rendered width, so axis labels stay at 12px and markers keep their drawn size on narrow screens. The number of date labels decreases when the available width cannot fit them without overlap. The first and last date labels align inward from the plot ends.

## 5.1 Equal-height sibling cards

This rule supersedes earlier guidance that allowed unequal natural heights for side-by-side cards.

Where sibling cards appear side by side, they share the same rendered height, and their top and bottom boundaries align. Their headings align, and their internal padding is consistent. The shared grid uses stretch alignment. Each card uses a column layout so its content can use the available space, and a footer action such as View reports sits at the bottom of its card.

This applies to Today’s readings and Today’s summary on Overview, and to the daily chart and daily readings cards on Reports.

Card heights are not fixed to a pixel value. Extra space is distributed through the card’s internal layout. Footers are not absolutely positioned, and content is not hidden to make heights match.

When cards stack vertically, each card keeps its natural content height.

## 5.2 Authentication composition

Sign in and Create account use the same authentication layout. The Sweety logo and wordmark are centered in the card, and the page title is centered. Field labels, input values, and validation messages remain left aligned.

The authentication background uses the approved sign-in design. It uses a medium-intensity gradient from eucalyptus at the upper left through a cool mineral neutral to mineral blue at the lower right, with only a restrained warm accent. Original decorative SVG artwork uses the droplet outline from the Sweety logo, at most two coordinated flowing curves with a consistent subtle line weight, and data-point markers placed on those curves. These curves are decorative branding and do not represent clinical data or axes.

Desktop artwork shows one large, partially cropped droplet motif at the upper left and two flowing curves in the center-right area, to the right of the authentication card. Tablet artwork uses a smaller droplet and one curve. Mobile artwork uses one partially cropped droplet at the upper left and one subtle curve near the lower right, below the card. A restrained neutral gradient surrounds the authentication card, which has subtle neutral elevation. Authentication pages reserve space for a scrollbar only when their content scrolls.

The decorative SVG is hidden from assistive technology and stays behind the opaque white authentication card. The same background is used on Sign in, Create account, while the session is being checked, and when the session check is unavailable. Authenticated pages keep the neutral page background.

Sign in and Create account use equal card widths and content-driven heights. Email fields are labelled `Email address`. Password visibility is controlled by an icon inside the right side of the password field, with the accessible names `Show password` and `Hide password`. Registration shows the guidance `Use 8 or more characters, up to 72 bytes.` beside the password field. Autofill styling uses the normal field background, and browser autofill, password managers, and pasting remain available. Login uses `autocomplete="username"`, registration email uses `autocomplete="email"`, and password fields use `current-password` or `new-password`.

An email address entered on one authentication page is carried to the other through temporary browser history state, including when browser history returns to the previous authentication page. Authentication URLs do not contain email addresses. Passwords are not transferred between authentication pages and are not stored in browser storage. A legacy authentication URL that still contains an `email` query parameter has that parameter removed from the address bar.

The background does not animate.

## 6. Color and typography tokens

The starting palette was evaluated for contrast. Results below are calculated ratios, not browser verification.

| Pair                   | Ratio   | Use                        |
| ---------------------- | ------- | -------------------------- |
| `#202C32` on `#FFFFFF` | 14.31:1 | Primary text               |
| `#65737B` on `#FFFFFF` | 4.89:1  | Secondary text             |
| `#FFFFFF` on `#276B61` | 6.25:1  | Primary button label       |
| `#276B61` on `#E9F2EF` | 5.48:1  | Brand text on tint         |
| `#526A7F` on `#FFFFFF` | 5.63:1  | Secondary action text      |
| `#B42318` on `#FFFFFF` | 6.57:1  | Error text                 |
| `#237A50` on `#FFFFFF` | 5.29:1  | Success text               |
| `#946200` on `#FFFFFF` | 5.24:1  | Warning text               |
| `#DDE3E6` on `#FFFFFF` | 1.30:1  | Decorative divider only    |
| `#7D8A90` on `#FFFFFF` | 3.55:1  | Interactive control border |

`#DDE3E6` is too light for input boundaries. Interactive borders use `#7D8A90`.

```css
:root {
  --canvas: #f5f7f8;
  --surface: #ffffff;
  --surface-elevated: #ffffff;
  --text-primary: #202c32;
  --text-secondary: #65737b;
  --text-muted: #65737b;
  --border-default: #dde3e6;
  --border-interactive: #7d8a90;
  --action-primary: #276b61;
  --action-primary-hover: #205b53;
  --action-primary-active: #194b44;
  --action-primary-tint: #e9f2ef;
  --action-primary-border: #cee3db;
  --action-secondary: #526a7f;
  --focus: #276b61;
  --selected: #e9f2ef;
  --disabled-bg: #eef2f3;
  --disabled-text: #65737b;
  --success: #237a50;
  --warning: #946200;
  --error: #b42318;
  --info: #2866a6;
  --chart-series: #276b61;
}
```

Muted text uses the secondary text color so it remains readable. Semantic colors communicate interface state only. Glucose values stay in primary text. Do not color a reading green or red to imply a clinical category.

Surfaces stay flat, including Today’s summary.

## 6.1 Context-aware visual language

Visual consistency comes from shared design principles: the same type family, spacing scale, radii, icon sizing, and component structure. Color follows the purpose of each component.

| Purpose                        | Color                                                 |
| ------------------------------ | ----------------------------------------------------- |
| Primary brand and main actions | Eucalyptus teal, `#276B61`                            |
| Successful operations          | Restrained green                                      |
| Errors and destructive actions | Muted red                                             |
| Warnings and attention states  | Amber                                                 |
| Information and guidance       | Blue                                                  |
| Empty states                   | Neutral slate, with subtle contextual accents         |
| Service unavailability         | Neutral, with muted amber where appropriate           |
| Account and security           | Neutral, blue, or restrained indigo where appropriate |
| Disabled states                | Neutral gray                                          |

Illustrations share one canvas, stroke thickness, corner treatment, and level of detail. Their colors vary by context. Empty readings use neutral slate. Filtered results use a blue accent. Empty reports use coordinated chart colors. Load failures use neutral shapes with a muted amber mark.

Ordinary cards are flat or have extremely subtle elevation. Dropdowns and popovers are slightly elevated. Modal dialogs use controlled elevation. Do not apply green shadows or green gradients to every surface.

Feedback states share heading hierarchy, body typography, spacing, illustration dimensions, action placement, and radii. Color is combined with an icon, heading, and readable message.

## 6.2 Scrollbars

Scrollable pages, dialogs, dropdowns, and other scroll containers use a thin scrollbar, about 6px where the browser supports that width. The thumb is muted neutral and rounded. The track is transparent. Hover slightly increases thumb contrast. Scrollbar buttons are omitted in Chromium. Firefox uses `scrollbar-width: thin` and `scrollbar-color`.

Native scrolling, keyboard scrolling, and touch scrolling remain available. Scrollbars are not hidden. Forced-colors mode restores system scrollbar colors. The root reserves a stable scrollbar gutter so content does not shift when a scrollbar appears. Authentication pages are the exception: they reserve scrollbar space only when their content scrolls. While a modal dialog is open, the background page does not scroll. Short viewports may scroll inside a dialog so its actions remain reachable.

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
- Inputs and buttons: 7px
- Cards and the shared slot-list surface: 10–12px
- Dialogs: 12px

Density:

- Desktop header height is about 52px. Desktop navigation icons are about 16px, and mobile navigation icons are about 20px.
- The active desktop navigation item uses a subtle tinted background with primary-colored text and icon.
- The four daily slot rows share one surface and are separated by subtle dividers. Add and Edit on those rows are compact text actions.
- View reports sits inside Today’s summary as a compact text action with a small arrow, including when today has no readings.
- General card padding is 16–20px. Metric values are about 26–28px, with `mg/dL` beside the value.
- Desktop primary buttons are about 38px tall, secondary buttons about 34px, and inputs about 40px. On mobile, primary actions and inputs remain about 44px tall.
- Application action links and text buttons do not use underlines. They use medium weight, the action color, a restrained hover treatment, and a visible keyboard focus indicator.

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

Password fields include a visibility icon inside the field, with an accessible name such as `Show password` or `Hide password`.

Error state: border and text, plus `aria-describedby` pointing to the error.

### Select

Single-selection dropdowns use the application Select component instead of the browser-native select. The Time slot filter on Readings uses it. The trigger shows the label, selected option, an optional slot icon, and a chevron. The list shows a check mark on the selected option and a teal tint for that option. It supports arrow keys, Home, End, Enter, Space, Escape, and type-ahead. It closes on an outside click and returns focus to the trigger. The list is anchored to the trigger, stays within the viewport, opens upward when there is too little room below, and scrolls internally when needed. It is rendered in the top layer so parent containers and dialogs do not clip it. Native date inputs keep the browser date picker.

### Slot selector

Four options in canonical order, arranged in one column so the label, status, recorded value, and Edit action each have room. Each option uses a grid that gives the selection indicator, icon, label, status, recorded value, and Edit action separate regions. Status text appears only when meaningful: Already recorded, with the recorded value, or Current reading while editing. Unavailable slots remain disabled, and their Edit link stays independently keyboard-accessible. The current slot remains editable while editing that reading. The glucose input and its mg/dL suffix share one bordered compound field, which shows focus around the whole field. The dialog header includes a Close action. On desktop, the reading dialog is 520px wide, the change-password dialog is 448px wide, and confirmation dialogs are 384px wide. Dialog padding is 20px. Height follows the content. On ordinary desktop viewports, the complete form and footer fit without internal scrolling. Cancel and Save are aligned to the right.

### Navigation

Header links and mobile bottom bar use `aria-current="page"` on the active destination. While the reading form is open, the active destination follows the page that opened it, using the return location.

### Report type tabs

Daily, Month to date, and Previous month use a segmented button group, not mixed tab semantics. Each option is a button. The selected option exposes `aria-pressed="true"`. Arrow keys may move selection; Tab moves through the group normally.

### Cards, rows, lists

Overview slot rows align values in one column, with the action in a column at the end of the row. Daily report rows align values and units at the end of the row. Reading rows place the value before the actions. Desktop readings use a table with column headers and right-aligned values. History Edit actions use restrained text, and Delete keeps destructive styling. Mobile uses grouped lists. The report toolbar spans the same content width as the report results and keeps report selection and date selection in one group.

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
- Empty daily report: No readings for this day.
- Empty month-to-date report: No readings so far this month.
- Empty previous-month report: No readings for the previous month.
- Empty reports offer Change date, which focuses the report date field, and Add reading, which opens the form on a date within the selected period and keeps the report return route.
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

Statistics remain the primary report summary.

Included:

- Four-slot completion indicator on Overview, using text and icon state
- Daily report slot list with values and units
- Daily bar chart of recorded values by time slot
- Month-to-date and previous-month scatter plot of recorded values by date

The charts are drawn with inline SVG and the existing styles. No charting library is used.

Not included:

- Smoothed or interpolated lines
- Invented target ranges or clinical bands
- Percentage changes or decorative charts

Each chart includes a title, axes, mg/dL units, and a text alternative. Missing readings are not drawn as zero.

## 15. UI/UX acceptance criteria

These are implementation verification criteria. They are not yet tested.

### Journeys

- Add reading is available on Overview without opening a menu. When today has no readings, each unrecorded slot provides Add, so the page header omits a duplicate Add reading button.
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
- Mobile: filters start collapsed behind a compact Filters button. The button shows the number of applied filters, and a summary beside it lists the applied dates and time slot while the controls are collapsed. Expanding Filters shows From, To, Time slot, Apply filters, and Clear filters when a filter is selected or applied. An invalid filter range keeps the controls expanded so the error stays visible
- Desktop: the date and time-slot controls stay visible in one row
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

| State                | Treatment                                                                                                                                |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| First use            | Illustration, `No readings yet`, `Add your first glucose reading.`, Add reading                                                          |
| Filtered empty       | Illustration, `No matching readings`, `Try a different date range.`, Clear filters                                                       |
| Empty report         | Illustration, period-aware title such as `No readings for this day`, Change date, and Add reading initialized within the selected period |
| Today complete       | Compact text: `4 of 4 recorded`. No large illustration                                                                                   |
| Historical date full | Explain that all four slots are recorded; offer Edit existing readings or Choose another date                                            |
| Loading              | Region skeleton matching the expected layout                                                                                             |
| Load failure         | Region error and Try again                                                                                                               |

Empty reports never show zero-valued highest, lowest, or average.

Illustrations use original line work in one visual family, with colors chosen for the state as described in section 6.1. They use local assets only, and empty alt text when the adjacent text already explains the state. Sizes: desktop about 104px, mobile about 88px, compact 48–72px. Empty-state containers use content-driven height, around 220–280px on desktop. Inline validation and toasts use an icon and text only.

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

On mobile, each history row is a compact single line with the time-slot icon, the time-slot label, the glucose value, the unit, and a contextual actions button. The value is visually stronger than the unit. The actions button is named `Actions for [time slot] reading on [date]`, is about 44 by 44 CSS pixels, and opens a menu containing Edit and Delete with the same accessible names used by the desktop actions. Delete is red in that menu. The menu supports arrow keys, closes on Escape, and returns focus to its actions button. Choosing Delete opens the existing confirmation, and cancelling returns focus to the actions button. Choosing Edit opens the existing edit form and keeps the return location.

On screens narrower than 768px, page content leaves room below the fixed bottom navigation, including the device safe area, so the final reading, pagination, and form actions can scroll above the navigation. Anchored menus and dropdowns use the top layer and stay within the viewport.

## 19. Responsive and accessibility refinements

Account for safe areas, bottom-navigation padding, on-screen keyboards, short viewports, dialog scrolling, landscape, tablet orientations, zoom, enlarged text, and long names. When enlarged text or high zoom leaves too little room beside a time-slot label, the glucose value moves below the label. Do not lock orientation. Keep Save and Cancel reachable. Prefer fluid widths.

Pagination controls have accessible names such as `Previous page` and `Page 2`. The current page is announced. Loading and empty states use polite live regions. Failed submit moves focus to the first invalid field or the form error. Dialogs restore focus to the trigger. Escape closes cancelable dialogs. Icon-only buttons have accessible names.

## Known design limitations

- Asia/Kolkata still defines today, which can differ from the browser’s local date near midnight.
- Offset pagination can shift rows if data changes between requests.
- Period charts show recorded points only and do not estimate missing readings.
- Contrast ratios were calculated from token values, not measured in a rendered UI.
- WCAG compliance is a target, not a verified result.
- Six design tokens are defined and currently unused: `--action-primary-border`, `--action-secondary-hover`, `--space-12`, `--text-muted`, `--warning`, and `--warning-bg`.
- Some stylesheet rules repeat selectors, including `.summary-panel` and `.auth-panel`, where later rules override earlier ones.
- Some colors are written as literal values outside the token declarations, including white button text and illustration colors.
