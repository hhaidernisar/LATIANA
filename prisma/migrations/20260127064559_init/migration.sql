-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'MANAGER', 'SDR');

-- CreateTable
CREATE TABLE "ContactList" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "contactCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContactList_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contact" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "firstName" TEXT,
    "lastName" TEXT,
    "company" TEXT,
    "jobTitle" TEXT,
    "phone" TEXT,
    "linkedinUrl" TEXT,
    "website" TEXT,
    "customFields" JSONB,
    "tags" TEXT[],
    "status" TEXT NOT NULL DEFAULT 'active',
    "source" TEXT NOT NULL DEFAULT 'manual',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "assignedTo" TEXT,
    "unsubscribeReason" TEXT,
    "unsubscribedAt" TIMESTAMP(3),

    CONSTRAINT "Contact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContactListMember" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "listId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContactListMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailAccount" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'custom',
    "authType" TEXT NOT NULL DEFAULT 'smtp',
    "smtpHost" TEXT,
    "smtpPort" INTEGER,
    "smtpSecure" BOOLEAN NOT NULL DEFAULT false,
    "smtpUsername" TEXT,
    "smtpPassword" TEXT,
    "imapHost" TEXT,
    "imapPort" INTEGER,
    "imapSecure" BOOLEAN NOT NULL DEFAULT true,
    "imapUsername" TEXT,
    "imapPassword" TEXT,
    "oauthAccessToken" TEXT,
    "oauthRefreshToken" TEXT,
    "oauthExpiresAt" TIMESTAMP(3),
    "dailyLimit" INTEGER NOT NULL DEFAULT 50,
    "sentToday" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isWarming" BOOLEAN NOT NULL DEFAULT false,
    "warmupDayCount" INTEGER NOT NULL DEFAULT 0,
    "connectionStatus" TEXT NOT NULL DEFAULT 'unknown',
    "lastConnectionTest" TIMESTAMP(3),
    "currentlyUsedInCampaignId" TEXT,
    "warmingEmailsSent" INTEGER NOT NULL DEFAULT 0,
    "warmupTargetReply" INTEGER NOT NULL DEFAULT 30,
    "warmupGradualIncrease" INTEGER NOT NULL DEFAULT 1,
    "warmupMaxDaily" INTEGER NOT NULL DEFAULT 30,
    "fromName" TEXT,
    "signature" TEXT,
    "sendRate" INTEGER NOT NULL DEFAULT 1,
    "scheduleData" JSONB,
    "language" TEXT NOT NULL DEFAULT 'en',
    "dateFormat" TEXT NOT NULL DEFAULT 'MM-DD-YYYY',
    "timezone" TEXT NOT NULL DEFAULT 'America/New_York',
    "trackingDomain" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "historyId" TEXT,
    "watchExpiration" BIGINT,
    "lastError" TEXT,
    "maxDailyLimit" INTEGER NOT NULL DEFAULT 50,
    "watchExpiresAt" TIMESTAMP(3),
    "watchResourceId" TEXT,
    "healthScore" INTEGER NOT NULL DEFAULT 100,

    CONSTRAINT "EmailAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailyStats" (
    "id" TEXT NOT NULL,
    "emailAccountId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "openCount" INTEGER NOT NULL DEFAULT 0,
    "clickCount" INTEGER NOT NULL DEFAULT 0,
    "replyCount" INTEGER NOT NULL DEFAULT 0,
    "bounceCount" INTEGER NOT NULL DEFAULT 0,
    "spamCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DailyStats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "approvalStatus" TEXT NOT NULL DEFAULT 'draft',
    "approvedBy" TEXT,
    "consecutiveFailedCount" INTEGER NOT NULL DEFAULT 0,
    "type" TEXT NOT NULL DEFAULT 'linear',

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignNode" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "position" JSONB NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampaignNode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignEdge" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "sourceNodeId" TEXT NOT NULL,
    "targetNodeId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'default',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignEdge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignSequence" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "stepNumber" INTEGER NOT NULL,
    "variantLetter" TEXT NOT NULL DEFAULT 'A',
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "waitDays" INTEGER DEFAULT 0,
    "waitHours" INTEGER DEFAULT 0,
    "waitMinutes" INTEGER DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "clickCount" INTEGER NOT NULL DEFAULT 0,
    "isWinner" BOOLEAN NOT NULL DEFAULT false,
    "openCount" INTEGER NOT NULL DEFAULT 0,
    "replyCount" INTEGER NOT NULL DEFAULT 0,
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "delayUnit" TEXT NOT NULL DEFAULT 'days',

    CONSTRAINT "CampaignSequence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignSettings" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "scheduleTimezone" TEXT NOT NULL DEFAULT 'America/New_York',
    "scheduleStart" TEXT NOT NULL DEFAULT '09:00',
    "scheduleEnd" TEXT NOT NULL DEFAULT '17:00',
    "scheduleDays" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5]::INTEGER[],
    "dailyLimit" INTEGER,
    "stopOnReply" BOOLEAN NOT NULL DEFAULT true,
    "stopOnBounce" BOOLEAN NOT NULL DEFAULT true,
    "trackOpens" BOOLEAN NOT NULL DEFAULT true,
    "trackClicks" BOOLEAN NOT NULL DEFAULT true,
    "autoPauseOnOoo" BOOLEAN NOT NULL DEFAULT true,
    "includeUnsubscribe" BOOLEAN NOT NULL DEFAULT true,
    "useCustomDomain" BOOLEAN NOT NULL DEFAULT false,
    "warmupMode" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "bccEmail" TEXT,
    "ccEmail" TEXT,
    "evergreen" BOOLEAN NOT NULL DEFAULT false,
    "minInterval" INTEGER NOT NULL DEFAULT 60,
    "naturalTiming" BOOLEAN NOT NULL DEFAULT false,
    "oneTimeUnsubscribe" BOOLEAN NOT NULL DEFAULT false,
    "oneTimeUnsubscribeText" TEXT,
    "optimizeDelivery" BOOLEAN NOT NULL DEFAULT false,
    "sendRate" INTEGER NOT NULL DEFAULT 1,
    "minTimeGap" INTEGER NOT NULL DEFAULT 0,
    "oneTimeUnsubscribeButtonText" TEXT,
    "oneTimeUnsubscribeButtonUrl" TEXT,
    "oneTimeUnsubscribeSubtitle" TEXT,
    "oneTimeUnsubscribeTitle" TEXT,
    "optimizeDeliveryFirstOnly" BOOLEAN NOT NULL DEFAULT false,
    "rotatingIps" BOOLEAN NOT NULL DEFAULT false,
    "forwardRepliesTo" TEXT,
    "abConfidenceLevel" DOUBLE PRECISION NOT NULL DEFAULT 0.95,
    "abMinSampleSize" INTEGER NOT NULL DEFAULT 100,
    "abTestingEnabled" BOOLEAN NOT NULL DEFAULT false,
    "abWinnerSelection" TEXT NOT NULL DEFAULT 'manual',
    "abWinningMetric" TEXT NOT NULL DEFAULT 'open_rate',
    "customHolidays" JSONB NOT NULL DEFAULT '[]',
    "holidayRegion" TEXT NOT NULL DEFAULT 'US',
    "rampUpEnabled" BOOLEAN NOT NULL DEFAULT false,
    "rampUpIncrement" INTEGER NOT NULL DEFAULT 10,
    "rampUpMax" INTEGER NOT NULL DEFAULT 50,
    "rampUpStart" INTEGER NOT NULL DEFAULT 10,
    "skipHolidays" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "CampaignSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignAnalytics" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "totalContacts" INTEGER NOT NULL DEFAULT 0,
    "sentCount" INTEGER NOT NULL DEFAULT 0,
    "openCount" INTEGER NOT NULL DEFAULT 0,
    "clickCount" INTEGER NOT NULL DEFAULT 0,
    "replyCount" INTEGER NOT NULL DEFAULT 0,
    "bounceCount" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "totalRevenue" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "CampaignAnalytics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignContactList" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "listId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignContactList_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignEmailAccount" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "emailAccountId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT true,
    "dailyLimit" INTEGER NOT NULL DEFAULT 50,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignEmailAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignContact" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "currentStep" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "lastSentAt" TIMESTAMP(3),
    "nextScheduledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "assignedEmailAccountId" TEXT,
    "emailAccountAssignedAt" TIMESTAMP(3),
    "messageIds" JSONB,
    "variantAssignments" JSONB,
    "currentNodeId" TEXT,
    "repliedAt" TIMESTAMP(3),
    "pauseReason" TEXT,
    "pausedAt" TIMESTAMP(3),
    "resumedAt" TIMESTAMP(3),
    "resumedBy" TEXT,
    "variant" TEXT NOT NULL DEFAULT 'A',

    CONSTRAINT "CampaignContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SentEmail" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT,
    "sequenceId" TEXT,
    "contactId" TEXT,
    "emailAccountId" TEXT NOT NULL,
    "messageId" TEXT,
    "subject" TEXT NOT NULL,
    "variant" TEXT NOT NULL DEFAULT 'A',
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "openedAt" TIMESTAMP(3),
    "clickedAt" TIMESTAMP(3),
    "repliedAt" TIMESTAMP(3),
    "bouncedAt" TIMESTAMP(3),
    "bounceReason" TEXT,
    "trackingId" TEXT,
    "isMachineOpen" BOOLEAN NOT NULL DEFAULT false,
    "type" TEXT NOT NULL DEFAULT 'campaign',
    "userAgent" TEXT,
    "threadId" TEXT,

    CONSTRAINT "SentEmail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignEvent" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "sentEmailId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "metadata" JSONB,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isMachineOpen" BOOLEAN NOT NULL DEFAULT false,
    "userAgent" TEXT,

    CONSTRAINT "CampaignEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailTemplate" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "category" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unibox_conversations" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "lead_id" TEXT,
    "lead_email" TEXT,
    "lead_name" TEXT,
    "lead_company" TEXT,
    "campaign_id" TEXT,
    "sequence_id" TEXT,
    "email_account_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "interest_level" TEXT NOT NULL DEFAULT 'neutral',
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "last_message_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_message_preview" TEXT,
    "last_message_direction" TEXT,
    "unread_count" INTEGER NOT NULL DEFAULT 0,
    "total_messages" INTEGER NOT NULL DEFAULT 0,
    "first_contact_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assigned_to" TEXT,
    "labels" JSONB DEFAULT '[]',
    "custom_fields" JSONB,
    "snoozed_until" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "unibox_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unibox_messages" (
    "id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "email_account_id" TEXT NOT NULL,
    "message_id" TEXT NOT NULL,
    "thread_id" TEXT,
    "in_reply_to" TEXT,
    "references" TEXT[],
    "direction" TEXT NOT NULL,
    "from_email" TEXT NOT NULL,
    "from_name" TEXT,
    "to_emails" JSONB,
    "cc_emails" JSONB,
    "bcc_emails" JSONB,
    "subject" TEXT,
    "body_html" TEXT,
    "body_text" TEXT,
    "body_preview" TEXT,
    "attachments" JSONB DEFAULT '[]',
    "headers" JSONB,
    "status" TEXT NOT NULL DEFAULT 'delivered',
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "is_starred" BOOLEAN NOT NULL DEFAULT false,
    "is_archived" BOOLEAN NOT NULL DEFAULT false,
    "sent_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "opened_at" TIMESTAMP(3),
    "clicked_at" TIMESTAMP(3),
    "open_count" INTEGER NOT NULL DEFAULT 0,
    "click_count" INTEGER NOT NULL DEFAULT 0,
    "links_clicked" JSONB,
    "campaign_step_id" TEXT,
    "sequence_step" INTEGER,
    "ai_sentiment" TEXT,
    "ai_summary" TEXT,
    "ai_suggested_reply" TEXT,
    "scheduled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "analysis_status" TEXT NOT NULL DEFAULT 'pending',

    CONSTRAINT "unibox_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unibox_labels" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "description" TEXT,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "unibox_labels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unibox_conversation_labels" (
    "conversation_id" TEXT NOT NULL,
    "label_id" TEXT NOT NULL,
    "applied_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "applied_by" TEXT,

    CONSTRAINT "unibox_conversation_labels_pkey" PRIMARY KEY ("conversation_id","label_id")
);

-- CreateTable
CREATE TABLE "unibox_filters" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "filters" JSONB,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "is_shared" BOOLEAN NOT NULL DEFAULT false,
    "sort_by" TEXT,
    "sort_order" TEXT DEFAULT 'desc',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "unibox_filters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unibox_sync_state" (
    "id" TEXT NOT NULL,
    "email_account_id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "last_sync_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_history_id" TEXT,
    "last_sync_token" TEXT,
    "last_uid" INTEGER,
    "sync_status" TEXT NOT NULL DEFAULT 'idle',
    "error_message" TEXT,
    "error_count" INTEGER NOT NULL DEFAULT 0,
    "next_sync_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "full_sync_completed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "unibox_sync_state_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unibox_activities" (
    "id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "user_id" TEXT,
    "activity_type" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "unibox_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unibox_notes" (
    "id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "is_private" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "unibox_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unibox_templates" (
    "id" TEXT NOT NULL,
    "workspace_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "subject" TEXT,
    "body_html" TEXT,
    "body_text" TEXT,
    "variables" JSONB DEFAULT '[]',
    "category" TEXT,
    "is_shared" BOOLEAN NOT NULL DEFAULT true,
    "usage_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "unibox_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HunterSession" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Unnamed Session',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "urls" TEXT[],
    "processedUrls" TEXT[],
    "failedUrls" TEXT[],
    "totalUrls" INTEGER NOT NULL DEFAULT 0,
    "processedCount" INTEGER NOT NULL DEFAULT 0,
    "failedCount" INTEGER NOT NULL DEFAULT 0,
    "emailsFound" INTEGER NOT NULL DEFAULT 0,
    "executivesFound" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "HunterSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HunterResult" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "firstName" TEXT,
    "lastName" TEXT,
    "position" TEXT,
    "seniority" TEXT,
    "department" TEXT,
    "confidence" INTEGER,
    "phone" TEXT,
    "linkedin" TEXT,
    "twitter" TEXT,
    "isExecutive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HunterResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HunterTemplate" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "domains" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HunterTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HunterApiKey" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "hasError" BOOLEAN NOT NULL DEFAULT false,
    "markedBadAt" TIMESTAMP(3),
    "requestCount" INTEGER NOT NULL DEFAULT 0,
    "successCount" INTEGER NOT NULL DEFAULT 0,
    "errorCount" INTEGER NOT NULL DEFAULT 0,
    "remaining" INTEGER,
    "lastUsed" TIMESTAMP(3),
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HunterApiKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Integration" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "apiKey" TEXT,
    "config" JSONB,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,

    CONSTRAINT "Integration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "emailVerified" TIMESTAMP(3),
    "image" TEXT,
    "password" TEXT,
    "workspaceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'SDR',

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Workspace" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "domain" TEXT,
    "logo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Workspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkspaceMember" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'SDR',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkspaceMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerificationToken" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL
);

-- CreateTable
CREATE TABLE "user_settings" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliverabilityCheck" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "record" TEXT,
    "details" TEXT,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliverabilityCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BlacklistMonitor" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "blacklist" TEXT NOT NULL,
    "isListed" BOOLEAN NOT NULL DEFAULT false,
    "details" TEXT,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BlacklistMonitor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Conversion" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "emailAccountId" TEXT,
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "convertedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Conversion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcessingLock" (
    "id" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "workerId" TEXT NOT NULL,
    "lockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcessingLock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GlobalBlacklist" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "domain" TEXT,
    "reason" TEXT,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "workspaceId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GlobalBlacklist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BlocklistSyncConfig" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "remoteUrl" TEXT,
    "syncFrequency" TEXT NOT NULL DEFAULT 'daily',
    "lastSyncAt" TIMESTAMP(3),
    "lastSyncStatus" TEXT,
    "lastSyncCount" INTEGER,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BlocklistSyncConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExclusionDomain" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExclusionDomain_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ContactList_workspaceId_idx" ON "ContactList"("workspaceId");

-- CreateIndex
CREATE INDEX "Contact_workspaceId_idx" ON "Contact"("workspaceId");

-- CreateIndex
CREATE INDEX "Contact_email_idx" ON "Contact"("email");

-- CreateIndex
CREATE INDEX "Contact_status_idx" ON "Contact"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Contact_workspaceId_email_key" ON "Contact"("workspaceId", "email");

-- CreateIndex
CREATE INDEX "ContactListMember_contactId_idx" ON "ContactListMember"("contactId");

-- CreateIndex
CREATE INDEX "ContactListMember_listId_idx" ON "ContactListMember"("listId");

-- CreateIndex
CREATE UNIQUE INDEX "ContactListMember_contactId_listId_key" ON "ContactListMember"("contactId", "listId");

-- CreateIndex
CREATE UNIQUE INDEX "EmailAccount_currentlyUsedInCampaignId_key" ON "EmailAccount"("currentlyUsedInCampaignId");

-- CreateIndex
CREATE INDEX "EmailAccount_workspaceId_idx" ON "EmailAccount"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "EmailAccount_workspaceId_email_key" ON "EmailAccount"("workspaceId", "email");

-- CreateIndex
CREATE INDEX "DailyStats_date_idx" ON "DailyStats"("date");

-- CreateIndex
CREATE UNIQUE INDEX "DailyStats_emailAccountId_date_key" ON "DailyStats"("emailAccountId", "date");

-- CreateIndex
CREATE INDEX "Campaign_workspaceId_idx" ON "Campaign"("workspaceId");

-- CreateIndex
CREATE INDEX "Campaign_status_idx" ON "Campaign"("status");

-- CreateIndex
CREATE INDEX "CampaignNode_campaignId_idx" ON "CampaignNode"("campaignId");

-- CreateIndex
CREATE INDEX "CampaignEdge_campaignId_idx" ON "CampaignEdge"("campaignId");

-- CreateIndex
CREATE INDEX "CampaignEdge_sourceNodeId_idx" ON "CampaignEdge"("sourceNodeId");

-- CreateIndex
CREATE INDEX "CampaignEdge_targetNodeId_idx" ON "CampaignEdge"("targetNodeId");

-- CreateIndex
CREATE INDEX "CampaignSequence_campaignId_stepNumber_idx" ON "CampaignSequence"("campaignId", "stepNumber");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignSettings_campaignId_key" ON "CampaignSettings"("campaignId");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignAnalytics_campaignId_key" ON "CampaignAnalytics"("campaignId");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignContactList_campaignId_listId_key" ON "CampaignContactList"("campaignId", "listId");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignEmailAccount_campaignId_emailAccountId_key" ON "CampaignEmailAccount"("campaignId", "emailAccountId");

-- CreateIndex
CREATE INDEX "CampaignContact_campaignId_idx" ON "CampaignContact"("campaignId");

-- CreateIndex
CREATE INDEX "CampaignContact_contactId_idx" ON "CampaignContact"("contactId");

-- CreateIndex
CREATE INDEX "CampaignContact_status_idx" ON "CampaignContact"("status");

-- CreateIndex
CREATE INDEX "CampaignContact_nextScheduledAt_idx" ON "CampaignContact"("nextScheduledAt");

-- CreateIndex
CREATE INDEX "CampaignContact_campaignId_status_nextScheduledAt_idx" ON "CampaignContact"("campaignId", "status", "nextScheduledAt");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignContact_campaignId_contactId_key" ON "CampaignContact"("campaignId", "contactId");

-- CreateIndex
CREATE UNIQUE INDEX "SentEmail_trackingId_key" ON "SentEmail"("trackingId");

-- CreateIndex
CREATE INDEX "SentEmail_campaignId_idx" ON "SentEmail"("campaignId");

-- CreateIndex
CREATE INDEX "SentEmail_messageId_idx" ON "SentEmail"("messageId");

-- CreateIndex
CREATE INDEX "SentEmail_sentAt_idx" ON "SentEmail"("sentAt");

-- CreateIndex
CREATE INDEX "SentEmail_emailAccountId_sentAt_idx" ON "SentEmail"("emailAccountId", "sentAt");

-- CreateIndex
CREATE INDEX "SentEmail_contactId_idx" ON "SentEmail"("contactId");

-- CreateIndex
CREATE INDEX "CampaignEvent_campaignId_timestamp_idx" ON "CampaignEvent"("campaignId", "timestamp");

-- CreateIndex
CREATE INDEX "CampaignEvent_contactId_idx" ON "CampaignEvent"("contactId");

-- CreateIndex
CREATE INDEX "CampaignEvent_sentEmailId_idx" ON "CampaignEvent"("sentEmailId");

-- CreateIndex
CREATE INDEX "CampaignEvent_eventType_idx" ON "CampaignEvent"("eventType");

-- CreateIndex
CREATE INDEX "EmailTemplate_workspaceId_idx" ON "EmailTemplate"("workspaceId");

-- CreateIndex
CREATE INDEX "unibox_conversations_workspace_id_idx" ON "unibox_conversations"("workspace_id");

-- CreateIndex
CREATE INDEX "unibox_conversations_lead_email_idx" ON "unibox_conversations"("lead_email");

-- CreateIndex
CREATE INDEX "unibox_conversations_campaign_id_idx" ON "unibox_conversations"("campaign_id");

-- CreateIndex
CREATE INDEX "unibox_conversations_status_idx" ON "unibox_conversations"("status");

-- CreateIndex
CREATE INDEX "unibox_conversations_last_message_at_idx" ON "unibox_conversations"("last_message_at");

-- CreateIndex
CREATE INDEX "unibox_conversations_assigned_to_idx" ON "unibox_conversations"("assigned_to");

-- CreateIndex
CREATE INDEX "unibox_conversations_email_account_id_idx" ON "unibox_conversations"("email_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "unibox_messages_message_id_key" ON "unibox_messages"("message_id");

-- CreateIndex
CREATE INDEX "unibox_messages_conversation_id_idx" ON "unibox_messages"("conversation_id");

-- CreateIndex
CREATE INDEX "unibox_messages_conversation_id_sent_at_idx" ON "unibox_messages"("conversation_id", "sent_at");

-- CreateIndex
CREATE INDEX "unibox_messages_workspace_id_idx" ON "unibox_messages"("workspace_id");

-- CreateIndex
CREATE INDEX "unibox_messages_message_id_idx" ON "unibox_messages"("message_id");

-- CreateIndex
CREATE INDEX "unibox_messages_thread_id_idx" ON "unibox_messages"("thread_id");

-- CreateIndex
CREATE INDEX "unibox_messages_direction_idx" ON "unibox_messages"("direction");

-- CreateIndex
CREATE INDEX "unibox_messages_sent_at_idx" ON "unibox_messages"("sent_at");

-- CreateIndex
CREATE INDEX "unibox_messages_status_idx" ON "unibox_messages"("status");

-- CreateIndex
CREATE INDEX "unibox_messages_scheduled_at_idx" ON "unibox_messages"("scheduled_at");

-- CreateIndex
CREATE UNIQUE INDEX "unibox_labels_workspace_id_name_key" ON "unibox_labels"("workspace_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "unibox_sync_state_email_account_id_key" ON "unibox_sync_state"("email_account_id");

-- CreateIndex
CREATE INDEX "unibox_activities_conversation_id_created_at_idx" ON "unibox_activities"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "HunterSession_workspaceId_idx" ON "HunterSession"("workspaceId");

-- CreateIndex
CREATE INDEX "HunterResult_sessionId_idx" ON "HunterResult"("sessionId");

-- CreateIndex
CREATE INDEX "HunterResult_email_idx" ON "HunterResult"("email");

-- CreateIndex
CREATE INDEX "HunterTemplate_workspaceId_idx" ON "HunterTemplate"("workspaceId");

-- CreateIndex
CREATE INDEX "HunterApiKey_workspaceId_idx" ON "HunterApiKey"("workspaceId");

-- CreateIndex
CREATE INDEX "Integration_workspaceId_idx" ON "Integration"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "Integration_workspaceId_slug_key" ON "Integration"("workspaceId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "WorkspaceMember_userId_idx" ON "WorkspaceMember"("userId");

-- CreateIndex
CREATE INDEX "WorkspaceMember_workspaceId_idx" ON "WorkspaceMember"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkspaceMember_workspaceId_userId_key" ON "WorkspaceMember"("workspaceId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Account_provider_providerAccountId_key" ON "Account"("provider", "providerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "Session"("sessionToken");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_token_key" ON "VerificationToken"("token");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_identifier_token_key" ON "VerificationToken"("identifier", "token");

-- CreateIndex
CREATE UNIQUE INDEX "user_settings_user_id_key" ON "user_settings"("user_id");

-- CreateIndex
CREATE INDEX "user_settings_user_id_idx" ON "user_settings"("user_id");

-- CreateIndex
CREATE INDEX "ActivityLog_workspaceId_idx" ON "ActivityLog"("workspaceId");

-- CreateIndex
CREATE INDEX "ActivityLog_userId_idx" ON "ActivityLog"("userId");

-- CreateIndex
CREATE INDEX "ActivityLog_action_idx" ON "ActivityLog"("action");

-- CreateIndex
CREATE INDEX "ActivityLog_createdAt_idx" ON "ActivityLog"("createdAt");

-- CreateIndex
CREATE INDEX "ActivityLog_workspaceId_createdAt_idx" ON "ActivityLog"("workspaceId", "createdAt");

-- CreateIndex
CREATE INDEX "DeliverabilityCheck_workspaceId_idx" ON "DeliverabilityCheck"("workspaceId");

-- CreateIndex
CREATE INDEX "DeliverabilityCheck_domain_idx" ON "DeliverabilityCheck"("domain");

-- CreateIndex
CREATE INDEX "BlacklistMonitor_workspaceId_idx" ON "BlacklistMonitor"("workspaceId");

-- CreateIndex
CREATE INDEX "BlacklistMonitor_domain_idx" ON "BlacklistMonitor"("domain");

-- CreateIndex
CREATE INDEX "Conversion_campaignId_idx" ON "Conversion"("campaignId");

-- CreateIndex
CREATE INDEX "Conversion_contactId_idx" ON "Conversion"("contactId");

-- CreateIndex
CREATE INDEX "Conversion_convertedAt_idx" ON "Conversion"("convertedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProcessingLock_resourceId_key" ON "ProcessingLock"("resourceId");

-- CreateIndex
CREATE INDEX "ProcessingLock_expiresAt_idx" ON "ProcessingLock"("expiresAt");

-- CreateIndex
CREATE INDEX "GlobalBlacklist_workspaceId_idx" ON "GlobalBlacklist"("workspaceId");

-- CreateIndex
CREATE INDEX "GlobalBlacklist_domain_idx" ON "GlobalBlacklist"("domain");

-- CreateIndex
CREATE INDEX "GlobalBlacklist_email_idx" ON "GlobalBlacklist"("email");

-- CreateIndex
CREATE UNIQUE INDEX "GlobalBlacklist_email_workspaceId_key" ON "GlobalBlacklist"("email", "workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "BlocklistSyncConfig_workspaceId_key" ON "BlocklistSyncConfig"("workspaceId");

-- CreateIndex
CREATE INDEX "ExclusionDomain_workspaceId_idx" ON "ExclusionDomain"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "ExclusionDomain_workspaceId_domain_key" ON "ExclusionDomain"("workspaceId", "domain");

-- AddForeignKey
ALTER TABLE "Contact" ADD CONSTRAINT "Contact_assignedTo_fkey" FOREIGN KEY ("assignedTo") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactListMember" ADD CONSTRAINT "ContactListMember_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContactListMember" ADD CONSTRAINT "ContactListMember_listId_fkey" FOREIGN KEY ("listId") REFERENCES "ContactList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailyStats" ADD CONSTRAINT "DailyStats_emailAccountId_fkey" FOREIGN KEY ("emailAccountId") REFERENCES "EmailAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignNode" ADD CONSTRAINT "CampaignNode_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignEdge" ADD CONSTRAINT "CampaignEdge_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignEdge" ADD CONSTRAINT "CampaignEdge_sourceNodeId_fkey" FOREIGN KEY ("sourceNodeId") REFERENCES "CampaignNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignEdge" ADD CONSTRAINT "CampaignEdge_targetNodeId_fkey" FOREIGN KEY ("targetNodeId") REFERENCES "CampaignNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignSequence" ADD CONSTRAINT "CampaignSequence_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignSettings" ADD CONSTRAINT "CampaignSettings_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignAnalytics" ADD CONSTRAINT "CampaignAnalytics_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignContactList" ADD CONSTRAINT "CampaignContactList_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignContactList" ADD CONSTRAINT "CampaignContactList_listId_fkey" FOREIGN KEY ("listId") REFERENCES "ContactList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignEmailAccount" ADD CONSTRAINT "CampaignEmailAccount_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignEmailAccount" ADD CONSTRAINT "CampaignEmailAccount_emailAccountId_fkey" FOREIGN KEY ("emailAccountId") REFERENCES "EmailAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignContact" ADD CONSTRAINT "CampaignContact_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignContact" ADD CONSTRAINT "CampaignContact_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SentEmail" ADD CONSTRAINT "SentEmail_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SentEmail" ADD CONSTRAINT "SentEmail_emailAccountId_fkey" FOREIGN KEY ("emailAccountId") REFERENCES "EmailAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SentEmail" ADD CONSTRAINT "SentEmail_sequenceId_fkey" FOREIGN KEY ("sequenceId") REFERENCES "CampaignSequence"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignEvent" ADD CONSTRAINT "CampaignEvent_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignEvent" ADD CONSTRAINT "CampaignEvent_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignEvent" ADD CONSTRAINT "CampaignEvent_sentEmailId_fkey" FOREIGN KEY ("sentEmailId") REFERENCES "SentEmail"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unibox_conversations" ADD CONSTRAINT "unibox_conversations_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "Campaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unibox_conversations" ADD CONSTRAINT "unibox_conversations_email_account_id_fkey" FOREIGN KEY ("email_account_id") REFERENCES "EmailAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unibox_conversations" ADD CONSTRAINT "unibox_conversations_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unibox_messages" ADD CONSTRAINT "unibox_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "unibox_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unibox_messages" ADD CONSTRAINT "unibox_messages_email_account_id_fkey" FOREIGN KEY ("email_account_id") REFERENCES "EmailAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unibox_conversation_labels" ADD CONSTRAINT "unibox_conversation_labels_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "unibox_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unibox_conversation_labels" ADD CONSTRAINT "unibox_conversation_labels_label_id_fkey" FOREIGN KEY ("label_id") REFERENCES "unibox_labels"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unibox_sync_state" ADD CONSTRAINT "unibox_sync_state_email_account_id_fkey" FOREIGN KEY ("email_account_id") REFERENCES "EmailAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unibox_activities" ADD CONSTRAINT "unibox_activities_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "unibox_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unibox_notes" ADD CONSTRAINT "unibox_notes_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "unibox_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HunterResult" ADD CONSTRAINT "HunterResult_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "HunterSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Integration" ADD CONSTRAINT "Integration_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkspaceMember" ADD CONSTRAINT "WorkspaceMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkspaceMember" ADD CONSTRAINT "WorkspaceMember_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversion" ADD CONSTRAINT "Conversion_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversion" ADD CONSTRAINT "Conversion_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversion" ADD CONSTRAINT "Conversion_emailAccountId_fkey" FOREIGN KEY ("emailAccountId") REFERENCES "EmailAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
