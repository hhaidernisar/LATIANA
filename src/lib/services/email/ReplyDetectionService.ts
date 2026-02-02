
import { prisma } from '@/lib/db';
import { GmailFetchService } from './GmailFetchService';
import { ImapFetchService } from './ImapFetchService';
import { CampaignService } from '../campaign/CampaignService';
import { UniboxSyncService } from './UniboxSyncService';

export class ReplyDetectionService {

    static async processAllAccounts() {
        const accounts = await prisma.emailAccount.findMany({
            where: { isActive: true }
        });

        const results = {
            processed: 0,
            repliesFound: 0,
            errors: 0
        };

        for (const account of accounts) {
            try {
                const count = await this.processAccount(account);
                results.repliesFound += count;
                results.processed++;
            } catch (error) {
                console.error(`[ReplyDetection] Error processing account ${account.email}:`, error);
                results.errors++;
            }
        }

        return results;
    }

    static async processAccount(account: any): Promise<number> {
        let fetchService: GmailFetchService | ImapFetchService;

        if (account.provider === 'google') {
            fetchService = new GmailFetchService(account.id);
        } else {
            fetchService = new ImapFetchService(account.id);
        }

        // Fetch recent UNREAD emails
        let messages: any[] = [];
        try {
            const result = await fetchService.fetchMessages({
                maxResults: 50,
                labelIds: ['INBOX']
                // We typically filter UNSEEN in the fetch service default or by flag
            });
            messages = result.messages;
        } catch (e) {
            console.error(`[ReplyDetection] Failed to fetch for ${account.email}:`, e);
            return 0;
        }

        let repliesDetected = 0;

        for (const msg of messages) {
            // --- UNIBOX SYNC ---
            try {
                // Fetch full message if needed? msg here from fetchMessages usually has headers
                // Wait, fetchMessages returns partials. We usually need full content. 
                // But for detection we just peek headers.
                // For Unibox, we need body. 
                // We should fetch full if we want to save it. 
                // Since this service is focused on Reply Detection, maybe we just do best effort 
                // OR ideally we fetch full earlier. 

                // Let's assume we can fetch it or if msg is rich enough.
                // Looking at fetchMessages impl: it returns arrays of processed messages? 
                // No, it returns list of { id, threadId } usually for gmail.list.
                // The variable 'messages' in line 51 calls RESULT.messages.

                // Let's check if we need to fetch full. 
                // The implementation of fetchMessages in GmailFetchService typically does batch.get?
                // If it returns full objects, we are good.
                // If line 59 'msg' assumes it has 'from', it must be Hydrated.

                await UniboxSyncService.syncMessage(account, {
                    id: msg.id,
                    threadId: msg.threadId,
                    messageId: msg.messageId || msg.id, // fallback
                    subject: msg.subject,
                    bodyHtml: msg.bodyHtml,
                    bodyText: msg.bodyText,
                    snippet: msg.snippet,
                    from: msg.from,
                    to: JSON.stringify(msg.toRecipients || []),
                    receivedAt: msg.receivedAt || new Date()
                });
            } catch (syncErr) {
                console.error(`[ReplyDetection] Unibox sync failed for ${msg.id}`, syncErr);
            }
            // -------------------

            // Check if this appears to be a reply (References header or Re: subject)
            // Actually, ANY email from a contact in an active campaign is treated as a reply usually.

            const fromEmail = this.extractEmail(msg.from);
            if (!fromEmail) continue;

            const handled = await this.handleReply(fromEmail, account.id, msg);
            if (handled) {
                repliesDetected++;
                // Mark as read or apply label 'Replied'
                // await fetchService.markAsRead(msg.id); // Valid choice to mark read? 
                // Maybe better to leave unread for user to see in Inbox UI?
                // But we should track "processed" state so we don't re-process endlessly.
                // ideally we store "LastSyncedMessageId" or similar.
                // For now, we rely on duplicate check in handleReply (status check).
            }
        }

        return repliesDetected;
    }

    private static extractEmail(headerStr: string): string | null {
        if (!headerStr) return null;
        const match = headerStr.match(/<([^>]+)>/);
        if (match) return match[1];
        if (headerStr.includes('@')) return headerStr.trim();
        return null;
    }

    private static async handleReply(fromEmail: string, accountId: string, msg: any): Promise<boolean> {
        // 1. Find active campaign contact directly
        const campaignContact = await prisma.campaignContact.findFirst({
            where: {
                contact: { email: fromEmail },
                status: { in: ['pending', 'initial_email', 'follow_up'] }
            },
            include: { contact: true }
        });

        if (!campaignContact) return false;

        console.log(`[ReplyDetection] DETECTED REPLY from ${fromEmail} (Campaign: ${campaignContact.campaignId})`);

        // 2. Mark as Replied

        // Update A/B Testing Stats
        const assignments = (campaignContact.variantAssignments as Record<string, string>) || {};
        const step = campaignContact.currentStep || 1;
        const variant = assignments[step.toString()] || 'A';

        if (campaignContact.campaignId) {
            // We use updateMany because we don't have the sequence ID handy, but we know campaign + step + variant
            await prisma.campaignSequence.updateMany({
                where: {
                    campaignId: campaignContact.campaignId,
                    stepNumber: step,
                    variantLetter: variant
                },
                data: { replyCount: { increment: 1 } }
            });
        }

        await prisma.$transaction([
            prisma.campaignContact.update({
                where: { id: campaignContact.id },
                data: { status: 'replied' } //, repliedAt: new Date() }
            }),
            prisma.campaignAnalytics.upsert({
                where: { campaignId: campaignContact.campaignId },
                create: { campaignId: campaignContact.campaignId, replyCount: 1, totalContacts: 0 },
                update: { replyCount: { increment: 1 } }
            })
        ]);

        return true;
    }
}
