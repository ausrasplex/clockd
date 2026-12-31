# Clock'd PDF layouts

A layout says how Clock'd draws a timesheet as a PDF (the file attached to the payroll email, Preview PDF, and downloads). It's a JSON file made of **blocks**, stacked down an A4 or Letter page. Layouts are plain data, never code, so they're safe to import and share.

Admins manage them in **Settings › PDF Layouts**: pick the one in use, preview any of them, copy one to change it, import, export and delete. Clock'd comes with five (Soft, Soft compact, Classic form, Payroll ledger, Hours by job); **Restore Built-ins** brings back any that were deleted.

## Making a new layout with an AI

1. In **Settings › PDF Layouts**, press **Copy AI Instructions**. It copies this guide, the exact JSON Schema and an example layout.
2. Paste that into an AI chat, then describe what you want ("like our paper timesheet: logo top left, a row per day, Normal / 1.5 / 2 columns, signature lines"). A photo of a paper form helps.
3. Copy the JSON it replies with, press **Import › Paste JSON**, paste it and press **Import**. If anything's wrong, Clock'd lists what (e.g. `blocks.2.columns.0.field: …`), so paste that back to the AI to fix.
4. Press **Preview** on the new layout, then **Use This** when it looks right.

## The file

```json
{
  "format": "clockd-pdf-layout",
  "version": 1,
  "name": "My layout",
  "description": "One line about it",
  "page": { "size": "A4", "orientation": "portrait", "margin": 36, "font": "jakarta", "fontSize": 9.5, "gap": 14 },
  "blocks": [ … ]
}
```

- `format` and `version` must be exactly as shown.
- `page` (all optional): `size` `"A4"` or `"LETTER"`; `orientation` `"portrait"` or `"landscape"`; `margin` in points (12–90; 72 points = 1 inch); `font` `"jakarta"` (Clock'd's), `"helvetica"`, `"times"` or `"courier"`; `fontSize` (6–14); `gap` between blocks (0–40); `colors` to change the theme's `ink`, `muted`, `line` and `paper`.
- **Colours** are `#rrggbb` (or `#rgb`) or a theme name: `brand` (the company colour from Settings), `ink`, `muted`, `line`, `paper`, `hero` (navy), `lilac`, `peach`, `lime`, `white`, `black`.
- **Text** anywhere can use placeholders like `{name}`; see the list below. An unknown placeholder is printed as is, so mistakes are easy to spot.
- Status banners ("PREVIEW", "AMENDED BY ADMIN", "PLEASE IGNORE") are added at the top automatically; layouts don't need them.

## Blocks

Each block is an object with a `type`. Anything not listed is refused. Defaults are in brackets.

