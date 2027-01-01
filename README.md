# Clock'd

> The app is called **Clock'd**. Anything technical keeps it without the apostrophe: the repo (`ausrasplex/clockd`), the image (`ghcr.io/ausrasplex/clockd`), the Unraid container name (`Clockd`, as Docker doesn't allow apostrophes), env vars (`CLOCKD_…`) and code.

A small self-hosted timesheet app. Workers log their week on their phone and press **Send**; the timesheet is emailed to a set address (payroll) and kept in the app. Admins see every timesheet, and can edit one or send it back.

Icon: [`brand/clockd-icon.svg`](brand/clockd-icon.svg), used for the app icon, favicon, sign-in and menus.

It uses the **Soft** look shared with Grid, Docket and Folio: Plus Jakarta Sans, light grey page, white 24px cards, pill buttons, navy hero with lilac / peach / lime tiles.

Mockups: https://claude.ai/artifact/XYCXfruWpRFREvwZuMZzCc

## What it does

**Workers**
- Sign in (invite-only accounts).
- Fill in the week day by day: job / site, start, finish, break (if turned on), add-ons (travel, meal allowance, sick / leave) and notes. Hours work themselves out. Drafts save as you go.
- As many jobs in a day as needed: each has its own job / site, start and finish; the break (if on) is taken off the day's total. "Copy yesterday" repeats the day before.
- Press **Send**: the timesheet is emailed to payroll (PDF + CSV attached, optional copy to the worker) and locked.
- See past timesheets and their status: Draft, Sent, Amended by admin, Sent back.

