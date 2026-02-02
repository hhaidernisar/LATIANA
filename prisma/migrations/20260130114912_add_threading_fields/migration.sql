-- AlterTable
ALTER TABLE "SentEmail" ADD COLUMN     "gmailMessageId" TEXT,
ADD COLUMN     "references" TEXT,
ADD COLUMN     "stepNumber" INTEGER;

-- CreateIndex
CREATE INDEX "SentEmail_threadId_idx" ON "SentEmail"("threadId");

-- CreateIndex
CREATE INDEX "SentEmail_contactId_stepNumber_idx" ON "SentEmail"("contactId", "stepNumber");
