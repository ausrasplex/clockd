-- AlterTable
ALTER TABLE "Day" ADD COLUMN     "holidayMin" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "holidayName" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "holidayState" TEXT NOT NULL DEFAULT 'VIC',
ADD COLUMN     "holidaySyncAt" TIMESTAMP(3),
ADD COLUMN     "holidaySyncNote" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "holidaysBuiltin" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "holidaysOn" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Timesheet" ADD COLUMN     "holidayMin" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "state" TEXT;

-- CreateTable
CREATE TABLE "PublicHoliday" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "states" TEXT[],
    "fullDay" BOOLEAN NOT NULL DEFAULT true,
    "origin" TEXT NOT NULL DEFAULT 'manual',
    "sourceId" TEXT,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PublicHoliday_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HolidaySource" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "states" TEXT[],
    "syncAt" TIMESTAMP(3),
    "syncNote" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HolidaySource_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PublicHoliday_date_idx" ON "PublicHoliday"("date");

-- CreateIndex
CREATE UNIQUE INDEX "PublicHoliday_date_name_key" ON "PublicHoliday"("date", "name");

-- AddForeignKey
ALTER TABLE "PublicHoliday" ADD CONSTRAINT "PublicHoliday_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "HolidaySource"("id") ON DELETE SET NULL ON UPDATE CASCADE;

