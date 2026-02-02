import { google } from 'googleapis';
import { OAuth2Client } from 'google-auth-library';
import { prisma } from '@/lib/db';
import { decrypt, encrypt } from '@/lib/security';

interface GmailMessage {
    id: string;
    threadId: string;
    labelIds: string[];
    snippet: string;
    internalDate: string;
    from: string;
    to: string;
    subject: string;
    body: string;
    isUnread: boolean;
    hasAttachments: boolean;
    date: Date;
    messageId?: string;
    references?: string;
}

interface FetchMessagesOptions {
    maxResults?: number;
    pageToken?: string;
    labelIds?: string[];
    query?: string;
}

interface FetchMessagesResult {
    messages: GmailMessage[];
    nextPageToken?: string;
    resultSizeEstimate: number;
}

export class GmailFetchService {
    private prisma = prisma; // Use shared instance
    private emailAccountId: string;
    private oauth2Client: any; // Use any to avoid strict version mismatch

    constructor(accountId: string) {
        this.emailAccountId = accountId;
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
                    oauthExpiresAt: credentials.expiry_date ? new Date(credentials.expiry_date) : null,
                    ...(credentials.refresh_token ? { oauthRefreshToken: encrypt(credentials.refresh_token) } : {})
                }
            });

            accessToken = credentials.access_token!;
        }

        this.oauth2Client.setCredentials({ access_token: accessToken });

        const gmail = google.gmail({ version: 'v1', auth: this.oauth2Client });

        return { gmail };
    }

    /**
     * Fetch messages list from Gmail
     */
    /**
     * Fetch threads list from Gmail (Inbox View)
     */
    async fetchMessages(options: FetchMessagesOptions = {}): Promise<FetchMessagesResult> {
        const { gmail } = await this.initialize();

        const {
            maxResults = 50,
            pageToken,
            labelIds = ['INBOX'],
            query
        } = options;

        try {
            // Use threads.list instead of messages.list
            const response = await gmail.users.threads.list({
                userId: 'me',
                maxResults,
                pageToken,
                labelIds,
                q: query
            });

            const threadList = response.data.threads || [];
            const messages: GmailMessage[] = [];

            // Fetch details for each thread (we need the latest message to show in the list)
            // Fetch details for each thread in parallel (limited concurrency could be better, but for 50 items Promise.all is usually fine)
            // We map the fetch promises
            const threadPromises = threadList.map(async (thread: any) => {
                try {
                    const fullThread = await this.fetchThread(thread.id!);
                    if (fullThread.length > 0) {
                        return fullThread[fullThread.length - 1];
                    }
                } catch (error) {
                    console.error(`Error fetching thread details ${thread.id}:`, error);
                }
                return null;
            });

            // Wait for all
            const results = await Promise.all(threadPromises);

            // Filter out nulls
            const validMessages = results.filter((msg): msg is GmailMessage => msg !== null);
            messages.push(...validMessages);

            return {
                messages,
                nextPageToken: response.data.nextPageToken || undefined,
                resultSizeEstimate: response.data.resultSizeEstimate || 0
            };
        } catch (error: any) {
            console.error('Error fetching threads:', error);
            throw new Error(`Failed to fetch threads: ${error.message}`);
        }
    }

    /**
     * Fetch a single message by ID with full details
     */
    /**
     * Fetch a single message by ID with full details
     */
    async fetchMessageById(messageId: string): Promise<GmailMessage | null> {
        const { gmail } = await this.initialize();

        try {
            const response = await gmail.users.messages.get({
                userId: 'me',
                id: messageId,
                format: 'full'
            });

            return this.parseMessage(response.data);
        } catch (error: any) {
            console.error(`Error fetching message ${messageId}:`, error);
            return null;
        }
    }

    /**
     * Fetch a full thread by ID
     */
    async fetchThread(threadId: string): Promise<GmailMessage[]> {
        const { gmail } = await this.initialize();

        try {
            const response = await gmail.users.threads.get({
                userId: 'me',
                id: threadId,
                format: 'full'
            });

            const messages = response.data.messages || [];
            return messages.map((msg: any) => this.parseMessage(msg));
        } catch (error: any) {
            console.error(`Error fetching thread ${threadId}:`, error);
            return [];
        }
    }

    /**
     * Helper to parse Gmail API message resource
     */
    private parseMessage(message: any): GmailMessage {
        const headers = message.payload?.headers || [];

        // Extract header values
        const getHeader = (name: string) =>
            headers.find((h: any) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

        const from = getHeader('from');
        const to = getHeader('to');
        const subject = getHeader('subject');
        const date = getHeader('date');
        const resolvedMessageId = getHeader('message-id');
        const references = getHeader('references');

        // Extract body
        let body = '';
        const parts = message.payload?.parts || [];

        // Try to get HTML body first, fallback to plain text
        const htmlPart = this.findPart(message.payload, 'text/html');
        const textPart = this.findPart(message.payload, 'text/plain');

        if (htmlPart?.body?.data) {
            body = Buffer.from(htmlPart.body.data, 'base64').toString('utf-8');
        } else if (textPart?.body?.data) {
            body = Buffer.from(textPart.body.data, 'base64').toString('utf-8');
        } else if (message.payload?.body?.data) {
            body = Buffer.from(message.payload.body.data, 'base64').toString('utf-8');
        }

        // Check if unread
        const isUnread = message.labelIds?.includes('UNREAD') || false;

        // Check for attachments
        const hasAttachments = parts.some((part: any) => part.filename && part.filename.length > 0);

        return {
            id: message.id!,
            threadId: message.threadId!,
            labelIds: message.labelIds || [],
            snippet: message.snippet || '',
            internalDate: message.internalDate || '',
            from,
            to,
            subject,
            body,
            isUnread,
            hasAttachments,
            date: date ? new Date(date) : new Date(parseInt(message.internalDate || '0')),
            messageId: resolvedMessageId,
            references
        };
    }

    /**
     * Helper to find message part by MIME type
     */
    private findPart(payload: any, mimeType: string): any {
        if (!payload) return null;

        if (payload.mimeType === mimeType) {
            return payload;
        }

        if (payload.parts) {
            for (const part of payload.parts) {
                const found = this.findPart(part, mimeType);
                if (found) return found;
            }
        }

        return null;
    }

    /**
     * Mark message as read
     */
    async markAsRead(messageId: string): Promise<void> {
        const { gmail } = await this.initialize();

        try {
            await gmail.users.messages.modify({
                userId: 'me',
                id: messageId,
                requestBody: {
                    removeLabelIds: ['UNREAD']
                }
            });
        } catch (error: any) {
            console.error(`Error marking message ${messageId} as read:`, error);
            throw new Error(`Failed to mark message as read: ${error.message}`);
        }
    }

    /**
     * Modify message labels (add/remove)
     */
    async modifyLabels(messageId: string, addIds: string[], removeIds: string[]): Promise<void> {
        const { gmail } = await this.initialize();

        try {
            await gmail.users.messages.modify({
                userId: 'me',
                id: messageId,
                requestBody: {
                    addLabelIds: addIds,
                    removeLabelIds: removeIds
                }
            });
        } catch (error: any) {
            console.error(`Error modifying labels for message ${messageId}:`, error);
            throw new Error(`Failed to modify message labels: ${error.message}`);
        }
    }

    /**
     * Mark message as unread
     */
    async markAsUnread(messageId: string): Promise<void> {
        return this.modifyLabels(messageId, ['UNREAD'], []);
    }

    /**
     * Get unread count
     */
    async getUnreadCount(): Promise<number> {
        const { gmail } = await this.initialize();

        try {
            const response = await gmail.users.messages.list({
                userId: 'me',
                labelIds: ['INBOX', 'UNREAD'],
                maxResults: 1
            });

            return response.data.resultSizeEstimate || 0;
        } catch (error: any) {
            console.error('Error getting unread count:', error);
            return 0;
        }
    }

    /**
     * Cleanup
     */
    async cleanup() {
        await this.prisma.$disconnect();
    }
}
