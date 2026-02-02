/**
 * CampaignService - Core campaign processing business logic
 * Extracted from monolithic route handlers for clean architecture
 */

import { prisma } from '@/lib/db';
import { QueueService } from '@/lib/services/queue/QueueService';
import { sendEmail } from '@/lib/email';
import { verifyEmail } from '@/lib/verification';
import moment from 'moment-timezone';
import crypto from 'crypto';
import { ActivityService } from '@/lib/services/activity/ActivityService';

const DEBUG = process.env.DEBUG === 'true';

// Types
import { CampaignSettings as PrismaCampaignSettings } from '@prisma/client';

export interface ProcessResult {
    contactEmail: string;
    success: boolean;
    step?: number;
    variant?: string;
    error?: string;
    skipped?: boolean;
}

// Re-export Prisma type to keep imports clean
export type CampaignSettings = PrismaCampaignSettings;

// Custom Errors
export class CampaignNotFoundError extends Error {
    constructor(campaignId: string) {
        super(`Campaign not found: ${campaignId}`);
        this.name = 'CampaignNotFoundError';
    }
}

export class DailyLimitReachedError extends Error {
    constructor(accountEmail: string, limit: number) {
        super(`Daily limit reached for ${accountEmail}: ${limit}`);
        this.name = 'DailyLimitReachedError';
    }
}

export class NoEmailAccountError extends Error {
    constructor() {
        super('No email account configured for campaign');
        this.name = 'NoEmailAccountError';
    }
}

/**
 * Main Campaign Service Class
 */
export class CampaignService {
    private campaignId: string;

    constructor(campaignId: string) {
        this.campaignId = campaignId;
    }

    /**
     * Load campaign with all required relations
     */
    async loadCampaign() {
        const campaign = await prisma.campaign.findUnique({
            where: { id: this.campaignId },
            include: {
                settings: true,
                emailAccounts: { include: { emailAccount: true } },
                sequences: { orderBy: { stepNumber: 'asc' } }
            }
        });

        if (!campaign) {
            throw new CampaignNotFoundError(this.campaignId);
        }

        return campaign;
    }

    /**
     * Get contacts ready to be processed
     */
    async getReadyContacts(limit: number = 1) {
        const now = new Date();
        return prisma.campaignContact.findMany({
            where: {
                campaignId: this.campaignId,
                status: { in: ['pending', 'active'] },
                campaign: {
                    approvalStatus: 'approved'
                },
                OR: [
                    { nextScheduledAt: null },
                    { nextScheduledAt: { lte: now } }
                ]
            },
            include: { contact: true },
            take: limit,
            orderBy: { nextScheduledAt: 'asc' }
        });
    }

    /**
     * Batch fetch sent counts per account (eliminates N+1)
     */
    async getSentTodayCounts(accountIds: string[]): Promise<Map<string, number>> {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const counts = await prisma.sentEmail.groupBy({
            by: ['emailAccountId'],
            where: {
                emailAccountId: { in: accountIds },
                sentAt: { gte: today }
            },
            _count: { id: true }
        });

        const map = new Map<string, number>();
        counts.forEach(c => map.set(c.emailAccountId, c._count.id));
        return map;
    }

    /**
     * Get last sent time per account for rate limiting
     */
    async getLastSentTimes(accountIds: string[]): Promise<Map<string, Date>> {
        const results = await prisma.sentEmail.findMany({
            where: { emailAccountId: { in: accountIds } },
            orderBy: { sentAt: 'desc' },
            distinct: ['emailAccountId'],
            select: { emailAccountId: true, sentAt: true }
        });

        const map = new Map<string, Date>();
        results.forEach(r => map.set(r.emailAccountId, r.sentAt));
        return map;
    }

