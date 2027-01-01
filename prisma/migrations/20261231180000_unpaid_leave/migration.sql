-- Unpaid leave stays on the timesheet but out of the total hours.
ALTER TABLE "LeaveType" ADD COLUMN     "paid" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Day" ADD COLUMN     "leaveUnpaid" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Timesheet" ADD COLUMN     "unpaidMin" INTEGER NOT NULL DEFAULT 0;

-- The built-in Unpaid Leave (even if renamed), and any kind an admin added with "unpaid" in its name.
UPDATE "LeaveType" SET "paid" = false WHERE "id" = 'lt-unpaid' OR "name" ILIKE '%unpaid%';

-- Timesheets that already have some, sent ones included.
UPDATE "Day" d SET "leaveUnpaid" = true FROM "LeaveType" t WHERE d."leaveTypeId" = t."id" AND NOT t."paid" AND d."leaveMin" > 0;
UPDATE "Timesheet" s SET "unpaidMin" = x.m FROM (SELECT "timesheetId", SUM("leaveMin")::int AS m FROM "Day" WHERE "leaveUnpaid" GROUP BY 1) x WHERE x."timesheetId" = s."id";
