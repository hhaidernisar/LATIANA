import { prisma } from '@/lib/db';
import { sendEmail } from '@/lib/email';
import { EmailAccount } from '@prisma/client';
import { WarmupConversationService } from './WarmupConversationService';
import { QuotaService } from '@/lib/services/sending/QuotaService';
import { GmailFetchService } from '@/lib/services/email/GmailFetchService';
import { ImapFetchService } from '@/lib/services/email/ImapFetchService';
import { UnifiedSender } from '@/lib/services/sending/UnifiedSender';
import { replaceVariables } from '@/lib/services/campaign/CampaignService';

export interface WarmupResult {
    email: string;
    status: 'sent' | 'skipped' | 'error' | 'daily_limit_reached' | 'quota_exceeded';
    messageId?: string;
    recipient?: string;
    error?: string;
    target?: number;
    sent?: number;
}

export class WarmupEngine {
    private static conversationService = new WarmupConversationService();

    /**
     * Calculate the target daily volume based on the warmup day count.
     */
    static calculateDailyTarget(dayCount: number, maxDaily: number = 50): number {
        let target;
        if (dayCount <= 7) {
            target = Math.floor(Math.pow(1.5, dayCount) * 2);
        } else if (dayCount <= 21) {
            target = Math.floor(20 + (dayCount - 7) * 2);
        } else {
            target = maxDaily;
        }
        return Math.min(target, maxDaily);
    }

    /**
     * Process a single warmup cycle for a batch of accounts.
     * Ideally called via Cron.
     */
    static async processBatch(): Promise<WarmupResult[]> {
        const results: WarmupResult[] = [];

        // 1. Fetch active warming accounts
        const accounts = await prisma.emailAccount.findMany({
            where: { isActive: true, isWarming: true }
        });

        if (accounts.length === 0) return [];

        // 2. Pool = All active warming accounts
        const pool = accounts;

        // 3. Process each account
        for (const account of accounts) {
            try {
                // 1. INTERACTION PHASE (Rescue & Reply)
                // We do this BEFORE sending to behave like a human (check mail first)
                await this.performInteractions(account, pool);

                // 2. SEND PHASE
                const result = await this.processAccount(account, pool);
                if (result) results.push(result);
            } catch (err) {
                console.error(`Error processing warmup for ${account.email}:`, err);
                results.push({
                    email: account.email,
                    status: 'error',
                    error: err instanceof Error ? err.message : 'Unknown error'
                });
            }
        }

        return results;
    }

    /**
     * Perform Inbox/Spam checks, Rescue, and Replies
     */
    static async performInteractions(account: EmailAccount, pool: EmailAccount[]) {
        try {
            const peerEmails = pool.filter(a => a.id !== account.id).map(a => a.email);
            if (peerEmails.length === 0) return;

            let fetcher: GmailFetchService | ImapFetchService;
            if (account.provider === 'gmail') {
                fetcher = new GmailFetchService(account.id);
            } else {
                fetcher = new ImapFetchService(account.id);
            }

            // Construct query: "is:unread from:{email1} OR from:{email2} ..."
            // Note: IMAP fetcher handles basic 'from:' extraction
            const fromQuery = peerEmails.slice(0, 20).map(e => `from:${e}`).join(' OR ');

            // 1. INBOX Check (Normal Interactions)
            // Gmail supports detailed query in API. IMAP supports minimal.
            // Our ImapFetchService maps 'from:' manually.
            await this.processInteractionBatch(fetcher, account.id, `is:unread label:INBOX (${fromQuery})`, false);

            // 2. SPAM Check (Rescue)
            const spamLabel = account.provider === 'gmail' ? 'SPAM' : await (fetcher as ImapFetchService).getSpamLabel();
            await this.processInteractionBatch(fetcher, account.id, `is:unread label:${spamLabel} (${fromQuery})`, true, spamLabel);

        } catch (error) {
            console.error(`[WarmupEngine] Interaction error for ${account.email}:`, error);
        }
    }

    private static async processInteractionBatch(
        fetcher: GmailFetchService | ImapFetchService,
        accountId: string,
        query: string,
        isSpam: boolean,
        spamLabelName?: string
    ) {
        try {
            const { messages } = await fetcher.fetchMessages({
                query,
                maxResults: 5,
                labelIds: isSpam && spamLabelName ? [spamLabelName] : ['INBOX'] // Hint for IMAP folder open
            });

            for (const msgRef of messages) {
                const msg = await fetcher.fetchMessageById(msgRef.id);
                if (!msg) continue;

                // RESCUE FROM SPAM
                if (isSpam) {
                    console.log(`[WarmupEngine] RESCUING spam email from ${msg.from} for ${accountId}`);

                    if (fetcher instanceof GmailFetchService) {
                        await fetcher.modifyLabels(msg.id, ['INBOX'], ['SPAM']);
                    } else if (fetcher instanceof ImapFetchService) {
                        // Use our new move capability
                        await fetcher.moveMessage(msg.id, 'INBOX');
                    }

                    // Star it to boost reputation
                    if (fetcher instanceof GmailFetchService) {
                        await fetcher.modifyLabels(msg.id, ['STARRED'], []);
                    }
                }

                // ACTION 1: Mark as Read
                await fetcher.markAsRead(msg.id);

                // ACTION 2: Reply (15% chance)
                if (Math.random() < 0.15) {
                    await this.sendReply(accountId, msg);
                }
            }
        } catch (error) {
            // Ignore specific batch errors
        }
    }

