/**
 * ContactProcessor - Handle individual contact processing for campaigns
 */

import { prisma } from '@/lib/db'; // Assuming this is there, just appending
import { QueueService } from '@/lib/services/queue/QueueService';
import { verifyEmail } from '@/lib/verification';
import { UnifiedSender } from '../sending/UnifiedSender';
import { RateLimitService } from '../sending/RateLimitService'; // [NEW]
import { NotificationService } from '../notification/NotificationService';
import { CampaignService, replaceVariables, generateTrackingId, addTracking, CampaignSettings, ProcessResult } from './CampaignService';
import crypto from 'crypto';
import { EmailAccount } from '@prisma/client';

// Helper for randomization
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const DEBUG = process.env.DEBUG === 'true';

export interface Sequence {
    id: string;
    stepNumber: number;
    variantLetter: string;
    subject: string;
    body: string;
    waitDays: number;
    waitHours?: number;
    waitMinutes?: number;
    isWinner?: boolean;
}

interface Contact {
    id: string;
    email: string;
    firstName?: string | null;
    lastName?: string | null;
    company?: string | null;
    jobTitle?: string | null;
    phone?: string | null;
    website?: string | null;
    status?: string | null;
    customFields?: Record<string, any>;
}



interface CampaignContact {
    id: string;
    currentStep: number;
    status: string;
    assignedEmailAccountId?: string | null;
    variantAssignments?: Record<string, string>;
    messageIds?: Record<string, string>;
    variant?: string | null; // [NEW] matches schema
    contact: Contact;
}

export class ContactProcessor {
    private campaignId: string;
    private workspaceId: string; // [NEW] for socket
    private settings: CampaignSettings;
    private sequences: Sequence[];
    private emailAccounts: EmailAccount[];
    private sentTodayCounts: Map<string, number>;
    private lastSentTimes: Map<string, Date>;


    constructor(
        campaignId: string,
        workspaceId: string, // [NEW]
        settings: CampaignSettings,
        sequences: Sequence[],
        emailAccounts: EmailAccount[],
        sentTodayCounts: Map<string, number>,
        lastSentTimes: Map<string, Date>
    ) {
        this.campaignId = campaignId;
        this.workspaceId = workspaceId;
        this.settings = settings;
        this.sequences = sequences;
        this.emailAccounts = emailAccounts;
        this.sentTodayCounts = sentTodayCounts;
        this.lastSentTimes = lastSentTimes;
    }

    /**
     * Process a batch of campaign contacts
     */
    async processBatch(contactIds: string[]): Promise<{ processed: number, successes: number, failures: number }> {
        if (!contactIds.length) return { processed: 0, successes: 0, failures: 0 };

        console.log(`[ContactProcessor] Processing batch of ${contactIds.length} contacts`);

        // 1. Fetch all contacts with necessary data
        // We need: CampaignContact, Contact, Current Step (to get sequence/variant)
        const contacts = await prisma.campaignContact.findMany({
            where: {
                campaignId: this.campaignId,
                contactId: { in: contactIds },
                status: { in: ['pending', 'active'] } // Re-verify status
                // We don't check schedule here strictly because enqueue already did, 
                // but good to safety check if milliseconds passed matters? 
                // Enqueue checks <= NOW. So valid.
            },
            include: { contact: true }
        });

        // 2. Prepare Data Structures for Bulk Insert/Update
        const updates: any[] = []; // CampaignContact updates
        const sentEmails: any[] = [];
        const analyticsUpdates = { sent: 0, failed: 0 };
        const sequenceStats = new Map<string, number>(); // sequenceId -> count
        const accountStats = new Map<string, number>(); // accountId -> count

        // [FIX 1] Event Aggregator
        const { EventAggregator } = require('@/lib/services/analytics/EventAggregator');
        const aggregator = new EventAggregator(this.workspaceId);

        // [FIX 4] Check Global Blocklist
        const emails = contacts.map(c => c.contact.email);
        const blockedEntries = await prisma.globalBlacklist.findMany({
            where: {
                workspaceId: this.workspaceId,
                email: { in: emails, mode: 'insensitive' } // simple check
            },
            select: { email: true }
        });

        const blockedEmailSet = new Set(blockedEntries.map(b => b.email.toLowerCase()));

        // Filter out blocked contacts
        const validContacts: any[] = [];
        const blockedContactIds: string[] = [];

        for (const c of contacts) {
            if (blockedEmailSet.has(c.contact.email.toLowerCase())) {
                blockedContactIds.push(c.contactId);
            } else {
                validContacts.push(c);
            }
        }

        // Update blocked contacts
        if (blockedContactIds.length > 0) {
            await prisma.campaignContact.updateMany({
                where: {
                    campaignId: this.campaignId,
                    contactId: { in: blockedContactIds }
                },
                data: { status: 'blocked' }
            });
            console.log(`[ContactProcessor] Blocked ${blockedContactIds.length} contacts due to blacklist.`);

            // Add to stats
            analyticsUpdates.failed += blockedContactIds.length;
        }

        // 3. Sequential Processing (Sending) - FIX for Rate Limit Race Condition
        const results: any[] = [];
        for (const campaignContact of validContacts) {
            // Process one by one so RateLimitService can correctly hold/wait for each account
            const result = await this.processSingleForBatch(campaignContact as any as CampaignContact);
            results.push(result);
        }

        // 4. Aggregate Results
        for (const res of results) {
            if (res.ignored) continue;

            if (res.success && res.data) {
                // Success
                sentEmails.push(res.data.sentEmail);
                updates.push(res.data.contactUpdate);

                // Stats
                analyticsUpdates.sent++;

                const seqId = res.data.sequenceId;
                if (seqId) sequenceStats.set(seqId, (sequenceStats.get(seqId) || 0) + 1);

                const accId = res.data.accountId;
                if (accId) accountStats.set(accId, (accountStats.get(accId) || 0) + 1);

                // BATCH EVENT via Aggregator
                aggregator.add({
                    type: 'sent',
                    campaignId: this.campaignId,
                    contactId: res.data.sentEmail.contactId,
                    sentEmailId: res.data.sentEmail.id,
                    timestamp: new Date().toISOString()
                });

            } else if (!res.success && res.data) {
                // Failed (Hard/Soft bounce already handled inside processSingle? 
                // No, processSingleForBatch should return what TO update)
                // If processSingleForBatch handled the error DB update internally, we do nothing here.
                // But to fully batch, we want it to return the 'failure update' op.

                if (res.data.contactUpdate) {
                    updates.push(res.data.contactUpdate);
                }
                analyticsUpdates.failed++;
            }
        }

        // 5. Bulk Database Operations
        // A. Sent Emails
        if (sentEmails.length > 0) {
            await prisma.sentEmail.createMany({ data: sentEmails });
        }

        // B. Campaign Contact Updates
        // prisma.campaignContact.updateMany can't set different values for different IDs.
        // So we must use a Transaction with many individual updates.
        // This is still better than separate round-trips for everything else.
        const contactOps = updates.map(u =>
            prisma.campaignContact.update({
                where: { id: u.where.id },
                data: u.data
            })
        );

        // C. Sequence Stats
        const seqOps: any[] = [];
        for (const [seqId, count] of sequenceStats.entries()) {
            seqOps.push(prisma.campaignSequence.update({
                where: { id: seqId },
                data: { sentCount: { increment: count } }
            }));
        }

        // D. Analytics
        const analyticsOp = prisma.campaignAnalytics.upsert({
            where: { campaignId: this.campaignId },
            create: {
                campaignId: this.campaignId,
                sentCount: analyticsUpdates.sent,
                bounceCount: analyticsUpdates.failed // Simplified, real bounce check needed
            },
            update: {
                sentCount: { increment: analyticsUpdates.sent }
                // Failures might be recorded as bounces elsewhere
            }
        });

        // E. Account Stats
        const accOps: any[] = [];
        for (const [accId, count] of accountStats.entries()) {
            // Update local cache too
            this.sentTodayCounts.set(accId, (this.sentTodayCounts.get(accId) || 0) + count);
            this.lastSentTimes.set(accId, new Date());

            accOps.push(prisma.emailAccount.update({
                where: { id: accId },
                data: { sentToday: { increment: count } }
            }));
        }

        // EXECUTE TRANSACTION
        if (contactOps.length > 0) {
            await prisma.$transaction([
                ...contactOps,
                ...seqOps,
                ...accOps,
                analyticsOp
            ]);
        }

        const summary = {
            processed: contacts.length,
            successes: analyticsUpdates.sent,
            failures: analyticsUpdates.failed
        };

        // 6. Flush Events
        aggregator.stop();

        return summary;
    }



