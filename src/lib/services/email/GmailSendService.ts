import { google } from 'googleapis';
import { PrismaClient } from '@prisma/client';
import { decrypt, encrypt } from '@/lib/security';
import MailComposer from 'nodemailer/lib/mail-composer';

interface SendEmailOptions {
    to: { email: string; name?: string }[];
    cc?: { email: string; name?: string }[];
    bcc?: { email: string; name?: string }[];
    subject: string;
    html: string;
    text?: string;
    inReplyTo?: string;      // Message-ID of email being replied to
    references?: string[];   // Array of previous message IDs
    threadId?: string;       // ✅ ADDED: Gmail thread ID
    messageId?: string;
    attachments?: {
        filename: string;
        content: string;
        contentType: string;
    }[];
}

interface SendResult {
    success: boolean;
    messageId?: string;
    headerMessageId?: string;
    threadId?: string;
    error?: string;
}

export class GmailSendService {
    private prisma: PrismaClient;
    private emailAccountId: string;
    private oauth2Client: any;

    constructor(account: any) {
        this.prisma = new PrismaClient();
        this.emailAccountId = account.id;
        this.oauth2Client = new google.auth.OAuth2(
            process.env.GOOGLE_CLIENT_ID,
            process.env.GOOGLE_CLIENT_SECRET
        );
    }

    private async initialize(): Promise<{ gmail: any }> {
        const account = await this.prisma.emailAccount.findUnique({
            where: { id: this.emailAccountId }
        });

        if (!account || !account.oauthAccessToken) {
            throw new Error('No access token - account needs to be reconnected');
        }

        let accessToken: string;
        let refreshToken: string | undefined;

        try {
            accessToken = decrypt(account.oauthAccessToken);
            refreshToken = account.oauthRefreshToken ? decrypt(account.oauthRefreshToken) : undefined;
        } catch (e) {
            throw new Error('Failed to decrypt tokens');
        }

        // Check expiry and refresh if needed
        if (account.oauthExpiresAt && new Date(account.oauthExpiresAt) < new Date()) {
            if (!refreshToken) throw new Error('Token expired and no refresh token');

            this.oauth2Client.setCredentials({ refresh_token: refreshToken });
            const { credentials } = await this.oauth2Client.refreshAccessToken();

            await this.prisma.emailAccount.update({
                where: { id: this.emailAccountId },
                data: {
                    oauthAccessToken: encrypt(credentials.access_token!),
                    oauthRefreshToken: credentials.refresh_token
                        ? encrypt(credentials.refresh_token)
                        : account.oauthRefreshToken,
                    oauthExpiresAt: credentials.expiry_date ? new Date(credentials.expiry_date) : null,
                    connectionStatus: 'connected'
                }
            });
            accessToken = credentials.access_token!;
        }

        this.oauth2Client.setCredentials({ access_token: accessToken });
        const gmail = google.gmail({ version: 'v1', auth: this.oauth2Client });
        return { gmail };
    }

    async send(options: SendEmailOptions): Promise<SendResult> {
        try {
            const { gmail } = await this.initialize();

            // ✅ Generate Message-ID if not provided
            const generatedMessageId = options.messageId || this.generateMessageId();

            // ✅ Convert references array to space-separated string
            const referencesString = options.references?.length
                ? options.references.join(' ')
                : undefined;

            // Debug logging
            console.log('[GmailSend] Sending email:', {
                subject: options.subject,
                inReplyTo: options.inReplyTo,
                references: referencesString,
                threadId: options.threadId,
                messageId: generatedMessageId
            });

            const mail = new MailComposer({
                from: await this.getFromAddress(),
                to: options.to.map(a => a.name ? `"${a.name}" <${a.email}>` : a.email).join(', '),
                cc: options.cc?.map(a => a.name ? `"${a.name}" <${a.email}>` : a.email).join(', '),
                bcc: options.bcc?.map(a => a.name ? `"${a.name}" <${a.email}>` : a.email).join(', '),
                subject: options.subject,
                html: options.html,
                text: options.text,
                attachments: options.attachments,
                messageId: generatedMessageId,
                inReplyTo: options.inReplyTo,
                references: referencesString,  // ✅ Pass as string
                headers: options.inReplyTo ? {
                    'In-Reply-To': options.inReplyTo,
                    'References': referencesString
                } : undefined
            });

            const message = await mail.compile().build();
            const rawMessage = Buffer.from(message)
                .toString('base64')
                .replace(/\+/g, '-')
                .replace(/\//g, '_')
                .replace(/=+$/, '');

            // ✅ CRITICAL FIX: Pass threadId to Gmail API
            const requestBody: any = { raw: rawMessage };

            if (options.threadId) {
                requestBody.threadId = options.threadId;
                console.log('[GmailSend] Adding to existing thread:', options.threadId);
            }

            const response = await gmail.users.messages.send({
                userId: 'me',
                requestBody
            });

            console.log('[GmailSend] Send successful:', {
                gmailMessageId: response.data.id,
                threadId: response.data.threadId,
                requestedThreadId: options.threadId,
                threaded: response.data.threadId === options.threadId || !options.threadId
            });

            return {
                success: true,
                messageId: response.data.id,           // Gmail internal ID
                headerMessageId: generatedMessageId,   // RFC822 Message-ID
                threadId: response.data.threadId       // ✅ Return threadId
            };

        } catch (error: any) {
            console.error('[GmailSend] Error:', error);
            return { success: false, error: error.message };
        }
    }

    // ✅ Helper to generate proper Message-ID
    private generateMessageId(): string {
        const timestamp = Date.now();
        const random = Math.random().toString(36).substring(2, 15);
        const domain = process.env.EMAIL_DOMAIN || 'mail.com';
        return `<${timestamp}.${random}@${domain}>`;
    }

    private async getFromAddress(): Promise<string> {
        const account = await this.prisma.emailAccount.findUnique({
            where: { id: this.emailAccountId }
        });
        return account?.displayName
            ? `"${account.displayName}" <${account.email}>`
            : account?.email || '';
    }

    async testConnection(): Promise<{ success: boolean; error?: string }> {
        try {
            const { gmail } = await this.initialize();
            await gmail.users.getProfile({ userId: 'me' });
            return { success: true };
        } catch (error: any) {
            console.error('[GmailSend] Test connection failed:', error);
            return { success: false, error: error.message || 'Failed to connect to Gmail' };
        }
    }
}
