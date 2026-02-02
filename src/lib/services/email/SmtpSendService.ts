import nodemailer from 'nodemailer';
import { decrypt } from '@/lib/security';

interface SendEmailOptions {
    to: { email: string; name?: string }[];
    cc?: { email: string; name?: string }[];
    bcc?: { email: string; name?: string }[];
    subject: string;
    html: string;
    text?: string;
    replyTo?: string;
    fromName?: string;
    replyToMessageId?: string; // [FIX] Add missing field
    references?: string[];
    attachments?: {
        filename: string;
        content: string; // Base64
        contentType: string;
    }[];
    listUnsubscribe?: string | string[];
    listUnsubscribePost?: string;
    headers?: Record<string, string>;
}

export class SmtpSendService {
    private account: any;
    private transporter: nodemailer.Transporter;

    constructor(account: any) {
        this.account = account;
        this.transporter = nodemailer.createTransport({
            host: account.smtpHost,
            port: account.smtpPort,
            secure: account.smtpSecure,
            auth: {
                user: account.smtpUsername,
                pass: decrypt(account.smtpPassword || ''),
            },
            tls: {
                rejectUnauthorized: false
            }
        });
    }

    async send(options: SendEmailOptions) {
        try {
            const formatAddress = (addr: { email: string; name?: string }) =>
                addr.name ? `"${addr.name}" <${addr.email}>` : addr.email;

            let fromString = this.account.email;
            const nameToUse = options.fromName || this.account.fromName || this.account.displayName;
            if (nameToUse) {
                fromString = `"${nameToUse}" <${this.account.email}>`;
            }

            const mailOptions = {
                from: fromString,
                to: options.to.map(formatAddress).join(', '),
                cc: options.cc?.map(formatAddress).join(', '),
                bcc: options.bcc?.map(formatAddress).join(', '),
                subject: options.subject,
                html: options.html,
                text: options.text,
                inReplyTo: options.replyToMessageId,
                replyTo: options.replyTo,
                references: options.references || (options.replyToMessageId ? [options.replyToMessageId] : []),
                attachments: options.attachments?.map(a => ({
                    filename: a.filename,
                    content: a.content,
                    encoding: 'base64',
                    contentType: a.contentType
                })),
                headers: {
                    ...(options.listUnsubscribe ? { 'List-Unsubscribe': Array.isArray(options.listUnsubscribe) ? options.listUnsubscribe.join(', ') : options.listUnsubscribe } : {}),
                    ...(options.listUnsubscribePost ? { 'List-Unsubscribe-Post': options.listUnsubscribePost } : {})
                }
            };

            const info = await this.transporter.sendMail(mailOptions);

            return {
                success: true,
                messageId: info.messageId,
                // Nodemailer might provide response string which contains more info, but messageId is standard
            };
        } catch (error: any) {
            console.error('[SmtpSend] Error:', error);
            throw error;
        }
    }
}