    /**
     * Check if account limit needs reset (Self-Healing)
     */
    async checkAndResetDailyLimits(emailAccounts: any[]) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        for (const ea of emailAccounts) {
            const account = ea.emailAccount;
            const lastSent = await prisma.sentEmail.findFirst({
                where: { emailAccountId: account.id },
                orderBy: { sentAt: 'desc' }
            });

            // If last email was before today, but we still have sentToday > 0 
            // OR if sentToday is high but no emails sent today
            if (account.sentToday > 0) {
                const actualSentToday = await prisma.sentEmail.count({
                    where: {
                        emailAccountId: account.id,
                        sentAt: { gte: today }
                    }
                });

                if (actualSentToday !== account.sentToday) {
                    console.log(`[CampaignService] Self-healing: Resetting limit for ${account.email} (DB: ${account.sentToday}, Actual: ${actualSentToday})`);
                    await prisma.emailAccount.update({
                        where: { id: account.id },
                        data: { sentToday: actualSentToday }
                    });
                    // Update the local object so processing continues correctly
                    account.sentToday = actualSentToday;
                }
            }
        }
    }

    /**
     * Check if within sending window
     */
    isWithinSendingWindow(settings: CampaignSettings): boolean {
        const timezone = settings.scheduleTimezone || 'America/New_York';
        const nowInTz = moment().tz(timezone);
        const dayOfWeek = nowInTz.day();
        // 0=Sun, 6=Sat. 
        // settings.scheduleDays is likely 1-7 or 0-6? Standard is 0-6.
        // Assuming settings.scheduleDays contains 0-6.
        const allowedDays = settings.scheduleDays || [1, 2, 3, 4, 5];

        if (!allowedDays.includes(dayOfWeek)) return false;

        const [startH, startM] = (settings.scheduleStart || '09:00').split(':').map(Number);
        const [endH, endM] = (settings.scheduleEnd || '17:00').split(':').map(Number);

        const currentMinutes = nowInTz.hour() * 60 + nowInTz.minute();
        const startMinutes = startH * 60 + startM;
        const endMinutes = endH * 60 + endM;

        return currentMinutes >= startMinutes && currentMinutes < endMinutes;
    }

    /**
     * Calculate NEXT valid sending time based on schedule
     */
    getNextSendingTime(settings: CampaignSettings, fromDate: Date = new Date()): Date {
        const timezone = settings.scheduleTimezone || 'America/New_York';
        let current = moment(fromDate).tz(timezone);

        const [startH, startM] = (settings.scheduleStart || '09:00').split(':').map(Number);
        const [endH, endM] = (settings.scheduleEnd || '17:00').split(':').map(Number);
        const allowedDays = settings.scheduleDays || [1, 2, 3, 4, 5]; // 0=Sun, 6=Sat

        // Max lookahead 14 days
        for (let i = 0; i < 14; i++) {
            const dayOfWeek = current.day();
            const startMinutes = startH * 60 + startM;
            const endMinutes = endH * 60 + endM;
            const currentMinutes = current.hour() * 60 + current.minute();

            // Check if today is allowed
            if (allowedDays.includes(dayOfWeek)) {
                // If we are before the window starts today, target Start Time today
                if (currentMinutes < startMinutes) {
                    current.hour(startH).minute(startM).second(0).millisecond(0);
                    return current.toDate();
                }

                // If we are INSIDE the window, return Now (ready immediately)
                // But if 'fromDate' was exactly now, we might want to allow it.
                // If this is for scheduling *future* steps, we usually add interval first.
                // Assuming this function returns strict valid time.
                if (currentMinutes >= startMinutes && currentMinutes < endMinutes) {
                    return current.toDate();
                }
            }

            // If we missed the window or day is not allowed, move to Start Time of TOMORROW
            current.add(1, 'days').hour(startH).minute(startM).second(0).millisecond(0);
        }

        return fromDate; // Fallback
    }

    /**
     * Calculate interval between sends
     */
    calculateInterval(settings: CampaignSettings, dailyLimit: number): number {
        const [startH, startM] = (settings.scheduleStart || '09:00').split(':').map(Number);
        const [endH, endM] = (settings.scheduleEnd || '17:00').split(':').map(Number);
        const workingMinutes = (endH * 60 + endM) - (startH * 60 + startM);
        return Math.max(settings.minTimeGap || 5, Math.floor(workingMinutes / dailyLimit));
    }

    /**
     * Schedule contacts with staggered times
     */
    async scheduleContacts(contactIds: string[], intervalMinutes: number) {
        const campaign = await this.loadCampaign(); // Ensure we have settings
        const settings = campaign.settings as unknown as CampaignSettings;

        // Start scheduling from "Next Valid Window" instead of just "Now"
        let baseTime = new Date();
        // Add interval first? usually we want to start sending ASAP if allowed.
        // But if we are in "processing" loop, we might want next slot.
        // For "scheduling remainder", we start from now.

        let scheduleTime = this.getNextSendingTime(settings, new Date(Date.now() + intervalMinutes * 60 * 1000));

        for (const id of contactIds) {
            await prisma.campaignContact.update({
                where: { id },
                data: { nextScheduledAt: scheduleTime }
            });

            // Increment base time
            const nextSlot = new Date(scheduleTime.getTime() + intervalMinutes * 60 * 1000);

            // Re-validate that next slot is inside window
            scheduleTime = this.getNextSendingTime(settings, nextSlot);
        }

        if (DEBUG) console.log(`[CampaignService] Scheduled ${contactIds.length} contacts`);
    }

    /**
     * Update campaign progress
     */
    async updateProgress() {
        try {
            await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'}/api/campaigns/${this.campaignId}/calculate-progress`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });
        } catch (error) {
            console.error('[CampaignService] Progress update failed:', error);
        }
    }

    /**
     * Record sent email and update analytics
     */
    async recordSentEmail(data: {
        sequenceId: string;
        contactId: string;
        emailAccountId: string;
        messageId: string | null;
        trackingId: string;
        subject: string;
        variant: string;
    }) {
        await prisma.$transaction([
            prisma.sentEmail.create({
                data: {
                    campaignId: this.campaignId,
                    sequenceId: data.sequenceId,
                    contactId: data.contactId,
                    emailAccountId: data.emailAccountId,
                    messageId: data.messageId,
                    trackingId: data.trackingId,
                    subject: data.subject,
                    variant: data.variant,
                    sentAt: new Date()
                }
            }),
            prisma.campaignAnalytics.upsert({
                where: { campaignId: this.campaignId },
                create: { campaignId: this.campaignId, sentCount: 1, totalContacts: 0 },
                update: { sentCount: { increment: 1 } }
            })
        ]);
    }

    /**
     * Approve a campaign (Manager/Admin only)
     */
    async approveCampaign(approverId: string) {
        await prisma.$transaction([
            prisma.campaign.update({
                where: { id: this.campaignId },
                data: {
                    approvalStatus: 'approved',
                    approvedBy: approverId,
                    status: 'active'
                }
            })
        ]);

        await ActivityService.logActivity({
            workspaceId: (await this.loadCampaign()).workspaceId,
            userId: approverId,
            action: 'CAMPAIGN_APPROVED',
            entityType: 'CAMPAIGN',
            entityId: this.campaignId,
            metadata: { campaignId: this.campaignId }
        });

        if (DEBUG) console.log(`[CampaignService] Campaign ${this.campaignId} approved by ${approverId}`);
    }

    /**
     * Reject a campaign
     */
    /**
     * Reject a campaign
     */
    async rejectCampaign(rejectorId: string, reason: string) {
        await prisma.campaign.update({
            where: { id: this.campaignId },
            data: {
                approvalStatus: 'rejected',
                status: 'draft' // Revert to draft
            }
        });

        await ActivityService.logActivity({
            workspaceId: (await this.loadCampaign()).workspaceId,
            userId: rejectorId,
            action: 'CAMPAIGN_REJECTED',
            entityType: 'CAMPAIGN',
            entityId: this.campaignId,
            metadata: { reason }
        });
    }

    /**
     * Create a new campaign
     */
    static async createCampaign(workspaceId: string, data: any) {

        // Default values for SDR vs Admin logic moved here if needed, 
        // but for now we take the data as is from the controller validation

        const campaign = await prisma.campaign.create({
            data: {
                workspaceId,
                name: data.name,
                status: 'draft',
                approvalStatus: data.approvalStatus || 'draft',
                settings: {
                    create: {
                        scheduleTimezone: data.scheduleTimezone || 'America/New_York',
                        scheduleStart: data.scheduleStart || '09:00',
                        scheduleEnd: data.scheduleEnd || '17:00',
                        scheduleDays: data.scheduleDays || [1, 2, 3, 4, 5],
                        dailyLimit: data.dailyLimit || null,
                        stopOnReply: data.stopOnReply !== false,
                        stopOnBounce: data.stopOnBounce !== false,
                        trackOpens: data.trackOpens !== false,
                        trackClicks: data.trackClicks !== false,
                    }
                },
                analytics: {
                    create: {}
                }
            }
        });

        // Sequences
        if (data.steps && data.steps.length > 0) {
            await prisma.campaignSequence.createMany({
                data: data.steps.map((step: any, index: number) => ({
                    campaignId: campaign.id,
                    stepNumber: index + 1,
                    variantLetter: 'A',
                    subject: step.subject || '',
                    body: step.body || '',
                    waitDays: Number(step.waitDays || 0),
                    waitHours: Number(step.waitHours || 0),
                    waitMinutes: Number(step.waitMinutes || 0),
                    isActive: true,
                }))
            });
        }

        // Contact Lists
        if (data.contactListIds && data.contactListIds.length > 0) {
            await prisma.campaignContactList.createMany({
                data: data.contactListIds.map((listId: string) => ({
                    campaignId: campaign.id,
                    listId
                }))
            });

            // Copy contacts from lists to campaign (Chunked)
            await this.syncContactsFromLists(campaign.id, data.contactListIds);
        }

        // Email Accounts
        if (data.emailAccountIds && data.emailAccountIds.length > 0) {
            await prisma.campaignEmailAccount.createMany({
                data: data.emailAccountIds.map((emailAccountId: string) => ({
                    campaignId: campaign.id,
                    emailAccountId
                }))
            });
        }

        return campaign;
    }



    /**
     * Update existing campaign
     */
    static async updateCampaign(campaignId: string, data: any) {
        const { contactListIds, emailAccountIds, steps, ...updates } = data;

        // [NEW] Handle Pause/Resume Queue Logic
        if (updates.status === 'paused') {
            await QueueService.pauseCampaign(campaignId);
        } else if (updates.status === 'active' || updates.status === 'pending') {
            await QueueService.resumeCampaign(campaignId);
        }

        await prisma.campaign.update({
            where: { id: campaignId },
            data: updates,
        });

        // Update Contact Lists
        if (contactListIds) {
            await prisma.campaignContactList.deleteMany({ where: { campaignId } });
            if (contactListIds.length > 0) {
                await prisma.campaignContactList.createMany({
                    data: contactListIds.map((listId: string) => ({
                        campaignId,
                        listId
                    }))
                });
                // Sync new contacts
                await this.syncContactsFromLists(campaignId, contactListIds);
            }
        }

        // Update Email Accounts
        if (emailAccountIds) {
            await prisma.campaignEmailAccount.deleteMany({ where: { campaignId } });
            if (emailAccountIds.length > 0) {
                await prisma.campaignEmailAccount.createMany({
                    data: emailAccountIds.map((emailAccountId: string) => ({
                        campaignId,
                        emailAccountId
                    }))
                });
            }
        }

        // Update Sequences (Upsert-like logic)
        if (steps) {
            // ... (We delete removed steps and upsert the rest)
            const existingSequences = await prisma.campaignSequence.findMany({
                where: { campaignId },
                select: { id: true }
            });

            const incomingIds = new Set(steps.map((s: any) => s.id).filter(Boolean));
            const idsToDelete = existingSequences
                .filter(s => !incomingIds.has(s.id))
                .map(s => s.id);

            if (idsToDelete.length > 0) {
                await prisma.campaignSequence.deleteMany({ where: { id: { in: idsToDelete } } });
            }

            for (let i = 0; i < steps.length; i++) {
                const step = steps[i];
                const stepData = {
                    stepNumber: i + 1,
                    variantLetter: (step.variantLetter as string) || 'A',
                    subject: step.subject || '',
                    body: step.body || '',
                    waitDays: Number(step.delayDays || step.waitDays || 0),
                    waitHours: Number(step.waitHours || 0),
                    waitMinutes: Number(step.waitMinutes || 0),
                    isActive: step.isActive !== false,
                    campaignId
                };

                if (step.id && incomingIds.has(step.id)) {
                    await prisma.campaignSequence.update({
                        where: { id: step.id },
                        data: stepData
                    });
                } else {
                    await prisma.campaignSequence.create({ data: stepData });
                }
            }
        }
    }

    /**
     * Delete a campaign
     */
    static async deleteCampaign(campaignId: string) {
        return prisma.campaign.delete({ where: { id: campaignId } });
    }

    /**
     * Duplicate a campaign efficiently using Raw SQL
     */
    static async duplicateCampaign(sourceCampaignId: string, workspaceId: string, newName?: string) {
        const sourceCampaign = await prisma.campaign.findUnique({
            where: { id: sourceCampaignId },
            include: { settings: true }
        });

        if (!sourceCampaign) throw new Error('Source campaign not found');

        // 1. Create new campaign shell
        const campaign = await prisma.campaign.create({
            data: {
                workspaceId,
                name: newName || `${sourceCampaign.name} (Copy)`,
                status: 'draft',
                settings: sourceCampaign.settings ? {
                    create: {
                        scheduleTimezone: sourceCampaign.settings.scheduleTimezone,
                        scheduleStart: sourceCampaign.settings.scheduleStart,
                        scheduleEnd: sourceCampaign.settings.scheduleEnd,
                        scheduleDays: sourceCampaign.settings.scheduleDays,
                        dailyLimit: sourceCampaign.settings.dailyLimit,
                        stopOnReply: sourceCampaign.settings.stopOnReply,
                        stopOnBounce: sourceCampaign.settings.stopOnBounce,
                        trackOpens: sourceCampaign.settings.trackOpens,
                        trackClicks: sourceCampaign.settings.trackClicks,
                        // ... other settings copys
                        autoPauseOnOoo: sourceCampaign.settings.autoPauseOnOoo,
                        includeUnsubscribe: sourceCampaign.settings.includeUnsubscribe,
                        useCustomDomain: sourceCampaign.settings.useCustomDomain,
                        warmupMode: sourceCampaign.settings.warmupMode,
                    }
                } : undefined,
                analytics: { create: {} }
            }
        });

        // 2. Copy Sequences
        const sequences = await prisma.campaignSequence.findMany({ where: { campaignId: sourceCampaignId } });
        if (sequences.length > 0) {
            await prisma.campaignSequence.createMany({
                data: sequences.map(s => ({
                    campaignId: campaign.id,
                    stepNumber: s.stepNumber,
                    variantLetter: s.variantLetter,
                    subject: s.subject,
                    body: s.body,
                    waitDays: s.waitDays,
                    isActive: s.isActive
                }))
            });
        }

        // 3. Copy Email Accounts
        const emailAccounts = await prisma.campaignEmailAccount.findMany({ where: { campaignId: sourceCampaignId } });
        if (emailAccounts.length > 0) {
            await prisma.campaignEmailAccount.createMany({
                data: emailAccounts.map(ea => ({
                    campaignId: campaign.id,
                    emailAccountId: ea.emailAccountId,
                    isPrimary: ea.isPrimary,
                    dailyLimit: ea.dailyLimit
                }))
            });
        }

        // 4. Copy Contact Lists
        const contactLists = await prisma.campaignContactList.findMany({ where: { campaignId: sourceCampaignId } });
        if (contactLists.length > 0) {
            await prisma.campaignContactList.createMany({
                data: contactLists.map(cl => ({
                    campaignId: campaign.id,
                    listId: cl.listId
                }))
            });
        }

        // 5. Raw SQL Duplicate Contacts (Performance Optimization)
        // Copies all contacts from source campaign to new campaign instantly
        // Uses gen_random_uuid() for new IDs
        await prisma.$executeRaw`
            INSERT INTO "CampaignContact" (
                "id", "campaignId", "contactId", "status", "currentStep", 
                "assignedEmailAccountId", "variantAssignments", "createdAt", "updatedAt"
            )
            SELECT 
                gen_random_uuid(), ${campaign.id}, "contactId", 'pending', 1,
                "assignedEmailAccountId", "variantAssignments", NOW(), NOW()
            FROM "CampaignContact"
            WHERE "campaignId" = ${sourceCampaignId}
        `;

        return campaign;
    }

    /**
     * Helper: Sync contacts from lists to campaign
     */
    private static async syncContactsFromLists(campaignId: string, listIds: string[]) {
        // Fetch all contact IDs from the lists
        const contactsInLists = await prisma.contactListMember.findMany({
            where: { listId: { in: listIds } },
            select: { contactId: true }
        });

        const uniqueContactIds = Array.from(new Set(contactsInLists.map(c => c.contactId)));

        // Chunk insert
        const chunkSize = 1000;
        for (let i = 0; i < uniqueContactIds.length; i += chunkSize) {
            const chunk = uniqueContactIds.slice(i, i + chunkSize);
            await prisma.campaignContact.createMany({
                data: chunk.map(contactId => ({
                    campaignId,
                    contactId,
                    status: 'pending',
                    currentStep: 1
                })),
                skipDuplicates: true // Important to avoid re-adding
            });
        }
    }
    /**
     * Get campaign with full details for Dashboard
     */
    static async getCampaignWithDetails(campaignId: string) {
        const campaign = await prisma.campaign.findUnique({
            where: { id: campaignId },
            include: {
                settings: true,
                analytics: true,
                emailAccounts: { include: { emailAccount: true } },
                sequences: { orderBy: { stepNumber: 'asc' } },
                contactLists: {
                    include: {
                        list: true
                    }
                }
            }
        });

        if (!campaign) {
            throw new CampaignNotFoundError(campaignId);
        }

        return campaign;
    }
}