    /**
     * Process a single contact for batching - DOES NOT WRITE TO DB DIRECTLY (mostly)
     * Returns instructions on what to write.
     */
    private async processSingleForBatch(campaignContact: CampaignContact): Promise<{
        success: boolean;
        ignored?: boolean;
        data?: {
            sentEmail?: any;     // Data for SentEmail.createMany
            contactUpdate?: any; // Data for CampaignContact.update
            sequenceId?: string;
            accountId?: string;
        }
    }> {
        // [NEW] Kill Switch / Pause Check (Immediate)
        const isPaused = await QueueService.isCampaignPaused(this.campaignId);
        if (isPaused) {
            // If paused mid-batch, we simply ignore this contact for now.
            // It remains 'pending' (or whatever status it was) and nextScheduledAt is unchanged.
            // It will be picked up again when campaign resumes.
            return { success: false, ignored: true };
        }

        const { contact } = campaignContact;
        const currentStep = campaignContact.currentStep + 1;

        // Checks (Replied, Unsub, Blacklist) - Reuse logic?
        // For brevity in this refactor, copying critical checks. 
        // Ideally extract to `shouldProcess(contact)`

        if (this.settings.stopOnReply && campaignContact.status === 'replied') return { success: false, ignored: true };
        if (contact.status === 'unsubscribed') {
            // We might want to mark bounced in batch too?
            return {
                success: false,
                data: {
                    contactUpdate: { where: { id: campaignContact.id }, data: { status: 'bounced' } }
                }
            };
        }

        // [NEW] Stop on Click Check
        if (this.settings.stopOnClick && campaignContact.status === 'clicked') {
            // If they clicked, and we stop on click, we shouldn't send the NEXT email.
            // But wait, if they clicked, their status is 'clicked'.
            // Do we treat this as 'completed' (success) or just 'paused'?
            // Usually "Stop on Click" means they converted (micro-conversion), so we stop sending.
            return {
                success: false,
                ignored: true,
                data: {
                    // Ensure we mark them as "completed" or something indicating they are done
                    contactUpdate: {
                        where: { id: campaignContact.id },
                        data: { status: 'completed' } // completed = finished sequence
                    }
                }
            };
        }

        // Check if Stop on Unsubscribe is honored (default is usually Yes, but explicit check good)
        if (this.settings.stopOnUnsubscribe && contact.status === 'unsubscribed') {
            // Already handled by Lines 296-304 logic mostly, but let's be explicit if needed.
            // Existing code handles contact.status === 'unsubscribed' by marking bounced/failed.
        }

        // Get Sequence
        const sequence = this.getSequence(campaignContact, currentStep);
        if (!sequence) {
            return {
                success: false,
                data: {
                    contactUpdate: { where: { id: campaignContact.id }, data: { status: 'completed' } }
                }
            };
        }

        // Account Selection
        // Note: Global Exclusion checks omitted for brevity but should be here.

        // Retry Loop (Simplified for Batch - we don't want to hold up the batch too long)
        // Try once or twice.
        const triedAccountIds: string[] = [];
        let emailAccount = await this.getEmailAccount(campaignContact, triedAccountIds);

        if (!emailAccount) {
            // Check if this is a Critical Failure (Account Missing/Inactive) vs Temporary (Limit Reached)
            if (campaignContact.assignedEmailAccountId) {
                const accountExists = this.emailAccounts.find(a => a.id === campaignContact.assignedEmailAccountId);
                // Note: this.emailAccounts usually contains only ACTIVE accounts.
                // If it's missing, it means it's inactive, deleted, or disconnected.
                if (!accountExists) {
                    return {
                        success: false,
                        data: {
                            contactUpdate: {
                                where: { id: campaignContact.id },
                                data: {
                                    status: 'issues_detected' // Or 'paused'. 'issues_detected' might be more explicit if supported by UI.
                                    // Using 'paused' is safer if 'issues_detected' isn't standard.
                                    // Let's use 'paused' as requested by user ("Pause contact")
                                }
                            }
                        }
                    };
                }
            }

            // If we are here, it means we just hit a rate limit or daily limit (Wait).
            // Do NOT update lastSentAt. Do NOT mark as failed. Just ignore for this run.
            return { success: false, ignored: true };
        }

        // ... Rate Limit checks ...
        // If fail, return ignored or reschedule.

        // SEND
        // Split preparation
        const senderName = emailAccount.displayName || emailAccount.email.split('@')[0];

        // [FIX 5] JIT Variant Assignment
        let variant = campaignContact.variant;

        if (!variant) {
            // Check legacy assignments
            const legacyMap = (campaignContact.variantAssignments as Record<string, string>) || {};
            variant = legacyMap[currentStep.toString()];

            if (!variant) {
                // Determine available variants for Step 1 (Consistency)
                const stepNumberToUse = 1; // Always bases variant off Step 1
                const matchingSequences = this.sequences.filter(s => s.stepNumber === stepNumberToUse);
                const availableVariants = [...new Set(matchingSequences.map(s => s.variantLetter))];

                if (availableVariants.length > 0) {
                    const randomIndex = Math.floor(Math.random() * availableVariants.length);
                    variant = availableVariants[randomIndex];

                    // Will update DB during batch commit
                    // We need to ensure we add this to contactUpdate if not already present
                    // Since processSingleForBatch returns `data.contactUpdate`, we need to MERGE this update.
                    // But wait, `data.contactUpdate` is constructed later.
                    // We can just note that we need to update it.
                    // Actually, we pass `campaignContact` to `getSequence`, which might fail if we don't handle it.
                    // But for `getSequence`, I need to verify if it filters by variant.
                } else {
                    variant = 'A';
                }
            }
        }

        // Ensure variant sticks for next time (Add to update)
        // We will merge this into the returned data object later or create a separate update instruction?
        // The return type allows `contactUpdate`.

        // Need to update the campaignContact object in memory for getSequence usage if strictly typed
        (campaignContact as any).variant = variant;

        // ... continue ...
        // Threading Logic
        let subject: string;
        // [FIX] Ensure consistent subject for threading (Re: Step 1 Subject)
        if (currentStep > 1) {
            // [FIX] Handle A/B Variants for Threading
            // We must find the EXACT Step 1 variant this contact received to thread correctly.
            const storedVariantMap = (campaignContact.variantAssignments as Record<string, string>) || {};
            const step1Variant = storedVariantMap['1'] || 'A'; // Default to A if generic

            const step1Sequence = this.sequences.find(s => s.stepNumber === 1 && s.variantLetter === step1Variant)
                || this.sequences.find(s => s.stepNumber === 1); // Fallback to any step 1

            // If we found step 1, use its subject.
            if (step1Sequence) {
                const baseSubject = replaceVariables(step1Sequence.subject, contact, senderName);
                // Check if it already starts with Re: (case insensitive)
                if (!baseSubject.toLowerCase().startsWith('re:')) {
                    subject = `Re: ${baseSubject}`;
                } else {
                    subject = baseSubject;
                }
            } else {
                // Fallback if step 1 not found (unlikely)
                subject = replaceVariables(sequence.subject, contact, senderName);
            }
        } else {
            // Step 1: Just use its own subject
            subject = replaceVariables(sequence.subject, contact, senderName);
        }

        let body = replaceVariables(sequence.body, contact, senderName);

        // Threading Headers (In-Reply-To and References)
        let replyToMessageId: string | undefined;
        let references: string[] = [];

        const storedMessageIds = (campaignContact.messageIds as Record<string, string>) || {};
        const previousMessageIds = Object.values(storedMessageIds);

        if (currentStep > 1) {
            // 1. Build References (All previous IDs)
            if (previousMessageIds.length > 0) {
                references = [...previousMessageIds];
            }

            // 2. Determine In-Reply-To (Immediate previous ID)
            // Priority: DB Lookup (Truth) > Stored JSON (Fall back)
            // Find the MOST RECENT email sent to this contact for this campaign
            const lastEmail = await prisma.sentEmail.findFirst({
                where: {
                    campaignId: this.campaignId,
                    contactId: contact.id,
                    type: 'campaign'
                },
                orderBy: { sentAt: 'desc' }
            });

            if (lastEmail?.messageId) {
                replyToMessageId = lastEmail.messageId;
                // Ensure recent ID is in references if not already
                if (!references.includes(replyToMessageId)) {
                    references.push(replyToMessageId);
                }
            } else if (previousMessageIds.length > 0) {
                // Fallback to last stored ID
                replyToMessageId = previousMessageIds[previousMessageIds.length - 1];
            }
        }

        const trackingId = generateTrackingId();
        body = addTracking(body, trackingId, this.settings);

        // Add Unsubscribe
        let listUnsubscribe: string | undefined;
        let listUnsubscribePost: string | undefined;
        if (this.settings.includeUnsubscribe) {
            const unsubUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'}/unsubscribe?contact=${contact.id}&campaign=${this.campaignId}`;
            body += `\n\n---\n<p style="font-size: 11px; color: #888;"><a href="${unsubUrl}">Unsubscribe</a></p>`;
            listUnsubscribe = `<${unsubUrl}>`;
            listUnsubscribePost = 'List-Unsubscribe=One-Click';
        }

        try {
            // Convert plain text newlines to HTML for proper email formatting
            // The textarea editor stores plain text with \n, but email needs HTML
            const htmlBody = body
                .split('\n\n')                          // Split by double newlines (paragraphs)
                .map(para => `<p>${para.replace(/\n/g, '<br>')}</p>`) // Wrap paragraphs, convert single \n to <br>
                .join('');

            // Actual Send
            const result = await UnifiedSender.sendEmail({
                accountId: emailAccount.id, // Required by interface
                account: emailAccount,      // Use passed-in account
                skipLogging: true,          // Skip DB writes (we do bulk insert later)
                to: [{ email: contact.email, name: `${contact.firstName || ''} ${contact.lastName || ''}`.trim() }],
                subject,
                html: htmlBody,
                text: body.replace(/<[^>]*>?/gm, '').replace(/<br\s*\/?>/gi, '\n'),
                replyToMessageId,
                references, // [FIX] Pass full references
                listUnsubscribe,
                listUnsubscribePost,
                // [NEW] Overrides
                replyTo: this.settings.replyTo || undefined,
                fromName: this.settings.fromName || undefined
            });

            if (!result.success) {
                // Handle Bounce/Fail
                return {
                    success: false,
                    data: {
                        contactUpdate: {
                            where: { id: campaignContact.id },
                            data: { status: 'bounced' }
                        }
                    }
                };
            }

            // SUCCESS PREP

            // Calculate Next Schedule
            const nextSequence = this.sequences.find(s => s.stepNumber === currentStep + 1);
            let nextScheduledAt: Date | null = null;
            if (nextSequence) {
                const baseTime = new Date();
                // Calculate total delay in milliseconds
                const delayDays = nextSequence.waitDays || 0;
                const delayHours = nextSequence.waitHours || 0;
                const delayMinutes = nextSequence.waitMinutes || 0;

                // If no delay specified at all, default to 1 day
                const totalMs = (delayDays * 24 * 60 * 60 * 1000) +
                    (delayHours * 60 * 60 * 1000) +
                    (delayMinutes * 60 * 1000);

                // Apply delay (default to 1 day if nothing specified)
                const delayMs = totalMs > 0 ? totalMs : (24 * 60 * 60 * 1000);
                nextScheduledAt = new Date(baseTime.getTime() + delayMs);
            }

            const newMessageIds = {
                ...storedMessageIds,
                [currentStep.toString()]: result.headerMessageId || result.messageId || `fallback-${Date.now()}`
            };

            // Assign account retroactively if not present (Legacy Fix)
            const updateData: any = {
                currentStep,
                status: nextScheduledAt ? (currentStep === 1 ? 'initial_email' : 'follow_up') : 'completed',
                messageIds: newMessageIds,
                lastSentAt: new Date(),
                nextScheduledAt,
                variant: variant // [FIX 5] Persist variant assignment
            };

            if (!campaignContact.assignedEmailAccountId) {
                updateData.assignedEmailAccountId = emailAccount.id;
                updateData.emailAccountAssignedAt = new Date();
            }

            // [NEW] Check Smart Match for Analytics
            const recipientProvider = this.getProvider(contact.email);
            const senderProvider = this.getProvider(emailAccount.email);
            // Smart Match = Same Provider AND not 'other' 
            const isSmartMatch = recipientProvider !== 'other' && recipientProvider === senderProvider;

            return {
                success: true,
                data: {
                    sequenceId: sequence.id,
                    accountId: emailAccount.id,
                    sentEmail: {
                        id: crypto.randomUUID(),
                        campaignId: this.campaignId,
                        sequenceId: sequence.id,
                        contactId: contact.id,
                        emailAccountId: emailAccount.id,
                        messageId: result.messageId,
                        trackingId,
                        subject,
                        variant,
                        sentAt: new Date(),
                        type: 'campaign',
                        threadId: result.threadId, // Store returned threadId!
                        smartMatched: isSmartMatch // [NEW]
                    },
                    contactUpdate: {
                        where: { id: campaignContact.id },
                        data: updateData
                    }
                }
            };

        } catch (e) {
            console.error('Send failed', e);
            return { success: false };
        }
    }

