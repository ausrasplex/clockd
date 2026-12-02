# Clockd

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
- **People:** invite by email address as a Worker or an Admin (the link sets their password, works once, expires after 7 days); resend or cancel waiting invites; make someone an admin or a worker; switch someone off (their timesheets stay). There's always at least one admin.
- **The email:** branded with the Clockd icon; summary (total hours, days, jobs), a row per job per day with times, break and hours, add-ons, and the PDF + CSV attached. Reply-to is the worker. Amended copies say what changed and why; a sent-back timesheet sends a "please ignore" email.
- Settings: Send-to address, CC, worker copy, attachments, SMTP with a test send, invite people, jobs / sites list.
- **How hours are entered** (Settings › Timesheet fields):
  - **Hours:** start and finish per job; Clockd works out overtime from limits the admin sets (hours a day and/or hours a week, whichever gives more; optionally all of Saturday and Sunday). Breaks can be turned on or off (with a default break); off means hours are finish minus start.
  - **Totals:** people type normal and overtime hours per job instead of times. No breaks or limits.
- The email's summary shows total hours, days worked and overtime; its table shows Time/Break in Hours mode and Normal/Overtime in Totals mode.

## Planned stack

Same as Docket:

- Next.js (App Router), TypeScript, Tailwind + shadcn/ui with the Soft tokens
- Prisma + PostgreSQL
- Better Auth, invite-only, roles Admin and Worker
- Nodemailer over SMTP; PDF and CSV made on the server
- One Docker image published to `ghcr.io/ausrasplex/clockd`, with an Unraid template; runs as `nobody:users` (99:100), applies migrations on start, health check at `/api/health`

## Docker and Unraid

Unraid template: [`unraid/clockd.xml`](unraid/clockd.xml). Setup steps: [`unraid/README.md`](unraid/README.md).

## Status

Design stage. Nothing built yet.
