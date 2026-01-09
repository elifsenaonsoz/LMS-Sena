-- AlterTable
ALTER TABLE "CourseContentItem" ADD COLUMN     "access_group" TEXT;

-- AlterTable
ALTER TABLE "Enrollment" ADD COLUMN     "group_name" TEXT;

-- CreateTable
CREATE TABLE "ContentItemUnlock" (
    "id" SERIAL NOT NULL,
    "itemId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContentItemUnlock_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ContentItemUnlock_itemId_idx" ON "ContentItemUnlock"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "ContentItemUnlock_itemId_userId_key" ON "ContentItemUnlock"("itemId", "userId");

-- AddForeignKey
ALTER TABLE "ContentItemUnlock" ADD CONSTRAINT "ContentItemUnlock_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "CourseContentItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentItemUnlock" ADD CONSTRAINT "ContentItemUnlock_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
