-- AlterTable
ALTER TABLE "Entry" ADD COLUMN     "ot2Min" INTEGER;

-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "brandColor" TEXT NOT NULL DEFAULT '#2f86e6',
ADD COLUMN     "companyLogo" BYTEA,
ADD COLUMN     "companyName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "logoType" TEXT,
ADD COLUMN     "otSplit" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "otTier1Min" INTEGER NOT NULL DEFAULT 120,
ADD COLUMN     "pdfJobsPage" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pdfLayoutId" TEXT,
ADD COLUMN     "pdfNotes" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "pdfSignatures" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "sundayDouble" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Timesheet" ADD COLUMN     "ot15Min" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "ot2Min" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "PdfLayout" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "spec" JSONB NOT NULL,
    "builtIn" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PdfLayout_pkey" PRIMARY KEY ("id")
);

