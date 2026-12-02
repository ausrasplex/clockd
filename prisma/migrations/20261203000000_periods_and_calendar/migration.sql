-- Timesheet periods: a week or a fortnight. weekStart becomes periodStart (renamed, so every timesheet is kept),
-- and each timesheet records its length (all existing ones are weeks).
ALTER TABLE "Timesheet" RENAME COLUMN "weekStart" TO "periodStart";
ALTER TABLE "Timesheet" ADD COLUMN "periodDays" INTEGER NOT NULL DEFAULT 7;
ALTER INDEX "Timesheet_weekStart_idx" RENAME TO "Timesheet_periodStart_idx";
ALTER INDEX "Timesheet_userId_weekStart_key" RENAME TO "Timesheet_userId_periodStart_key";

-- Settings: the period, a fortnightly overtime limit, and when timesheets are due (for the calendar link).
ALTER TABLE "Settings" ADD COLUMN "periodDays" INTEGER NOT NULL DEFAULT 7,
ADD COLUMN "periodAnchor" DATE,
ADD COLUMN "otFortnightMin" INTEGER,
ADD COLUMN "dueOffsetDays" INTEGER NOT NULL DEFAULT -2,
ADD COLUMN "dueMinute" INTEGER NOT NULL DEFAULT 900,
ADD COLUMN "remindMin" INTEGER NOT NULL DEFAULT 120;

-- Each person's private calendar link
ALTER TABLE "user" ADD COLUMN "icalToken" TEXT;
CREATE UNIQUE INDEX "user_icalToken_key" ON "user"("icalToken");