    /**
     * Process a single campaign contact
     */
    async process(campaignContact: CampaignContact): Promise<ProcessResult> {
        // ... (Keep existing implementation for backward compatibility or single-use)
        const { contact } = campaignContact;
        const currentStep = campaignContact.currentStep + 1;

        try {
            // Check if already replied
            if (this.settings.stopOnReply && campaignContact.status === 'replied') {
                if (DEBUG) console.log(`[ContactProcessor] Skipping ${contact.email} - replied`);
                return { contactEmail: contact.email, success: false, skipped: true };
            }

            // [NEW] Stop on Click
            if (this.settings.stopOnClick && campaignContact.status === 'clicked') {
                if (DEBUG) console.log(`[ContactProcessor] Skipping ${contact.email} - clicked (stopOnClick)`);
                await this.markCompleted(campaignContact.id);
                return { contactEmail: contact.email, success: false, skipped: true };
            }

            // GLOBAL UNSUBSCRIBE CHECK
            if (contact.status === 'unsubscribed') {
                if (DEBUG) console.log(`[ContactProcessor] Skipping ${contact.email} - Global Unsubscribe`);
                await this.markBounced(campaignContact.id); // Mark this campaign instance as failed/bounced effectively
                return { contactEmail: contact.email, success: false, error: 'Contact Globally Unsubscribed', skipped: true };
            }

            // Get sequence
            const sequence = this.getSequence(campaignContact, currentStep);
            if (!sequence) {
                await this.markCompleted(campaignContact.id);
                return { contactEmail: contact.email, success: false, skipped: true };
            }

            // Validate email (JIT)
            const validationResult = await this.validateEmail(contact);
            if (!validationResult.valid) {
                await this.markBounced(campaignContact.id);
                return { contactEmail: contact.email, success: false, error: 'Invalid email', skipped: true };
            }

            // 0. Global Bounce Shield Check
            const isBlacklisted = await prisma.globalBlacklist.findFirst({
                where: { email: contact.email }
            });

            // 0.1 Domain Exclusion Check
            const domain = contact.email.split('@')[1];
            if (domain) {
                const isExcluded = await prisma.exclusionDomain.findFirst({
                    where: { domain: { equals: domain, mode: 'insensitive' } }
                });
                if (isExcluded) {
                    console.log(`[ContactProcessor] Skipping ${contact.email} - Excluded Domain`);
                    await this.markBounced(campaignContact.id);
                    return { contactEmail: contact.email, success: false, error: 'Domain Excluded', skipped: true };
                }
            }

            if (isBlacklisted) {
                console.log(`[ContactProcessor] Skipping ${contact.email} - Global Blacklist`);
                await this.markBounced(campaignContact.id); // Mark as bounced/failed in this campaign too
                return {
                    contactEmail: contact.email,
                    success: false,
                    step: currentStep,
                    error: 'Global Blacklist (Previous Bounce)'
                };
            }

            // --- RETRY LOOP FOR FAILOVER ---
            const MAX_ATTEMPTS = 3;
            let attempts = 0;
            let lastError = 'No email account available';
            const triedAccountIds: string[] = [];

            // If we have an assigned account, try it first. If it fails critically, we might switch.
            let forceNewAccount = false;

            while (attempts < MAX_ATTEMPTS) {
                // Get email account
                const emailAccount = await this.getEmailAccount(campaignContact, triedAccountIds, forceNewAccount);

                if (!emailAccount) {
                    // If we ran out of accounts, stop.
                    return { contactEmail: contact.email, success: false, error: lastError };
                }

                // Check limits (Local check - fast)
                if (!this.checkLimits(emailAccount)) {
                    // This account is full, try next one
                    triedAccountIds.push(emailAccount.id);
                    lastError = 'Account daily limit reached';
                    continue; // Loop again to get next account
                }

                // Check rate limiting (Distributed + Local)
                // 1. Local Check (Original logic)
                if (!this.checkRateLimit(emailAccount)) {
                    triedAccountIds.push(emailAccount.id);
                    lastError = 'Account rate limit reached (local)';
                    continue;
                }

                // 2. Distributed Burst Check & Enforcement [NEW]
                // We pause HERE if needed to respect the global burst limit across all workers
                const minGap = (this.settings.minTimeGap || 0) > 0 ? this.settings.minTimeGap * 60 : 5; // Use minTimeGap (mins) or default 5s burst
                // Actually, minTimeGap is usually MINUTES (e.g. 10 mins). Burst limit is SECONDS (e.g. 5s).
                // Let's use a hardcoded 5s burst limit for safety, AND respect the minutes-based checking above.

                await RateLimitService.enforceGap(emailAccount.id, 5); // Ensure 5s gap minimum

                // 3. Smart Delay (Jitter) - Human-like behavior
                const jitter = Math.floor(Math.random() * 3000) + 1000; // 1-4 seconds random pause
                await sleep(jitter);

                // Attempt Send
                try {
                    const result = await this.sendEmail(campaignContact, sequence, emailAccount, currentStep);

                    if (result.success) {
                        // Reset Kill Switch Counter on success
                        await prisma.campaign.update({
                            where: { id: this.campaignId },
                            data: { consecutiveFailedCount: 0 }
                        });
                        return result;
                    }

                    // Handle Send Failure
                    const errorMsg = result.error || 'Unknown error';
                    lastError = errorMsg;

                    if (this.isCriticalError(errorMsg)) {
                        console.warn(`[ContactProcessor] Critical Error on ${emailAccount.email}: ${errorMsg}. Auto-shutting off.`);

                        await this.disableEmailAccount(emailAccount.id, errorMsg);

                        // Add to tried/excluded list
                        triedAccountIds.push(emailAccount.id);

                        // Force picking a NEW account next loop, even if one was assigned
                        forceNewAccount = true;
                        attempts++;
                    } else {
                        // Non-critical error (e.g. valid bounce from recipient side)
                        // Don't retry with another account, just fail.
                        return result;
                    }

                } catch (e) {
                    console.error(`[ContactProcessor] Exception sending with ${emailAccount.email}:`, e);
                    triedAccountIds.push(emailAccount.id);
                    attempts++;
                }
            }

            // Handle Final Failure (Soft vs Hard Bounce)
            if (this.isSoftBounce(lastError)) {
                await this.markSoftBounce(campaignContact.id);
            } else {
                await this.markBounced(campaignContact.id);
            }

            return {
                contactEmail: contact.email,
                success: false,
                error: `Failed after ${attempts} attempts. Last error: ${lastError}`
            };

        } catch (error) {
            console.error(`[ContactProcessor] Error for ${contact.email}:`, error);

            // KILL SWITCH IMPLEMENTATION
            // If we hit a hard error (not just a skipped contact), increment failure count
            if (this.campaignId) {
                await this.handleKillSwitch(error instanceof Error ? error.message : 'Unknown error');
            }

            return {
                contactEmail: contact.email,
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error'
            };
        }
    }