/**
 * Variable replacement utility
 * CRITICAL: Variables must be replaced FIRST, then spintax processed SECOND.
 * This prevents {{firstName}} from being incorrectly converted to {firstName}.
 */
export function replaceVariables(text: string, contact: any, senderName?: string): string {
    if (!text) return '';

    // 1. FIRST: Replace {{variables}} with actual values
    let processedText = text
        .replace(/{{firstName}}/gi, contact.firstName || '')
        .replace(/{{lastName}}/gi, contact.lastName || '')
        .replace(/{{email}}/gi, contact.email || '')
        .replace(/{{company}}/gi, contact.company || '')
        .replace(/{{position}}/gi, contact.jobTitle || '')
        .replace(/{{jobTitle}}/gi, contact.jobTitle || '')
        .replace(/{{phone}}/gi, contact.phone || '')
        .replace(/{{website}}/gi, contact.website || '')
        .replace(/{{yourEmailName}}/gi, senderName || '')
        .replace(/{{yourName}}/gi, senderName || '')
        .replace(/{{icebreaker}}/gi, contact.icebreaker || contact.customFields?.icebreaker || '');

    // Handle custom fields: {{custom.fieldName}}
    if (contact.customFields && typeof contact.customFields === 'object') {
        for (const [key, value] of Object.entries(contact.customFields)) {
            const regex = new RegExp(`{{custom\\.${key}}}`, 'gi');
            processedText = processedText.replace(regex, String(value ?? ''));
            // Also handle {{fieldName}} directly for custom fields
            const directRegex = new RegExp(`{{${key}}}`, 'gi');
            processedText = processedText.replace(directRegex, String(value ?? ''));
        }
    }

    // 2. SECOND: Process spintax {variant1|variant2|variant3}
    // Use a recursive parser that respects double braces
    processedText = processSpintaxSafe(processedText);

    return processedText;
}

