import { prisma } from '@/lib/db';
import { EmailAccount } from '@prisma/client';
import { getSocket } from '@/lib/socket';

export interface SyncMessageData {
    id: string; // Fetcher's ID (e.g., Gmail ID)
    threadId: string;
    messageId: string; // Internet Message ID
    subject: string;
    bodyHtml?: string;
    bodyText?: string;
    snippet?: string;
    from: string;
    to: string; // JSON or string of recipients
    cc?: string;
    bcc?: string;
    receivedAt: Date;
    references?: string[];
    inReplyTo?: string;
    attachments?: any[];
}

export class UniboxSyncService {

    /**
     * Syncs a single message to the Unibox system.
     * Idempotent: checks for existing messageId/externalId.
     * Creates matching Conversation if needed.
     */
    /**
     * Syncs a single message to the Unibox system.
     * Idempotent: checks for existing messageId/externalId.
     * Creates matching Conversation if needed.
     */
    static async syncMessage(account: EmailAccount, msg: SyncMessageData) {
        if (!msg.messageId) {
            console.warn('[UniboxSync] Skipping message with no Message-ID');
            return null;
        }

        // 1. Check if message already exists
        const existingMessage = await prisma.uniboxMessage.findUnique({
            where: { messageId: msg.messageId }
        });

        if (existingMessage) {
            return existingMessage;
        }

        // 2. Identify the lead/contact
        const fromEmail = this.extractEmail(msg.from);
        const contact = await prisma.contact.findFirst({
            where: {
                workspaceId: account.workspaceId,
                email: fromEmail || ''
            }
        });

        // 3. Find or Create Conversation (Enhanced Threading)
        const conversationId = await this.findConversationForMessage(account, msg, fromEmail);

        let conversation;
        if (conversationId) {
            // Update existing
            conversation = await prisma.uniboxConversation.update({
                where: { id: conversationId },
                data: {
                    lastMessageAt: msg.receivedAt,
                    lastMessagePreview: msg.snippet || '',
                    lastMessageDirection: 'inbound',
                    unreadCount: { increment: 1 },
                    totalMessages: { increment: 1 },
                }
            });
            console.log(`[UniboxSync] Threading: Matched message ${msg.messageId} to conversation ${conversation.id}`);
        } else {
            // Create new
            conversation = await prisma.uniboxConversation.create({
                data: {
                    workspaceId: account.workspaceId,
                    emailAccountId: account.id,
                    leadEmail: fromEmail || msg.from,
                    leadId: (contact?.id || undefined) as any,
                    lastMessageAt: msg.receivedAt,
                    lastMessagePreview: msg.snippet || '',
                    lastMessageDirection: 'inbound',
                    unreadCount: 1,
                    totalMessages: 1,
                    status: 'open',
                    priority: 'normal'
                }
            });
            console.log(`[UniboxSync] Threading: Created NEW conversation ${conversation.id} for message ${msg.messageId}`);
        }

        // 3.5 Check if this is a CAMPAIGN REPLY
        // We check if the In-Reply-To matches a SentEmail from a campaign
        let campaignId: string | null = null;
        if (msg.inReplyTo) {
            const sentEmail = await prisma.sentEmail.findFirst({
                where: { messageId: msg.inReplyTo, type: 'campaign' }
            });

            if (sentEmail && sentEmail.campaignId) {
                campaignId = sentEmail.campaignId;

                // Update Conversation to link to campaign if not already
                if (!conversation.campaignId) {
                    await prisma.uniboxConversation.update({
                        where: { id: conversation.id },
                        data: { campaignId: sentEmail.campaignId }
                    });
                }

                // Update Campaign Contact Status to 'replied'
                if (sentEmail.contactId) {
                    await prisma.campaignContact.updateMany({
                        where: {
                            campaignId: sentEmail.campaignId,
                            contactId: sentEmail.contactId
                        },
                        data: {
                            status: 'replied',
                            repliedAt: new Date()
                        }
                    });

                    // Update Analytics (use upsert to handle missing record)
                    await prisma.campaignAnalytics.upsert({
                        where: { campaignId: sentEmail.campaignId },
                        create: {
                            campaignId: sentEmail.campaignId,
                            replyCount: 1,
                            sentCount: 0,
                            openCount: 0,
                            clickCount: 0,
                            bounceCount: 0
                        },
                        update: { replyCount: { increment: 1 } }
                    });
                    // Update A/B Testing Stats
                    if (sentEmail.sequenceId) {
                        await prisma.campaignSequence.update({
                            where: { id: sentEmail.sequenceId },
                            data: { replyCount: { increment: 1 } }
                        });
                    }

                    // REAL-TIME UPDATE
                    try {
                        const io = getSocket();
                        if (io) {
                            io.to(`workspace:${account.workspaceId}`).emit('campaign:replied', {
                                campaignId: sentEmail.campaignId,
                                contactId: sentEmail.contactId,
                                sentEmailId: sentEmail.id,
                                timestamp: new Date().toISOString(),
                                threadId: conversation.id
                            });
                        }
                    } catch (e) {
                        console.error('[UniboxSync] Socket emit failed', e);
                    }
                }
            }
        }

        // EMIT EVENT: Thread Updated / Created
        try {
            const io = getSocket();
            if (io) {
                io.to(`workspace:${account.workspaceId}`).emit('thread:update', {
                    threadId: conversation.id, // Unibox Conversation ID
                    accountId: account.id,
                    lastMessageAt: msg.receivedAt,
                    snippet: msg.snippet,
                    unreadCount: conversation.unreadCount
                });
            }
        } catch (e) {
            console.error('[UniboxSync] Failed to emit thread:update', e);
        }

        // 4. Create Message
        const message = await prisma.uniboxMessage.create({
            data: {
                conversationId: conversation.id,
                workspaceId: account.workspaceId,
                emailAccountId: account.id,
                messageId: msg.messageId,
                threadId: msg.threadId,
                inReplyTo: msg.inReplyTo,
                references: msg.references || [], // Store references for future matching
                direction: 'inbound',
                fromEmail: fromEmail || msg.from,
                fromName: this.extractName(msg.from),
                toEmails: msg.to,
                ccEmails: msg.cc,
                bccEmails: msg.bcc,
                subject: msg.subject,
                bodyHtml: msg.bodyHtml,
                bodyText: msg.bodyText,
                bodyPreview: msg.snippet,
                receivedAt: msg.receivedAt,
                sentAt: msg.receivedAt,
                status: 'delivered',
                isRead: false
            }
        });

        // EMIT EVENT: New Message
        try {
            const io = getSocket();
            if (io) {
                io.to(`workspace:${account.workspaceId}`).emit('email:new', {
                    ...message,
                    date: message.receivedAt, // Map for frontend compatibility
                    isUnread: true,
                    hasAttachments: (msg.attachments && msg.attachments.length > 0) || false,
                    accountEmail: account.email
                });
            }
        } catch (e) {
            console.error('[UniboxSync] Failed to emit email:new', e);
        }

        return message;
    }