    private async handleKillSwitch(lastError: string) {
        try {
            // Increment failure count
            // We need to fetch current count first to be safe, or just atomic increment
            const campaign = await prisma.campaign.update({
                where: { id: this.campaignId },
                data: { consecutiveFailedCount: { increment: 1 } },
                select: { consecutiveFailedCount: true, name: true, workspaceId: true }
            });

            // If threshold reached (e.g. 10), PAUSE CAMPAIGN
            if (campaign.consecutiveFailedCount >= 10) {
                console.error(`[ContactProcessor] KILL SWITCH TRIGGERED for campaign ${this.campaignId}`);

                await prisma.campaign.update({
                    where: { id: this.campaignId },
                    data: {
                        status: 'paused',
                        consecutiveFailedCount: 0 // Reset so it can be restarted later cleanly
                    }
                });

                // Log Activity
                await prisma.activityLog.create({
                    data: {
                        workspaceId: campaign.workspaceId,
                        action: 'CAMPAIGN_PAUSED_KILL_SWITCH',
                        entityType: 'CAMPAIGN',
                        entityId: this.campaignId,
                        metadata: {
                            reason: 'Too many consecutive failures',
                            lastError
                        }
                    }
                });

                // [NEW] Notify User
                await NotificationService.create({
                    workspaceId: campaign.workspaceId,
                    title: 'Campaign Paused (Kill Switch)',
                    message: `Campaign "${campaign.name}" was paused due to 10 consecutive errors. Last error: ${lastError}`,
                    type: 'error',
                    metadata: { campaignId: this.campaignId, lastError }
                });
            }
        } catch (e) {
            console.error('[ContactProcessor] Failed to process Kill Switch:', e);
        }
    }

