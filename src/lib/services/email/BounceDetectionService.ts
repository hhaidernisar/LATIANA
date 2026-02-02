
import { prisma } from '@/lib/db';
import { EmailStatsService } from '@/lib/services/analytics/EmailStatsService';
import { GmailFetchService } from './GmailFetchService';
import { ImapFetchService } from './ImapFetchService';
import { simpleParser } from 'mailparser';

type BounceType = 'hard' | 'soft';

const BOUNCE_SUBJECTS = [
    'Undeliverable',
    'Delivery Status Notification',
    'Delivery Failure',
    'Returned mail',
    'Mail delivery failed',
    'Message not delivered',
    'Access denied',
    'Rejected',
    'Bounced',
    'Permanent Failure'
];

const HARD_BOUNCE_PATTERNS = [
    '550', '5.1.1', '5.2.1', '5.7.1', // Common hard bounce codes
    'user unknown',
    'address rejected',
    'recipient rejected',
    'mailbox invalid',
    'account disabled',
    'does not exist',
    'permanent failure'
];

const SOFT_BOUNCE_PATTERNS = [
    '421', '450', '451', '452',
    'mailbox full',
    'quota exceeded',
    'try again later',
    'timeout',
    'too many connections',
    'temporary failure'
];

const BOUNCE_SENDERS = [
    'mailer-daemon',
    'postmaster',
    'no-reply', // Sometimes used by exchange
    'microsoftoutlook'
];

export class BounceDetectionService {

    /**
     * Run bounce detection for all active email accounts
     */
    static async processAllAccounts() {
        const accounts = await prisma.emailAccount.findMany({
            where: { isActive: true }
        });

        const results = {
            processed: 0,
            bouncesFound: 0,
            errors: 0
        };

        for (const account of accounts) {
            try {
                const count = await this.processAccount(account);
                results.bouncesFound += count;
                results.processed++;
            } catch (error) {
                console.error(`[BounceService] Error processing account ${account.email}:`, error);
                results.errors++;
            }
        }

        return results;
    }

    /**
     * Process a single account
     */
    static async processAccount(account: any): Promise<number> {
        let fetchService: GmailFetchService | ImapFetchService;

        if (account.provider === 'google') {
            fetchService = new GmailFetchService(account.id);
        } else {
            fetchService = new ImapFetchService(account.id);
        }

        // We search for UNREAD messages matching bounce criteria
        // Note: IMAP search is limited. We might just fetch recent unread and filter in memory.
        // Fetching last 50 unread seems safe for a periodic job.

        let messages: any[] = [];
        try {
            const result = await fetchService.fetchMessages({
                maxResults: 50,
                labelIds: ['INBOX'], // Defaults to UNSEEN usually in impl
                // Query is hard to normalize across Gmail/IMAP.
                // We will filter in memory for safety.
            });
            messages = result.messages;
        } catch (e) {
            console.error(`[BounceService] Failed to fetch for ${account.email}:`, e);
            return 0;
        }

        let bouncesDetected = 0;

        for (const msg of messages) {
            // 1. Check if it looks like a bounce
            if (!this.isBounceMessage(msg)) {
                continue;
            }

            // 2. Determine Bounce Type (Hard vs Soft)
            const bounceType = this.classifyBounce(msg);

            // 3. Parse body to find the failed email address
            const failedEmail = await this.extractFailedEmail(msg);

            if (failedEmail) {
                // 4. Update Contact Logic
                const handled = await this.handleBounce(failedEmail, account.id, msg, bounceType, account.workspaceId);
                if (handled) {
                    bouncesDetected++;
                    // Mark as read so we don't re-process
                    await fetchService.markAsRead(msg.id);
                }
            }
        }

        return bouncesDetected;
    }

    public static isBounceMessage(msg: any): boolean {
        const subject = (msg.subject || '').toLowerCase();
        const from = (msg.from || '').toLowerCase();
        const body = (msg.body || msg.snippet || '').toLowerCase();

        const subjectMatch = BOUNCE_SUBJECTS.some(s => subject.includes(s.toLowerCase()));
        const fromMatch = BOUNCE_SENDERS.some(s => from.includes(s.toLowerCase()));

        // Check for any bounce pattern (hard or soft)
        const bodyHardMatch = HARD_BOUNCE_PATTERNS.some(p => body.includes(p.toLowerCase()));
        const bodySoftMatch = SOFT_BOUNCE_PATTERNS.some(p => body.includes(p.toLowerCase()));

        return subjectMatch || fromMatch || bodyHardMatch || bodySoftMatch;
    }

