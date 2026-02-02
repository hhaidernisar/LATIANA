import { google } from 'googleapis';
import { PrismaClient } from '@prisma/client';
import { decrypt, encrypt } from '@/lib/security';

interface ActionResult {
    messageId: string;
    success: boolean;
    error?: string;
}

export class GmailActionService {
    private prisma: PrismaClient;
    private emailAccountId: string;
    private oauth2Client: any;

    constructor(accountId: string) {
        this.prisma = new PrismaClient();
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
     * Archive messages (remove INBOX label)
     */
    async archiveMessages(messageIds: string[]): Promise<ActionResult[]> {
        const { gmail } = await this.initialize();
        const results: ActionResult[] = [];

        for (const messageId of messageIds) {
            try {
                await gmail.users.messages.modify({
                    userId: 'me',
                    id: messageId,
                    requestBody: {
                        removeLabelIds: ['INBOX']
                    }
                });

                results.push({ messageId, success: true });
            } catch (error: any) {
                console.error(`Error archiving message ${messageId}:`, error);
                results.push({ messageId, success: false, error: error.message });
            }
        }

        return results;
    }

    /**
     * Delete messages (move to trash)
     */
    async deleteMessages(messageIds: string[]): Promise<ActionResult[]> {
        const { gmail } = await this.initialize();
        const results: ActionResult[] = [];

        for (const messageId of messageIds) {
            try {
                await gmail.users.messages.trash({
                    userId: 'me',
                    id: messageId
                });

                results.push({ messageId, success: true });
            } catch (error: any) {
                console.error(`Error deleting message ${messageId}:`, error);
                results.push({ messageId, success: false, error: error.message });
            }
        }

        return results;
    }

    /**
     * Mark messages as spam
     */
    async markAsSpam(messageIds: string[]): Promise<ActionResult[]> {
        const { gmail } = await this.initialize();
        const results: ActionResult[] = [];

        for (const messageId of messageIds) {
            try {
                await gmail.users.messages.modify({
                    userId: 'me',
                    id: messageId,
                    requestBody: {
                        addLabelIds: ['SPAM'],
                        removeLabelIds: ['INBOX']
                    }
                });

                results.push({ messageId, success: true });
            } catch (error: any) {
                console.error(`Error marking message ${messageId} as spam:`, error);
                results.push({ messageId, success: false, error: error.message });
            }
        }

        return results;
    }

    /**
     * Star or unstar messages
     */
    async starMessages(messageIds: string[], star: boolean): Promise<ActionResult[]> {
        const { gmail } = await this.initialize();
        const results: ActionResult[] = [];

        for (const messageId of messageIds) {
            try {
                await gmail.users.messages.modify({
                    userId: 'me',
                    id: messageId,
                    requestBody: star
                        ? { addLabelIds: ['STARRED'] }
                        : { removeLabelIds: ['STARRED'] }
                });

                results.push({ messageId, success: true });
            } catch (error: any) {
                console.error(`Error starring message ${messageId}:`, error);
                results.push({ messageId, success: false, error: error.message });
            }
        }

        return results;
    }

    /**
     * Apply labels to messages
     */
    async applyLabels(messageIds: string[], labelIds: string[]): Promise<ActionResult[]> {
        const { gmail } = await this.initialize();
        const results: ActionResult[] = [];

        for (const messageId of messageIds) {
            try {
                await gmail.users.messages.modify({
                    userId: 'me',
                    id: messageId,
                    requestBody: {
                        addLabelIds: labelIds
                    }
                });

                results.push({ messageId, success: true });
            } catch (error: any) {
                console.error(`Error applying labels to message ${messageId}:`, error);
                results.push({ messageId, success: false, error: error.message });
            }
        }

        return results;
    }

    /**
     * Remove labels from messages
     */
    async removeLabels(messageIds: string[], labelIds: string[]): Promise<ActionResult[]> {
        const { gmail } = await this.initialize();
        const results: ActionResult[] = [];

        for (const messageId of messageIds) {
            try {
                await gmail.users.messages.modify({
                    userId: 'me',
                    id: messageId,
                    requestBody: {
                        removeLabelIds: labelIds
                    }
                });

                results.push({ messageId, success: true });
            } catch (error: any) {
                console.error(`Error removing labels from message ${messageId}:`, error);
                results.push({ messageId, success: false, error: error.message });
            }
        }

        return results;
    }

    /**
     * Get available labels for the account
     */
    async getLabels(): Promise<any[]> {
        const { gmail } = await this.initialize();

        try {
            const response = await gmail.users.labels.list({
                userId: 'me'
            });

            return response.data.labels || [];
        } catch (error: any) {
            console.error('Error fetching labels:', error);
            return [];
        }
    }

    /**
     * Move messages to trash and then permanently delete
     */
    async permanentlyDelete(messageIds: string[]): Promise<ActionResult[]> {
        const { gmail } = await this.initialize();
        const results: ActionResult[] = [];

        for (const messageId of messageIds) {
            try {
                await gmail.users.messages.delete({
                    userId: 'me',
                    id: messageId
                });

                results.push({ messageId, success: true });
            } catch (error: any) {
                console.error(`Error permanently deleting message ${messageId}:`, error);
                results.push({ messageId, success: false, error: error.message });
            }
        }

        return results;
    }

    /**
     * Unarchive messages (add INBOX label back)
     */
    async unarchiveMessages(messageIds: string[]): Promise<ActionResult[]> {
        const { gmail } = await this.initialize();
        const results: ActionResult[] = [];

        for (const messageId of messageIds) {
            try {
                await gmail.users.messages.modify({
                    userId: 'me',
                    id: messageId,
                    requestBody: {
                        addLabelIds: ['INBOX']
                    }
                });

                results.push({ messageId, success: true });
            } catch (error: any) {
                console.error(`Error unarchiving message ${messageId}:`, error);
                results.push({ messageId, success: false, error: error.message });
            }
        }

        return results;
    }

    /**
     * Send an email
     */
    async sendEmail(to: string, subject: string, body: string, inReplyTo?: string, references?: string, threadId?: string, fromName?: string, fromEmail?: string): Promise<ActionResult> {
        const { gmail } = await this.initialize();

        try {
            // Construct email
            const messageParts = [
                `To: ${to}`,
                'Content-Type: text/html; charset=utf-8',
                'MIME-Version: 1.0',
                `Subject: ${subject}`
            ];

            if (fromName && fromEmail) {
                messageParts.push(`From: "${fromName}" <${fromEmail}>`);
            } else if (fromEmail) {
                messageParts.push(`From: ${fromEmail}`);
            }

            if (inReplyTo) {
                messageParts.push(`In-Reply-To: ${inReplyTo}`);
            }

            if (references) {
                messageParts.push(`References: ${references}`);
            }

            messageParts.push(''); // Empty line before body
            messageParts.push(body);

            const message = messageParts.join('\n');
            const encodedMessage = Buffer.from(message).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

            const res = await gmail.users.messages.send({
                userId: 'me',
                requestBody: {
                    raw: encodedMessage,
                    threadId: threadId || undefined
                }
            });

            return { messageId: res.data.id!, success: true };
        } catch (error: any) {
            console.error('Error sending email:', error);
            return { messageId: '', success: false, error: error.message };
        }
    }

    /**
     * Cleanup
     */
    async cleanup() {
        await this.prisma.$disconnect();
    }
}
