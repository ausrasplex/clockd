-- CreateEnum
CREATE TYPE "WorkwearStatus" AS ENUM ('REQUESTED', 'ORDERED', 'GIVEN', 'DECLINED', 'CANCELLED');

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "sizes" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "sizesAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "WorkwearItem" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "sizeKind" TEXT NOT NULL DEFAULT 'none',
    "sizes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "maxQty" INTEGER NOT NULL DEFAULT 5,
    "photo" BYTEA,
    "photoAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkwearItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkwearRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "itemId" TEXT,
    "item" TEXT NOT NULL,
    "size" TEXT NOT NULL DEFAULT '',
    "qty" INTEGER NOT NULL DEFAULT 1,
    "note" TEXT NOT NULL DEFAULT '',
    "status" "WorkwearStatus" NOT NULL DEFAULT 'REQUESTED',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decisionNote" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkwearRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WorkwearRequest_userId_status_idx" ON "WorkwearRequest"("userId", "status");

-- CreateIndex
CREATE INDEX "WorkwearRequest_status_idx" ON "WorkwearRequest"("status");

-- AddForeignKey
ALTER TABLE "WorkwearRequest" ADD CONSTRAINT "WorkwearRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkwearRequest" ADD CONSTRAINT "WorkwearRequest_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkwearRequest" ADD CONSTRAINT "WorkwearRequest_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "WorkwearItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
