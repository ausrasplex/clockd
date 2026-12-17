-- AlterTable
ALTER TABLE "Settings" ADD COLUMN     "leaveTo" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "leaveCc" TEXT NOT NULL DEFAULT '';