    /**
     * Core Threading Algorithm
     * Prioritizes Headers > References > Fuzzy Subject
     */
    private static async findConversationForMessage(
        account: EmailAccount,
        msg: SyncMessageData,
        senderEmail: string | null
    ): Promise<string | null> {

        // Strategy 1: Header Matching (References / In-Reply-To)
        // Check if this message explicitly replies to a known message ID in our DB
        const references = [...(msg.references || [])];
        if (msg.inReplyTo) references.push(msg.inReplyTo);

        if (references.length > 0) {
            // Find any message in our DB that matches one of these IDs
            const parentMessage = await prisma.uniboxMessage.findFirst({
                where: {
                    workspaceId: account.workspaceId,
                    emailAccountId: account.id, // Scoped to account
                    messageId: { in: references }
                },
                select: { conversationId: true }
            });

            if (parentMessage) {
                console.log(`[UniboxSync] Threading: Match by Reference/In-Reply-To`);
                return parentMessage.conversationId;
            }
        }

        // Strategy 2: Provider Thread ID (e.g. Gmail Thread ID)
        // Only if exact match on external thread ID
        if (msg.threadId) {
            const threadMatch = await prisma.uniboxMessage.findFirst({
                where: {
                    workspaceId: account.workspaceId,
                    emailAccountId: account.id,
                    threadId: msg.threadId
                },
                select: { conversationId: true }
            });

            if (threadMatch) {
                console.log(`[UniboxSync] Threading: Match by Provider Thread ID`);
                return threadMatch.conversationId;
            }
        }

        // Strategy 3: Fuzzy Subject Matching
        // Group by participant (Lead Email) + Subject Similarity
        if (senderEmail) {
            // Normalize current subject
            const normalizedSubject = this.normalizeSubject(msg.subject);

            // Find conversations with this lead
            // We look for conversations where this email is the "Lead" OR strictly involved?
            // UniboxConversation assumes `leadEmail` is the main counterparty.
            // If sender is NOT the lead (e.g. it's us replying, or a CC), this might fail if we only check `leadEmail`.
            // But usually Sync is for INBOUND. So Sender IS Lead.

            const candidates = await prisma.uniboxConversation.findMany({
                where: {
                    workspaceId: account.workspaceId,
                    emailAccountId: account.id,
                    leadEmail: senderEmail,
                    status: { not: 'archived' } // Optimization: Don't revive ancient archived threads? Or SHOULD we?
                    // Let's search all for correctness, but maybe limit by date?
                },
                orderBy: { lastMessageAt: 'desc' },
                take: 5 // Check last 5 active threads for this person
            });

            for (const conv of candidates) {
                // We need to check the subject of the LAST message or the CONVERSATION subject?
                // Conversation doesn't strictly have a subject field in current schema shown above, 
                // but we added it in Create logic block above. Assuming schema supports it or we check messages.
                // Let's assume we need to fetch the last message to check subject if convo.subject missing.

                // Let's assume we added `subject` to UniboxConversation schema? 
                // If not, we fetch the last message.
                // For safety, let's fetch last message of candidate.
                const lastMsg = await prisma.uniboxMessage.findFirst({
                    where: { conversationId: conv.id },
                    orderBy: { receivedAt: 'desc' }
                });

                if (lastMsg) {
                    const candidateSubject = this.normalizeSubject(lastMsg.subject || '');
                    if (candidateSubject === normalizedSubject) {
                        console.log(`[UniboxSync] Threading: Match by Subject Similarity ("${normalizedSubject}")`);
                        return conv.id;
                    }
                }
            }
        }

        return null;
    }

