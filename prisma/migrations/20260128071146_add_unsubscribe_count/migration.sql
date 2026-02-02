-- AlterTable
ALTER TABLE "CampaignAnalytics" ADD COLUMN     "unsubscribeCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "CampaignSettings" ADD COLUMN     "fromName" TEXT,
ADD COLUMN     "replyTo" TEXT,
ADD COLUMN     "stopOnClick" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stopOnUnsubscribe" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "SentEmail" ADD COLUMN     "smartMatched" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "CampaignStep" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "stepNumber" INTEGER NOT NULL,
    "subject" TEXT NOT NULL,
    "subjectVariantB" TEXT,
    "body" TEXT NOT NULL,
    "bodyVariantB" TEXT,
    "delayDays" INTEGER NOT NULL DEFAULT 0,
    "delayHours" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampaignStep_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CampaignStep_campaignId_idx" ON "CampaignStep"("campaignId");

-- AddForeignKey
ALTER TABLE "CampaignStep" ADD CONSTRAINT "CampaignStep_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