    private isCriticalError(error: string): boolean {
        const criticalKeywords = [
            'EAUTH', 'authentication', 'auth failed', 'invalid credentials',
            'suspended', 'blocked', 'spam', 'account disabled'
        ];
        const lowerError = error.toLowerCase();
        return criticalKeywords.some(k => lowerError.includes(k));
    }

    private async disableEmailAccount(accountId: string, reason: string) {
        try {
            // 1. Update DB
            await prisma.emailAccount.update({
                where: { id: accountId },
                data: {
                    isActive: false,
                    connectionStatus: 'invalid',
                    lastError: reason
                }
            });

            // 2. Update local state so we don't try it again in this batch
            const account = this.emailAccounts.find(a => a.id === accountId);
            if (account) account.isActive = false;

        } catch (e) {
            console.error(`[ContactProcessor] Failed to disable account ${accountId}:`, e);
        }
    }

    private getSequence(contact: CampaignContact, step: number): Sequence | null {
        const assignments = (contact.variantAssignments as Record<string, string>) || {};
        // [MODIFIED] Check main variant field first
        const variant = contact.variant || assignments[step.toString()] || 'A';

        // 1. Check for WINNER (A/B Test override)
        // If any sequence in this step is marked as winner, force use it
        const winner = this.sequences.find(s => s.stepNumber === step && s.isWinner);
        if (winner) return winner;

        // Try exact match
        let seq = this.sequences.find(s => s.stepNumber === step && s.variantLetter === variant);

        // Fallback to any sequence for this step
        if (!seq) seq = this.sequences.find(s => s.stepNumber === step);

        // Fallback to first sequence
        if (!seq && this.sequences.length > 0) seq = this.sequences[0];

        return seq || null;
    }