### `masthead`: lines of text left and right
For a company name and a big title. `left` and `right` are lists of **lines**: `{ "text", "size", "weight": "normal"|"bold"|"heavy", "color", "letterSpacing", "uppercase": true, "when": "logo"|"noLogo" }`. `when` shows a line only when a company logo is (or isn't) uploaded, e.g. a company name that the logo replaces. `logo`: `"left"`, `"right"` or `"none"` [none] puts the company logo from Settings on that side, `logoHeight` [40], `rule` [false] draws a line under it.

### `card`: the Soft summary card
A rounded coloured card: `eyebrow`, `title`, `subtitle`, then up to four `tiles` (`{ "label", "value", "caption", "background", "color" }`). `background` [hero], `color` [white], `eyebrowColor` [lilac], `radius` [14]. `leave` [off]: `"total"` adds a peach Leave tile, `"types"` the same with the kinds of leave under it (Annual 7.6 · Sick 3.8). Only on a timesheet with leave.

### `headline`: a compact header
Lines on the `left`, small stat chips (`stats`, same shape as tiles) on the right, a line under it (`rule` [true]). `leave` [off]: `"total"` adds a Leave chip, `"types"` a Leave group with a chip per kind of leave. Only on a timesheet with leave.

### `fields`: labelled boxes
Like NAME and WEEK ENDING on a paper form: `fields` is a list of `{ "label", "value", "flex" }` (flex sets each one's share of the width). `boxBackground` [#e6e6e6], `labelSize` [9], `valueSize` [13].

### `table`: the hours
- `rows`: `"entry"` [default] is a row per job; `"day"` is a row per day (several jobs share the row).
- `columns`: a list of `{ "field", "label", "width", "align", "group", "bold" }`.
  - `width` is points or `"flex"` (shares what's left; usually one column).
  - Columns side by side with the same `group` get one heading above them (e.g. `"HOURS"` over NORMAL / 1.5 / 2).
  - `field` is one of:

| field | shows |
| --- | --- |
| `day` | Mon 30 |
| `weekday` | MONDAY DATE: with 30 Nov under it (the paper-form style) |
| `date` | 30 Nov |
| `job` | the job (entry rows), or every job that day (day rows) |
| `description` | day rows: each job with its times on its own line, then the break, add-ons and notes |
| `jobHours` | J-2214 3.0 · J-2231 3.0 (each job's hours after the break) |
| `start`, `finish`, `time` | 7:00, 15:30, 7:00 – 15:30 (day rows: earliest start, latest finish) |
| `break` | 30m |
| `hours` | the row's hours (a day's, after the break, when it's one job) |
| `normal` | normal hours (on the day's first row) |
| `overtime` | overtime: **one column, or two (1.5 and 2) when split overtime is on in Settings**. With `"label": ""` the two read `1.5` and `2`. |
| `ot15`, `ot2` | time and a half, double time (always two columns) |
| `addons` | Travel, Meal allowance, Sick / leave |
| `notes` | the day's notes |

- `header`: `"plain"` [muted words over a line], `"band"` (brand colour, white text; a column with `"label": ""` stays white, like a form's corner) or `"dark"`.
- Other options:
  - `grid` [false] puts borders round every cell.
  - `emptyDays` [false] shows days with no hours (as a paper form does).
  - `weekHeadings` [true] adds "Week 1 · 30 Nov – 6 Dec" and "Week 2" on fortnights.
  - `totalRow` [true] adds a total row, with `totalLabel` ["{Period} total"].
  - `minRowHeight` [0] gives rows room to write in.
  - `fontSize` and `zebra` (a colour for every other day) are also optional.

### `totals`: the hours to be paid, grouped
Tinted groups with their totals: **Worked** (normal, overtime or 1.5× / 2×), **Leave** (each kind), **Public holidays** (each one), then **Total to be paid**. Groups with nothing in them are left out; unpaid leave is noted under the total, not in it. `title` [Totals], `days` [true] (a Days column, leave and holidays in day-lengths), `weeks` [true] (a column per week on fortnights), `summary` [true] (a line under it: Normal 38.9 (worked 27.5 + leave 11.4) · Overtime 0.5).

### `jobSummary`: hours per job
`cards` [true] (a card per job with its total) and `matrix` [true] (a job × day grid with day totals), optional `title`. A day's break comes off its first job.

### `signatures`
`labels` [Employee signature, Supervisor signature, Date], 1–4 lines to sign on. Hidden when Settings turns signature lines off.

### `addons`
The add-ons on one line, after `label` [Add-ons: ]. Hidden when there are none or Settings turns notes off.

### `text`, `spacer`, `rule`, `footer`
- `text`: any text: `text`, `size`, `weight`, `color`, `align`.
- `spacer`: `height` in points, or `"fill"` to push everything after it to the bottom of the page (signatures at the foot of a form).
- `rule`: a line: `color`, `thickness`.
- `footer`: pinned to the bottom of every page: `left`, `right` [{page} of {pages}].

## Placeholders

These also work in the Timesheet email's subject and message (Settings › Email Templates).

| placeholder | example |
| --- | --- |
| `{name}`, `{email}` | Sam Taylor, sam@example.com |
| `{firstName}` | Sam |
| `{company}` | the company name in Settings |
| `{period}`, `{Period}`, `{PERIOD}` | week / Week / WEEK (or fortnight) |
| `{periodly}` | WEEKLY or FORTNIGHTLY |
| `{range}` | 30 Nov – 6 Dec |
| `{periodStart}`, `{periodEnd}`, `{periodEndDay}` | 30 Nov 2026, 6 Dec 2026, Sun |
| `{ending}` | w/e 6 Dec 2026 (or: fortnight ending 13 Dec 2026) |
| `{leave}` | 7.6 (leave hours this period, included in `{total}` and `{normal}`; each day's leave is a row of its own) |
| `{holidays}` | 7.6 (public holiday hours this period, included in `{total}` and `{normal}`; each holiday is a row of its own) |
| `{sent}`, `{amended}` | Wed 2 Dec, 3:51 pm (or "not sent yet"); when an admin changed it (or empty) |
| `{total}`, `{normal}`, `{overtime}`, `{ot15}`, `{ot2}` | 40.0h, 39.5h, 0.5h, 0.5h, 0.0h (`{total}` is the hours to be paid: worked, public holidays and paid leave) |
| `{worked}` | 32.4h (worked hours only) |
| `{overtimeDetail}` | 1.5× 0.5 · 2× 0.0 (split overtime) or Tue 0.5 |
| `{days}`, `{jobs}` | 5, 3 |
| `{ref}` | CK-1A2B3C, a short reference for the timesheet |
| `{page}`, `{pages}` | page numbers (footer only) |

## Tips

- Start from a built-in: **Copy** one, **Export** it, change the JSON, **Import** it.
- Fortnights are twice as long: `"rows": "entry"` with `"weekHeadings": true` reads well. For a form with a row per day, use a smaller `minRowHeight` (it runs onto a second page otherwise).
- Keep one column `"flex"` so the table fills the width.
- A layout that no longer passes the checks (after an update) is drawn as Soft instead, so a PDF always goes out.

## For developers

The rules live in `lib/pdf/spec.ts` (zod), the drawing in `lib/pdf/render.tsx` (react-pdf), the data in `lib/pdf/model.ts`, the built-ins in `lib/pdf/builtins.ts`. A new block type means a new entry in the spec, a function in the renderer, and a section here. The JSON Schema is served at `/api/pdf-layouts/schema`.
