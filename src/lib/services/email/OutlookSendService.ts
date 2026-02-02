import { Client } from '@microsoft/microsoft-graph-client';
import { decrypt, encrypt } from '@/lib/security';
import { prisma } from '@/lib/prisma';
import crypto from 'crypto';

interface SendEmailOptions {
    to: { email: string; name?: string }[];
    cc?: { email: string; name?: string }[];
    bcc?: { email: string; name?: string }[];
    subject: string;
    html: string;
    text?: string;
    replyToMessageId?: string;
    replyTo?: string; // [NEW]
    fromName?: string; // [NEW]
    references?: string[];
    attachments?: {
        filename: string;
        content: string; // Base64
        contentType: string;
    }[];
    listUnsubscribe?: string | string[];
    listUnsubscribePost?: string;
}

export class OutlookSendService {
    private account: any;
    private client: Client;

    constructor(account: any) {
        this.account = account;
        this.client = Client.init({
            authProvider: async (done) => {
                try {
                    const token = await this.getAccessToken();
                    done(null, token);
                } catch (err) {
                    done(err as Error, null);
                }
            }
        });
    }

    private async getAccessToken(): Promise<string> {
        if (!this.account.oauthAccessToken) throw new Error('No access token');

        // Check expiry and refresh if needed. Add 5 minute buffer.
        const fiveMinutes = 5 * 60 * 1000;
        if (this.account.oauthExpiresAt && (new Date(this.account.oauthExpiresAt).getTime() - fiveMinutes) < new Date().getTime()) {
            console.log(`[OutlookSend] Token expired or expiring for ${this.account.email}, refreshing...`);

            if (!this.account.oauthRefreshToken) {
                throw new Error('Token expired and no refresh token available');
            }

            try {
                const refreshToken = decrypt(this.account.oauthRefreshToken);
                const clientId = process.env.AZURE_AD_CLIENT_ID!;
                const clientSecret = process.env.AZURE_AD_CLIENT_SECRET!;

                if (!clientId || !clientSecret) {
                    throw new Error('Azure AD credentials missing in environment variables');
                }

                const response = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({
                        client_id: clientId,
                        client_secret: clientSecret,
                        refresh_token: refreshToken,
                        grant_type: 'refresh_token',
                        scope: 'https://graph.microsoft.com/Mail.ReadWrite offline_access',
                    }),
                });

                if (!response.ok) {
                    const errorText = await response.text();
                    throw new Error(`Token refresh failed: ${response.status} ${errorText}`);
                }

                const tokens = await response.json();

                // Update account in DB
                const expiryDate = new Date(Date.now() + (tokens.expires_in * 1000));

                await prisma.emailAccount.update({
                    where: { id: this.account.id },
                    data: {
                        oauthAccessToken: encrypt(tokens.access_token),
                        oauthRefreshToken: tokens.refresh_token ? encrypt(tokens.refresh_token) : undefined, // Some flows don't return new refresh token
                        oauthExpiresAt: expiryDate,
                        connectionStatus: 'connected'
                    }
                });

                console.log(`[OutlookSend] Token refreshed successfully for ${this.account.email}. New expiry: ${expiryDate.toISOString()}`);

                // Return the new raw token
                return tokens.access_token;

            } catch (error) {
                console.error(`[OutlookSend] Failed to refresh token for ${this.account.email}:`, error);

                // Mark as error in DB so user knows to reconnect
                await prisma.emailAccount.update({
                    where: { id: this.account.id },
                    data: {
                        connectionStatus: 'error',
                        lastError: error instanceof Error ? error.message : 'Token refresh failed'
                    }
                });

                throw error;
            }
        }

        return decrypt(this.account.oauthAccessToken);
    }

    async send(options: SendEmailOptions) {
        const message = {
            subject: options.subject,
            body: {
                contentType: 'HTML',
                content: options.html
            },
            from: {
                emailAddress: {
                    name: options.fromName || this.account.fromName || this.account.displayName || null,
                    address: this.account.email
                }
            },
            replyTo: options.replyTo ? [{
                emailAddress: { address: options.replyTo }
            }] : [],
            toRecipients: options.to.map(t => ({
                emailAddress: { address: t.email, name: t.name }
            })),
            ccRecipients: options.cc?.map(t => ({
                emailAddress: { address: t.email, name: t.name }
            })),
            bccRecipients: options.bcc?.map(t => ({
                emailAddress: { address: t.email, name: t.name }
            })),
            attachments: options.attachments?.map(a => ({
                '@odata.type': '#microsoft.graph.fileAttachment',
                name: a.filename,
                contentType: a.contentType,
                contentBytes: a.content
            })),
            internetMessageHeaders: [] as any[]
        };

        if (options.listUnsubscribe) {
            const val = Array.isArray(options.listUnsubscribe) ? options.listUnsubscribe.join(', ') : options.listUnsubscribe;
            message.internetMessageHeaders.push({ name: 'List-Unsubscribe', value: val });
        }
        if (options.listUnsubscribePost) {
            message.internetMessageHeaders.push({ name: 'List-Unsubscribe-Post', value: options.listUnsubscribePost });
        }

        // If replying, we usually post to /me/messages/{id}/reply and edit draft? 
        // Or just send a new message with In-Reply-To header? 
        // Outlook Graph API "sendMail" doesn't easily set In-Reply-To without creating extended properties.
        // For simplicity: Send new mail.
        // If `replyToMessageId` is set, we might want to try to thread it.
        // But for MVP, raw send is okay.

        await this.client.api('/me/sendMail')
            .post({
                message,
                saveToSentItems: true
            });

        return {
            success: true,
            messageId: crypto.randomUUID() // Fallback ID as Graph API does not return it synchronously
        };
    }
}