    public static classifyBounce(msg: any): BounceType {
        const body = (msg.body || msg.snippet || '').toLowerCase();

        // Check for Hard Bounce patterns first (more critical)
        if (HARD_BOUNCE_PATTERNS.some(p => body.includes(p.toLowerCase()))) {
            return 'hard';
        }

        // Check for Soft Bounce patterns
        if (SOFT_BOUNCE_PATTERNS.some(p => body.includes(p.toLowerCase()))) {
            return 'soft';
        }

        // Default to hard if we detected it as a bounce but unsure (safe default to avoid spam)
        // Or default to soft?
        // Let's default to 'hard' if it matched BOUNCE_SUBJECTS but we couldn't find specific code, 
        // to be safe and stop sending.
        return 'hard';
    }

    public static async extractFailedEmail(msg: any): Promise<string | null> {
        // Strategy: Look for "Final-Recipient: rfc822; email@domain.com"
        // Or look for simple email regex in the body
        // We prioritize finding a contact that actually exists in our DB.

        const body = msg.body || msg.snippet || '';

        // Regex for emails
        const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
        const matches = body.match(emailRegex);

        if (!matches) return null;

        // Filter out our own email (the sender)
        // We don't have the sender email handy in static context easily, but we can verify against DB.

        // Check DB for any user with these emails
        // We want to find a contact that is in 'active' or 'pending' state ideally?
        // Actually, just find any contact.

        // Optimization: Dedupe matches
        const uniqueEmails: string[] = Array.from(new Set(matches || []));

        for (const email of uniqueEmails) {
            const contact = await prisma.contact.findFirst({
                where: {
                    email: email,
                    // Optional: only match if they have a campaign contact associated?
                },
                select: { id: true, email: true }
            });

            if (contact) {
                return contact.email;
            }
        }

        return null;
    }

    public static async handleBounce(
        contactEmail: string,
        emailAccountId: string,
        msg: any,
        bounceType: BounceType,
        workspaceId: string // [NEW]
    ): Promise<boolean> {
        // 1. Find the contact
        const contact = await prisma.contact.findFirst({
            where: { email: contactEmail }
        });

        if (!contact) return false;

        const now = new Date();

        if (bounceType === 'hard') {
            // Hard Bounce: Permanent Failure
            // Mark contact as bounced, stop all campaigns
            await prisma.$transaction([
                prisma.contact.update({
                    where: { id: contact.id },
                    data: { status: 'bounced' }
                }),
                prisma.campaignContact.updateMany({
                    where: { contactId: contact.id },
                    data: { status: 'bounced' }
                })
            ]);
            console.log(`[BounceService] Hard Bounce parsed for ${contactEmail}. Contact invalidated.`);

            // Emit Event (Hard Bounce)
            try {
                const { getSocket } = require('@/lib/socket');
                const io = getSocket();
                if (io) {
                    io.to(`workspace:${workspaceId}`).emit('campaign:bounced', {
                        contactId: contact.id,
                        email: contact.email,
                        type: 'hard',
                        timestamp: new Date().toISOString()
                    });
                }
            } catch (e) {
                console.error('[BounceService] Socket emit failed', e);
            }

        } else {
            // Soft Bounce: Temporary Failure
            // Retry later (e.g., 24 hours). Keep contact active, but reschedule pending items.
            // We do NOT mark contact as 'bounced' because that would stop everything permanently.

            const retryTime = new Date(now.getTime() + 24 * 60 * 60 * 1000); // +24 hours

            // Find active/pending campaign contacts for this contact
            await prisma.campaignContact.updateMany({
                where: {
                    contactId: contact.id,
                    status: { in: ['pending', 'active'] }
                },
                data: {
                    nextScheduledAt: retryTime
                    // We keep status as is, so it gets picked up later
                }
            });
            console.log(`[BounceService] Soft Bounce parsed for ${contactEmail}. Rescheduled for ${retryTime.toISOString()}.`);
        }

        // Track Daily Stats (Bounce) - we track all bounces for stats
        const statsService = new EmailStatsService();
        await statsService.trackBounce(emailAccountId);

        return true;
    }
}