/**
 * Process spintax patterns like {A|B|C} while preserving {{variables}}
 */
function processSpintaxSafe(text: string): string {
    if (!text || !text.includes('{') || !text.includes('|')) return text;

    let result = '';
    let i = 0;

    while (i < text.length) {
        if (text[i] === '{') {
            // Check for double brace - preserve it (shouldn't exist after variable replacement, but safety check)
            if (i + 1 < text.length && text[i + 1] === '{') {
                result += '{{';
                i += 2;
                while (i < text.length) {
                    if (text[i] === '}' && i + 1 < text.length && text[i + 1] === '}') {
                        result += '}}';
                        i += 2;
                        break;
                    }
                    result += text[i];
                    i++;
                }
                continue;
            }

            // Single brace - this is spintax
            let depth = 1;
            let start = i + 1;
            let j = i + 1;

            while (j < text.length) {
                if (text[j] === '{') {
                    depth++;
                } else if (text[j] === '}') {
                    depth--;
                    if (depth === 0) break;
                }
                j++;
            }

            if (depth === 0) {
                const content = text.substring(start, j);
                // Split by | at top level only
                const variants = splitSpintaxVariants(content);
                if (variants.length > 1) {
                    // Choose random variant and recursively process it
                    const chosen = variants[Math.floor(Math.random() * variants.length)];
                    result += processSpintaxSafe(chosen);
                } else {
                    // Not spintax (no |), keep as is
                    result += '{' + content + '}';
                }
                i = j + 1;
            } else {
                // Unclosed brace
                result += '{';
                i++;
            }
        } else {
            result += text[i];
            i++;
        }
    }

    return result;
}