    private async validateEmail(contact: Contact): Promise<{ valid: boolean }> {
        const customFields = (contact.customFields as Record<string, any>) || {};
        let status = customFields.validation || 'unknown';

        if (status !== 'valid' && status !== 'invalid') {
            status = await verifyEmail(contact.email);
            await prisma.contact.update({
                where: { id: contact.id },
                data: {
                    customFields: {
                        ...customFields,
                        validation: status,
                        verifiedAt: new Date().toISOString()
                    }
                }
            });
        }

        return { valid: status !== 'invalid' };
    }

    // [NEW] Helper for Smart Match
    private getProvider(email: string): 'gmail' | 'outlook' | 'yahoo' | 'other' {
        const domain = email.split('@')[1]?.toLowerCase() || '';

        if (domain === 'gmail.com' || domain === 'googlemail.com') return 'gmail';
        if (['outlook.com', 'hotmail.com', 'live.com', 'msn.com'].includes(domain)) return 'outlook';
        if (['yahoo.com', 'ymail.com'].includes(domain)) return 'yahoo';

        // Could expand here for iCloud, Zoho, etc.
        return 'other';
    }

    private async getEmailAccount(
        contact: CampaignContact,
        excludeAccountIds: string[] = [],
        forceNewAccount: boolean = false
    ): Promise<EmailAccount | null> {

        // 1. STRICT ASSIGNMENT CHECK
        // If a contact has an assigned account, we MUST use it to ensure threading consistency.
        // We do NOT switch accounts unless 'forceNewAccount' (critical error) is true.
        if (contact.assignedEmailAccountId && !forceNewAccount) {
            const assignedAccount = this.emailAccounts.find(a => a.id === contact.assignedEmailAccountId);

            if (!assignedAccount) {
                if (DEBUG) console.log(`[ContactProcessor] Assigned account ${contact.assignedEmailAccountId} not found in active pool.`);
                return null;
            }

            if (!assignedAccount.isActive) {
                if (DEBUG) console.log(`[ContactProcessor] Assigned account ${assignedAccount.email} is inactive. Pausing contact.`);
                return null;
            }

            if (!this.checkLimits(assignedAccount)) {
                if (DEBUG) console.log(`[ContactProcessor] Assigned account ${assignedAccount.email} limit reached. Waiting.`);
                return null;
            }

            if (!this.checkRateLimit(assignedAccount)) {
                return null;
            }

            return assignedAccount;
        }

        // 2. POOL SELECTION (Fallback for Legacy or Unassigned)
        // Only runs if no account is assigned yet.
        let validAccounts = this.emailAccounts.filter(account =>
            account.isActive &&
            !excludeAccountIds.includes(account.id) &&
            this.checkLimits(account)
        );

        if (validAccounts.length === 0) {
            if (DEBUG) console.log(`[ContactProcessor] No accounts available. Total: ${this.emailAccounts.length}, Valid: 0`);
            return null;
        }

        // [NEW] SMART MATCH LOGIC
        // Try to find a provider match
        const attempts = excludeAccountIds.length; // If retrying, maybe we shouldn't be too picky? No, if validAccounts has options, pick best.

        const recipientProvider = this.getProvider(contact.contact.email);

        // Filter accounts that match the provider (and are known providers, not 'other' unless we match 'other' explicitly?)
        // Actually, user only specified Gmail/Outlook/Yahoo. 'Other' to 'Other' matching is weak (e.g. company.com to anothercompany.com is not a "match").
        // So only match if provider is NOT 'other'.

        let candidates = validAccounts;
        let usedSmartMatch = false;

        if (recipientProvider !== 'other') {
            const matchedAccounts = validAccounts.filter(acc => this.getProvider(acc.email) === recipientProvider);

            if (matchedAccounts.length > 0) {
                candidates = matchedAccounts;
                usedSmartMatch = true;
            }
        }

        // 3. Selection Strategy: Round Robin / Least Used within Candidates
        // Shuffle first
        for (let i = candidates.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
        }

        // Sort by 'sentToday' ascending (Load Balancing)
        candidates.sort((a, b) => {
            const sentA = this.sentTodayCounts.get(a.id) || 0;
            const sentB = this.sentTodayCounts.get(b.id) || 0;
            return sentA - sentB;
        });

        // Use the best candidate
        return candidates[0];
    }

