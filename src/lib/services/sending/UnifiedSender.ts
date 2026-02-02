import { prisma } from '@/lib/prisma';
import { GmailSendService } from '../email/GmailSendService';
import { OutlookSendService } from '../email/OutlookSendService';
import { SmtpSendService } from '../email/SmtpSendService';

interface SendOptions {
    accountId: string;
    to: { email: string; name?: string }[];
    cc?: { email: string; name?: string }[];
    bcc?: { email: string; name?: string }[];
    subject: string;
    html: string;
    text?: string;
    replyTo?: string; // [NEW] Override Reply-To
    fromName?: string; // [NEW] Override From Name
    replyToMessageId?: string; // For threading
    references?: string[];
    attachments?: {
        filename: string;
        content: string; // Base64
        contentType: string;
    }[];
    listUnsubscribe?: string | string[]; // URL(s) or mailto
    listUnsubscribePost?: string; // "List-Unsubscribe=One-Click"
    // Optimization for Batch/Worker
    account?: any; // Pass fully loaded Prisma EmailAccount object
    skipLogging?: boolean; // If true, caller handles DB writes (SentEmail, AccountStats)
}

export type UnifiedSendResult =
    | { success: true; messageId?: string; headerMessageId?: string; sentEmailId?: string; sentAt?: Date; threadId?: string }
    | { success: false; error: string };

export class UnifiedSender {
    static async sendEmail(options: SendOptions): Promise<UnifiedSendResult> {
        console.log(`[UnifiedSender] Preparing to send email from account ${options.accountId}`);

        try {
            let account = options.account;

            if (!account) {
                account = await prisma.emailAccount.findUnique({
                    where: { id: options.accountId }
                });
            }

            if (!account) {
                return { success: false, error: `Email account not found: ${options.accountId}` };
            }

            let result: any;

            switch (account.provider) {
                case 'gmail':
                    result = await new GmailSendService(account).send({
                        to: options.to,
                        cc: options.cc,
                        bcc: options.bcc,
                        subject: options.subject,
                        html: options.html,
                        text: options.text,
                        replyToMessageId: options.replyToMessageId,
                        references: options.references,
                        attachments: options.attachments,
                        listUnsubscribe: options.listUnsubscribe,
                        listUnsubscribePost: options.listUnsubscribePost,
                        replyTo: options.replyTo,
                        fromName: options.fromName
                    });
                    break;
                case 'outlook':
                    result = await new OutlookSendService(account).send({
                        to: options.to,
                        cc: options.cc,
                        bcc: options.bcc,
                        subject: options.subject,
                        html: options.html,
                        text: options.text,
                        replyToMessageId: options.replyToMessageId,
                        references: options.references, // Outlook might ignore, but we pass it
                        attachments: options.attachments,
                        replyTo: options.replyTo,
                        fromName: options.fromName
                    });
                    break;
                case 'imap':
                case 'custom':
                case 'smtp':
                    result = await new SmtpSendService(account).send({
                        to: options.to,
                        cc: options.cc,
                        bcc: options.bcc,
                        subject: options.subject,
                        html: options.html,
                        text: options.text,
                        replyToMessageId: options.replyToMessageId,
                        references: options.references,
                        attachments: options.attachments,
                        headers: {
                            ...(options.listUnsubscribe ? { 'List-Unsubscribe': Array.isArray(options.listUnsubscribe) ? options.listUnsubscribe.join(', ') : options.listUnsubscribe } : {}),
                            ...(options.listUnsubscribePost ? { 'List-Unsubscribe-Post': options.listUnsubscribePost } : {})
                        },
                        replyTo: options.replyTo,
                        fromName: options.fromName
                    });
                    break;
                default:
                    return { success: false, error: `Unsupported provider: ${account.provider}` };
            }

            // Normalization of result
            if (!result.success) {
                return { success: false, error: result.error || 'Unknown error during send' };
            }

            // Prefer headerMessageId (RFC822) for threading if available (Gmail), else standard messageId
            const finalMessageId = result.headerMessageId || result.messageId;

            let sentEmail: any = null;

            if (!options.skipLogging) {
                // Log to DB
                sentEmail = await prisma.sentEmail.create({
                    data: {
                        campaignId: undefined,
                        emailAccountId: options.accountId,
                        contactId: undefined,
                        subject: options.subject,
                        type: 'system',
                        variant: 'A',
                        messageId: finalMessageId, // [FIX] Use the RFC ID
                        sentAt: new Date(),
                        sequenceId: undefined
                    }
                });

                // Update Account Stats
                await prisma.emailAccount.update({
                    where: { id: account.id },
                    data: { sentToday: { increment: 1 } }
                });
            }

            return {
                success: true,
                messageId: finalMessageId,
                headerMessageId: result.headerMessageId, // [NEW] Pass through if available
                sentEmailId: sentEmail?.id,
                threadId: result.threadId
            };

        } catch (error: any) {
            console.error('[UnifiedSender] Send failed:', error);
            return { success: false, error: error.message || 'Internal send error' };
        }
    }
}