**Admins**
- See every timesheet from everyone, with search and filters (person, week, status) and CSV export.
- See who has and hasn't sent this week, total hours and overtime.
- **Edit** a timesheet: old values stay visible, a reason is required, payroll can be re-sent an AMENDED copy and the worker is told.
- **Send back** a timesheet: it unlocks for the worker with a note on what to fix; payroll is told to ignore the first one.
- History on every timesheet: sent, emailed, edited, sent back — who and when.
- **People:** invite by email address as a Worker, an Admin or one of your own roles (the link sets their password, works once, expires after 7 days); resend or cancel waiting invites; change someone's role; switch someone off (their timesheets stay). There's always at least one admin.
- **Roles** (admins only): besides Admin and Worker, make your own roles, such as Finance (payroll and claims), HR (leave) or Owners (workwear), with starting points for each. A role is a worker who can also see or manage chosen admin areas: Timesheets, Leave and Receipts & Claims (View or Manage/Approve), Workwear (View, Approve, + Items), People (View or Manage), and Jobs & Sites, Settings, PDF Layouts and Email Templates. The nav shows each person only what their role opens; buttons they can't use are hidden and refused on the server too. Leave and workwear request emails go to everyone who can approve them. Someone with People › Manage can't make admins or hand out more than their own role, and can't change themselves or admins. Deleting a role makes its people workers.
- **The email:** branded (see Email Templates); summary (total hours, days, jobs), a row per job per day with times, break and hours, add-ons, and the PDF + CSV attached. Reply-to is the worker. Amended copies say what changed and why; a sent-back timesheet sends a "please ignore" email.
- Settings: Send-to address, CC, worker copy, attachments, SMTP with a test send, invite people, jobs / sites list.
- **Timesheet period** (Settings › Timesheet fields): weekly, or fortnightly from a chosen Monday that lines up with payroll. Days before that Monday stay weekly, and timesheets already started keep their period. A fortnight shows as Week 1 and Week 2 with subtotals, on screen and in the email and PDF.
- **Calendar reminders:** everyone gets a private calendar link under **Me** (Apple Calendar, Google Calendar, Outlook). Each period has a "Timesheet due" event with an alert, which becomes "Timesheet sent ✓" once sent. Admins also get "Timesheets: 3 of 5 in" with who hasn't sent. The admin sets when timesheets are due and how early the alert goes off. Google Calendar ignores alerts in a link (people add their own there), and Google and Outlook can only reach the link if Clock'd has an address that works from the internet.
- **Jobs & sites**: a job or site typed into a timesheet that isn't on the list is added when the timesheet is sent (matched loosely, so "j-2214" finds J-2214). Edit renames one; renaming to a name already on the list merges the two.
- **Capitals**: people's names, jobs and sites always start each word with a capital ("st vincents hospital" → "St Vincents Hospital"). Existing names are tidied when the app starts.
- **Receipts and expense claims** (Settings › Receipts, off until switched on): people photograph receipts in a Receipts tab (iPhone HEIC photos are turned into JPEG); the store, date, total, GST and ABN are read on the server (Tesseract, nothing leaves it) and checked before saving. Paid with Cash, Personal Card or Business Card (optionally which named card; only the last 4 digits are kept). Job or site is optional. Send Claim emails accounts a summary PDF, a CSV and the receipts (up to a size limit), plus a private link with Download All as a ZIP. Admins see All Claims (filters, business card spending), send back, mark paid, and make or cancel links. Receipt files live in `DATA_DIR/receipts` and are copied into the nightly backup.
- **Leave**: people apply for leave (Annual, Personal / Carer's, RDO, Long Service, Compassionate, Unpaid; admins can rename, add or hide kinds) with the default hours per day filled in and changeable for half days. Each kind is either approved straight away or needs an admin (Settings › Leave; the request is emailed to the addresses set there, or every admin if none are, and the person hears back). Approved leave fills those days on their timesheets, tagged with the kind: in the totals (unless that kind is set to unpaid, as Unpaid Leave is), but not counted as worked or toward overtime. In that week they press **Confirm** (or **Change Days** › Not Taking It) before Send. Leave shows in the email, PDF and CSV. Part-timers can have their own hours per leave day.
- **Public holidays** (Settings › Public Holidays): the list fills itself from a built-in calendar for every state and refreshes weekly; admins can add iCal links (a Google Calendar's secret iCal address, Outlook, a council .ics) with a tick-what-you-want preview, add days by hand, or delete days (deleted ones stay deleted). Admins set each person's state (or a default). On timesheets not yet sent, each holiday fills in the person's day hours as normal hours, counted toward overtime limits; weekend and part-day holidays are named with no hours. Hours worked on a holiday are flagged as worked on a public holiday (ready for penalty rates later). Leave isn't taken on holidays. Holidays show in the email, PDF, CSV and calendar link.
- **Planning ahead**: move up to six months ahead to fill in a roster or leave. Planned weeks are marked Planned and can be sent once they start. **Copy Last Week** fills an empty week from the one before (not leave or notes), and empty weekdays have a quick **Leave** button.
- **Long day notice** (Settings › Timesheet fields): a small "Over your usual 8h by 1h" on any day past the hours you set (8 by default; blank turns it off). Just a heads-up, not a limit.
- **Email Templates** (Settings › Email Templates): brand every email and change what each one says, with a live preview and Send Test to Me.
  - **Look:** Clock'd's own, or your company's name, colour and logo from PDF Layouts; header with logo and/or name; your own colour for the band and buttons (text flips to dark on light colours); Soft pastel or tinted number tiles; the sender name; a footer line (address, ABN) under every email.
  - **Layout:** round, slight or square corners; pill, rounded or square buttons, filled or outline; background colour (header and footer text turn white on dark backgrounds); font (email-safe, with fallbacks); and centring for the logo header, headings (including the band on timesheets and claims), the message and buttons, each on its own. Tables always stay left-aligned.
  - **Text:** subject, heading, message and button for each email: timesheet and expense claim (to payroll and accounts), invites, password reset, timesheet changed or sent back, leave requested, approved or declined, claim sent back or paid, and the test email. Placeholders like `{name}`, `{firstName}`, `{range}`, `{reason}` or `{company}` are tap-to-add; a blank line starts a paragraph, and a paragraph whose placeholder is empty is left out. Anything not changed follows the built-in text (and its future improvements); Built-in Text puts one back. [AMENDED], [PLEASE IGNORE] and [CORRECTED] are always added to subjects when they apply.
- **Split overtime** (Settings › Timesheet fields): overtime as time and a half and double time. The first hours of each day's overtime (2 by default) at 1.5×, then 2×; optionally all of Sunday at 2×. In Totals mode people type 1.5× and 2× hours.
- **PDF layouts** (Settings › PDF Layouts): Soft, Soft compact, Classic form (like a paper timesheet book), Payroll ledger (landscape) and Hours by job. Preview any of them with sample hours or the latest timesheet, pick the one in use, copy, export, import and delete. A company name, logo and colour show on the layouts that use them. Layouts are JSON (no code), so they're safe to import; **Copy AI Instructions** gives an AI everything it needs to write a new one. The format: [`docs/pdf-layouts.md`](docs/pdf-layouts.md).
- **How hours are entered** (Settings › Timesheet fields):
  - **Hours:** start and finish per job; Clock'd works out overtime from limits the admin sets (hours a day, hours a week, and on fortnights hours a fortnight; with more than one, whichever gives the most; optionally all of Saturday and Sunday). The weekly limit applies to each week of a fortnight on its own. Breaks can be turned on or off (with a default break); off means hours are finish minus start.
  - **Totals:** people type normal and overtime hours per job instead of times. No breaks or limits.
- The email's summary shows total hours, days worked and overtime; its table shows Time/Break in Hours mode and Normal/Overtime in Totals mode.

## Stack

Same as Docket:

- Next.js 16 (App Router), TypeScript, Tailwind 4 + shadcn/ui with the Soft tokens (`app/globals.css`)
- Prisma 7 + PostgreSQL
- Better Auth: invite-only, roles Admin and Worker plus custom roles (`lib/roles.ts`, checked in `lib/access.ts` and `lib/dal.ts`); the first account is the admin
- Nodemailer over the SMTP server set in Settings; the PDF is made with react-pdf, the CSV by hand
- Nightly database backups (`lib/backup.ts`) and `scripts/restore.mjs`
- One Docker image, `ghcr.io/ausrasplex/clockd`, with an Unraid template; runs as `nobody:users` (99:100), applies database updates on start, health check at `/api/health`

## Run it locally

1. Create an empty PostgreSQL database.
2. Copy `.env.example` to `.env` and fill it in.
3. Install, set up the database and start:
   ```
   npm install
   npm run db:deploy
   npm run dev
   ```
4. Open http://localhost:3000 and create the first account (it's the admin). In Settings, add where timesheets go and your mail server, press **Send Test to Me**, then invite people from People.

## Checks

```
npm test          # periods, times, time zones and overtime (lib/hours.test.ts)
npm run typecheck
npm run lint
npm run build
```

## Docker and Unraid

Unraid template: [`unraid/clockd.xml`](unraid/clockd.xml). Setup steps: [`unraid/README.md`](unraid/README.md). Pushing to GitHub runs `.github/workflows/docker.yml`, which publishes the image.

## Where things are

| Path | What it holds |
| --- | --- |
| `app/(app)` | Signed-in pages: Home, This week, My timesheets, Me, and `admin/` (All timesheets, People, Roles, Jobs & sites, Settings) |
| `app/(auth)` | Sign in, first account, invite and password reset links |
| `app/api` | Auth, health, a timesheet's PDF, the admin CSV export, the calendar link (`ical/`) |
| `components/week/week-editor.tsx` | The week: days, jobs, times or totals, breaks, add-ons, Send (and an admin's edit) |
| `lib/hours.ts` | Periods, times, time zones and overtime (no database; tested) |
| `lib/ical.ts` | The calendar link: due events, alerts and admins' "who hasn't sent" |
| `lib/timesheets.ts` | Loading, saving and totalling timesheets |
| `lib/send.ts`, `lib/email-html.ts`, `lib/csv.ts` | The email to payroll and its attachments |
| `lib/pdf/` | PDF layouts: the format (`spec.ts`), the built-ins, the data (`model.ts`) and the drawing (`render.tsx`) |
| `lib/holidays.ts` | Public holidays: the list (built-in calendar, iCal sources, refreshes) and putting them on timesheets; `lib/holidays-parse.ts` reads iCal and works out states |
| `lib/notify.ts` | Invites, password resets, leave, claim and "your timesheet was changed / sent back" emails |
| `lib/email-templates.ts`, `lib/email-layout.ts`, `lib/email-brand.ts` | Every email's editable text, the shared branded look, and the logo and sender name as sent |
| `prisma/schema.prisma` | The data model |

## Not built yet

- Light/dark follows the device; there's no theme picker.
- Reminders by email (calendar alerts cover it for now).