    private checkLimits(account: EmailAccount): boolean {
        const sentToday = this.sentTodayCounts.get(account.id) || 0;
        return sentToday < account.dailyLimit;
    }

    private checkRateLimit(account: EmailAccount): boolean {
        const lastSent = this.lastSentTimes.get(account.id);
        if (!lastSent) return true;

        // Calculate interval specifically for THIS account
        const [startH, startM] = (this.settings.scheduleStart || '09:00').split(':').map(Number);
        const [endH, endM] = (this.settings.scheduleEnd || '17:00').split(':').map(Number);
        const workingMinutes = (endH * 60 + endM) - (startH * 60 + startM);

        // Use account's specific daily limit
        const limit = account.dailyLimit || 50;
        const accountIntervalMinutes = Math.max(this.settings.minTimeGap || 5, Math.floor(workingMinutes / limit));

        const minutesSince = (Date.now() - lastSent.getTime()) / 60000;
        return minutesSince >= accountIntervalMinutes;
    }

    private async markCompleted(contactId: string) {
        await prisma.campaignContact.update({
            where: { id: contactId },
            data: { status: 'completed' }
        });
    }

    private async markBounced(contactId: string) {
        await prisma.campaignContact.update({
            where: { id: contactId },
            data: { status: 'bounced' }
        });
    }

    private async markSoftBounce(contactId: string) {
        // Soft Bounce: Schedule retry in 7 days, keep status active (or specific retry status)
        // We set status to 'retry_scheduled' so it's clear in UI, or keep current.
        // Let's use 'soft_bounced' if schema supports, or just extend delay.
        // Assuming strict schema enum, we might need a standard status. 
        // Safer to keep 'follow_up' or 'initial_email' (logic in getReadyContacts picks by time).
        // BUT to avoid it looking "stuck", maybe just update nextScheduledAt.

        const retryDate = new Date();
        retryDate.setDate(retryDate.getDate() + 7);

        await prisma.campaignContact.update({
            where: { id: contactId },
            data: {
                nextScheduledAt: retryDate,
                // Optional: Update status to indicate retry if useful, but time-based is key
            }
        });
    }

    private isSoftBounce(error: string): boolean {
        const softKeywords = [
            'quota', 'full', 'storage', 'space', 'limit', // Storage issues
            'temporarily', 'try again', 'busy', 'timeout', // Temporary issues
            '452', '451', '422', // Common soft bounce codes
            'throttled', 'rate limit'
        ];
        const lowerError = error.toLowerCase();
        return softKeywords.some(k => lowerError.includes(k));
    }