    private static async sendReply(accountId: string, originalMsg: any) {
        const replyTemplates = [
            "{Thanks|Thank you} for the {update|info}.",
            "{Noted|Got it}, {thanks|cheers}.",
            "{Sounds good|Looks good} to me.",
            "I will {check|look into} this {shortly|soon}.",
            "{Confirmed|Received}, thanks."
        ];
        const rawTemplate = replyTemplates[Math.floor(Math.random() * replyTemplates.length)];
        const body = replaceVariables(rawTemplate, {});

        const fromMatch = originalMsg.from.match(/<(.+)>/);
        const toEmail = fromMatch ? fromMatch[1] : originalMsg.from;

        await UnifiedSender.sendEmail({
            accountId,
            to: [{ email: toEmail }],
            subject: `Re: ${originalMsg.subject}`,
            html: body,
            text: body,
            replyToMessageId: originalMsg.messageId
        });
        console.log(`[WarmupEngine] Sent reply to ${toEmail}`);
    }

    /**
     * Process warmup sending logic for a single account.
     */
    static async processAccount(account: EmailAccount, pool: EmailAccount[]): Promise<WarmupResult | null> {
        // A. Check Overall Quota (Account Level)
        const quota = await QuotaService.checkWarmupQuota(account);
        if (!quota.canSend) {
            return {
                email: account.email,
                status: 'daily_limit_reached',
                error: 'Hard daily limit reached'
            };
        }

        // B. Calculate Warmup Specific Target
        const dayCount = account.warmupDayCount || 0;
        const dailyTarget = this.calculateDailyTarget(dayCount, 50); // Default max 50 if not set on account

        // C. Check sent today
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const sentToday = await prisma.sentEmail.count({
            where: {
                emailAccountId: account.id,
                sentAt: { gte: today },
                type: 'warmup' // Count ONLY warmup emails towards the warmup target
            }
        });

        if (sentToday >= dailyTarget) {
            return {
                email: account.email,
                status: 'daily_limit_reached', // Technically "Warmup Target Reached"
                target: dailyTarget,
                sent: sentToday
            };
        }

        // D. Send ONE email per cron tick
        const candidates = pool.filter(p => p.id !== account.id);
        if (candidates.length === 0) return { email: account.email, status: 'skipped', error: 'No peer accounts available' };

        const recipient = candidates[Math.floor(Math.random() * candidates.length)];

        // Use AI to generate content
        const { subject, body } = await this.conversationService.generateConversationStarter();

        // E. Send
        const sendResult = await sendEmail(account.id, {
            to: recipient.email,
            subject,
            html: `<p>${body.replace(/\n/g, '<br>')}</p>`,
            text: body,
            headers: {
                'X-Warmup': 'true',
                'X-Warmup-Pool': 'true'
            }
        });

        if (!sendResult.success) {
            return {
                email: account.email,
                status: 'error',
                recipient: recipient.email,
                error: sendResult.error
            };
        }

        // F. Log to DB
        if (sendResult.messageId) {
            await prisma.sentEmail.create({
                data: {
                    emailAccountId: account.id,
                    messageId: sendResult.messageId,
                    subject: subject,
                    sentAt: new Date(),
                    type: 'warmup',
                }
            });
        }

        // G. Update Stats
        await this.updateStats(account);

        return {
            email: account.email,
            status: 'sent',
            recipient: recipient.email,
            messageId: sendResult.messageId
        };
    }

    private static async updateStats(account: EmailAccount) {
        // Increment warmingEmailsSent
        const newTotal = (account.warmingEmailsSent || 0) + 1;

        // Simple heuristic for health score based on total volume
        // Matches HEALTH_SCORE_THRESHOLDS in emailAccount.ts
        let healthScore = 100; // 'new'
        if (newTotal > 500) healthScore = 90; // 'excellent'
        else if (newTotal > 200) healthScore = 70; // 'good'
        else if (newTotal > 50) healthScore = 50;  // 'average'

        await prisma.emailAccount.update({
            where: { id: account.id },
            data: {
                warmingEmailsSent: newTotal,
                healthScore,
                sentToday: { increment: 1 } // Ensure we track it in the account record too
            }
        });
    }
}