/**
 * Split spintax content by | at top level only
 */
function splitSpintaxVariants(content: string): string[] {
    const variants: string[] = [];
    let current = '';
    let depth = 0;

    for (let i = 0; i < content.length; i++) {
        if (content[i] === '{') {
            depth++;
            current += '{';
        } else if (content[i] === '}') {
            depth--;
            current += '}';
        } else if (content[i] === '|' && depth === 0) {
            variants.push(current);
            current = '';
        } else {
            current += content[i];
        }
    }
    variants.push(current);
    return variants;
}

/**
 * Generate tracking ID
 */
export function generateTrackingId(): string {
    return crypto.randomUUID();
}

/**
 * Add tracking elements to email body
 */
export function addTracking(body: string, trackingId: string, settings: CampaignSettings): string {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';
    const trackingIdEncoded = Buffer.from(trackingId).toString('base64').replace(/=/g, '');
    let result = body;

    // Open tracking pixel
    if (settings.trackOpens) {
        const pixelUrl = `${baseUrl}/api/track/open/${trackingIdEncoded}`;
        result += `<img src="${pixelUrl}" width="1" height="1" style="display:none;" alt="" />`;
    }

    // Click tracking
    if (settings.trackClicks) {
        result = result.replace(
            /<a\s+([^>]*?)href=["']([^"']+)["']([^>]*)>/gi,
            (match, pre, url, post) => {
                if (url.startsWith('mailto:') || url.startsWith('tel:') || url.includes('/api/track/')) {
                    return match;
                }
                const trackingUrl = `${baseUrl}/api/track/click/${trackingIdEncoded}?url=${encodeURIComponent(url)}`;
                return `<a ${pre}href="${trackingUrl}"${post}>`;
            }
        );
    }

    return result;
}