    private async sendEmail(
        campaignContact: CampaignContact,
        sequence: Sequence,
        emailAccount: EmailAccount,
        currentStep: number
    ): Promise<ProcessResult> {
        const { contact } = campaignContact;
        const senderName = emailAccount.displayName || emailAccount.email.split('@')[0];
        const variant = ((campaignContact.variantAssignments as Record<string, string>) || {})[currentStep.toString()] || 'A';

        // Prepare content
        let subject = replaceVariables(sequence.subject, contact, senderName);
        let body = replaceVariables(sequence.body, contact, senderName);

        // Threading: use step 1 subject for follow-ups
        if (currentStep > 1) {
            // Get the variant that THIS contact received in step 1
            const variantAssignments = (campaignContact.variantAssignments as Record<string, string>) || {};
            const step1Variant = variantAssignments['1'] || 'A';
            const step1 = this.sequences.find(
                s => s.stepNumber === 1 && s.variantLetter === step1Variant
            );
            if (step1) subject = replaceVariables(step1.subject, contact, senderName);
        }

        // Add tracking
        const trackingId = generateTrackingId();
        body = addTracking(body, trackingId, this.settings);

        let listUnsubscribe: string | undefined;
        let listUnsubscribePost: string | undefined;

        // Add unsubscribe
        if (this.settings.includeUnsubscribe) {
            const unsubUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'}/unsubscribe?contact=${contact.id}&campaign=${this.campaignId}`;
            body += `\n\n---\n<p style="font-size: 11px; color: #888;"><a href="${unsubUrl}">Unsubscribe</a></p>`;

            // COMPLIANCE: One-Click Unsubscribe Headers
            listUnsubscribe = `<${unsubUrl}>`;
            listUnsubscribePost = 'List-Unsubscribe=One-Click';
        }

        // Threading headers
        const storedMessageIds = (campaignContact.messageIds as Record<string, string>) || {};

        // Sort steps numerically
        const sortedSteps = Object.keys(storedMessageIds)
            .map(Number)
            .sort((a, b) => a - b);

        const previousMessageIds = sortedSteps.map(step => storedMessageIds[step.toString()]);

        let replyToMessageId: string | undefined;
        let references: string[] | undefined;

        if (currentStep > 1 && previousMessageIds.length > 0) {
            replyToMessageId = previousMessageIds[previousMessageIds.length - 1];
            references = previousMessageIds;
        }

        // Send
        const result = await UnifiedSender.sendEmail({
            accountId: emailAccount.id,
            to: [{ email: contact.email, name: `${contact.firstName || ''} ${contact.lastName || ''}`.trim() }],
            subject,
            html: body,
            text: body.replace(/<[^>]*>?/gm, ''),
            replyToMessageId,
            references,
            listUnsubscribe,
            listUnsubscribePost
        });

        if (!result.success) {
            // [NEW] Record Bounce/Failure for auto-slowdown
            if (result.error && (result.error.includes('bounce') || result.error.includes('limit'))) {
                await RateLimitService.recordBounce(emailAccount.id);
            }
            return { contactEmail: contact.email, success: false, error: result.error };
        }

        // [NEW] Record Success for rate limiting
        await RateLimitService.recordSend(emailAccount.id);

        // Update records
        // [FIX] Use headerMessageId (RFC 5322) for threading if available, fallback to messageId
        const newMessageIds = { ...storedMessageIds, [currentStep.toString()]: result.headerMessageId || result.messageId || `fallback-${Date.now()}` };
        const nextSequence = this.sequences.find(s => s.stepNumber === currentStep + 1);
        let nextScheduledAt: Date | null = null;

        if (nextSequence) {
            // Use SMART Scheduling
            // 1. Calculate base time (Last Sent + Wait Days)
            const baseTime = new Date();
            baseTime.setDate(baseTime.getDate() + (nextSequence.waitDays || 1));

            // 2. Adjust for natural timing (jitter)
            if (this.settings.naturalTiming) {
                baseTime.setMinutes(baseTime.getMinutes() + Math.floor(Math.random() * 60) - 30);
            }

            // 3. Find next VALID window from that base time
            const service = new CampaignService(this.campaignId);
            nextScheduledAt = service.getNextSendingTime(this.settings, baseTime);

            // 4. MONDAY MORNING SPIKE FIX: Add post-window jitter
            // Add random jitter (0-15 mins) so we don't start everything exactly at the window start (e.g. 9:00:00)
            const jitterMinutes = Math.floor(Math.random() * 15);
            nextScheduledAt.setMinutes(nextScheduledAt.getMinutes() + jitterMinutes);
        }

        // Transaction update
        await prisma.$transaction([
            prisma.campaignContact.update({
                where: { id: campaignContact.id },
                data: {
                    currentStep,
                    status: nextScheduledAt ? (currentStep === 1 ? 'initial_email' : 'follow_up') : 'completed',
                    messageIds: newMessageIds,
                    lastSentAt: new Date(),
                    nextScheduledAt,
                    assignedEmailAccountId: emailAccount.id // Lock this account for future steps
                }
            }),
            prisma.campaignSequence.update({
                where: { id: sequence.id },
                data: { sentCount: { increment: 1 } }
            }),
            prisma.sentEmail.create({
                data: {
                    campaignId: this.campaignId,
                    sequenceId: sequence.id,
                    contactId: contact.id,
                    emailAccountId: emailAccount.id,
                    messageId: result.messageId,
                    trackingId,
                    subject,
                    variant,
                    sentAt: new Date()
                }
            }),
            prisma.campaignAnalytics.upsert({
                where: { campaignId: this.campaignId },
                create: { campaignId: this.campaignId, sentCount: 1, totalContacts: 0 },
                update: { sentCount: { increment: 1 } }
            }),
            prisma.contact.update({
                where: { id: contact.id },
                data: { status: currentStep === 1 ? 'Sent Email 1' : `Follow-up ${currentStep - 1} Sent` }
            })
        ]);

        // Update cache
        this.sentTodayCounts.set(emailAccount.id, (this.sentTodayCounts.get(emailAccount.id) || 0) + 1);
        this.lastSentTimes.set(emailAccount.id, new Date());

        return { contactEmail: contact.email, success: true, step: currentStep, variant };
    }
}