    private static normalizeSubject(subject: string): string {
        if (!subject) return '';
        return subject
            .toLowerCase()
            .replace(/^(re|fwd|fw|aw|rv):\s*/i, '') // Remove prefixes
            .replace(/\s+/g, ' ') // Collapse whitespace
            .trim();
    }

    /**
     * Merge two threads into one. 
     * Moves all messages from source to target and deletes source.
     */
    static async mergeThreads(targetConvId: string, sourceConvId: string) {
        if (targetConvId === sourceConvId) return;

        await prisma.$transaction(async (tx) => {
            // 1. Move messages
            await tx.uniboxMessage.updateMany({
                where: { conversationId: sourceConvId },
                data: { conversationId: targetConvId }
            });

            // 2. Recalculate stats for target
            const count = await tx.uniboxMessage.count({ where: { conversationId: targetConvId } });

            // 3. Delete source
            await tx.uniboxConversation.delete({ where: { id: sourceConvId } });

            // 4. Update target counts
            await tx.uniboxConversation.update({
                where: { id: targetConvId },
                data: { totalMessages: count }
            });
        });
        console.log(`[UniboxSync] Merged thread ${sourceConvId} into ${targetConvId}`);
    }

    private static extractEmail(str: string): string | null {
        if (!str) return null;
        const match = str.match(/<([^>]+)>/);
        return match ? match[1].toLowerCase() : (str.includes('@') ? str.toLowerCase() : null);
    }

    private static extractName(str: string): string | null {
        if (!str) return null;
        // "Name <email>" -> "Name"
        const match = str.match(/^"?([^"<]+)"?\s*</);
        return match ? match[1].trim() : null;
    }
}
