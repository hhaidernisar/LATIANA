import { google } from 'googleapis';

/**
 * Outlook/Microsoft Graph Connector
 * Handles email operations for Outlook.com and Office 365 accounts
 */

export interface OutlookMessage {
    id: string;
    subject: string;
    bodyPreview: string;
    body: { contentType: string; content: string };
    from: { emailAddress: { name: string; address: string } };
    toRecipients: Array<{ emailAddress: { name: string; address: string } }>;
    ccRecipients: Array<{ emailAddress: { name: string; address: string } }>;
    sentDateTime: string;
    receivedDateTime: string;
    isRead: boolean;
    hasAttachments: boolean;
    conversationId: string;
    internetMessageId: string;
    replyTo: Array<{ emailAddress: { name: string; address: string } }>;
}

export class OutlookConnector {
    private accessToken: string;

    constructor(accessToken: string) {
        this.accessToken = accessToken;
    }

    /**
     * Fetch emails from Outlook
     */
    async fetchEmails(since: Date, limit: number = 50): Promise<any[]> {
        const sinceDate = since.toISOString();

        const response = await fetch(
            `https://graph.microsoft.com/v1.0/me/mailFolders/Inbox/messages?` +
            `$filter=receivedDateTime ge ${sinceDate}` +
            `&$top=${limit}` +
            `&$orderby=receivedDateTime desc` +
            `&$select=id,subject,bodyPreview,body,from,toRecipients,ccRecipients,sentDateTime,receivedDateTime,isRead,hasAttachments,conversationId,internetMessageId,replyTo`,
            {
                headers: {
                    Authorization: `Bearer ${this.accessToken}`,
                    'Content-Type': 'application/json',
                },
            }
        );

        if (!response.ok) {
            throw new Error(`Outlook API error: ${response.statusText}`);
        }

        const data = await response.json();
        const messages: OutlookMessage[] = data.value || [];

        return messages.map((msg) => this.normalizeEmail(msg));
    }

    /**
     * Normalize Outlook message to unified format
     */
    private normalizeEmail(msg: OutlookMessage): any {
        return {
            id: crypto.randomUUID(),
            externalId: msg.id,
            threadId: msg.conversationId,
            messageId: msg.internetMessageId,

            fromEmail: msg.from.emailAddress.address,
            fromName: msg.from.emailAddress.name,
            toRecipients: msg.toRecipients.map((r) => ({
                email: r.emailAddress.address,
                name: r.emailAddress.name,
            })),
            ccRecipients: msg.ccRecipients.map((r) => ({
                email: r.emailAddress.address,
                name: r.emailAddress.name,
            })),
            bccRecipients: [],
            replyTo: msg.replyTo?.[0]
                ? {
                    email: msg.replyTo[0].emailAddress.address,
                    name: msg.replyTo[0].emailAddress.name,
                }
                : null,

            subject: msg.subject,
            bodyText: this.htmlToText(msg.body.content),
            bodyHtml: msg.body.contentType === 'html' ? msg.body.content : null,
            snippet: msg.bodyPreview,

            sentAt: new Date(msg.sentDateTime),
            receivedAt: new Date(msg.receivedDateTime),
            isRead: msg.isRead,
            isStarred: false, // Outlook uses categories instead
            labels: [],
            folder: 'INBOX',

            hasAttachments: msg.hasAttachments,
            attachments: [], // Fetch separately if needed

            provider: 'outlook',
        };
    }

    /**
     * Send email via Microsoft Graph API
     */
    async sendEmail(message: any): Promise<any> {
        const response = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${this.accessToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ message }),
        });

        if (!response.ok) {
            throw new Error(`Failed to send email: ${response.statusText}`);
        }

        return { id: crypto.randomUUID(), messageId: crypto.randomUUID() };
    }

    /**
     * Mark email as read/unread
     */
    async markAsRead(messageId: string, isRead: boolean): Promise<void> {
        await fetch(`https://graph.microsoft.com/v1.0/me/messages/${messageId}`, {
            method: 'PATCH',
            headers: {
                Authorization: `Bearer ${this.accessToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ isRead }),
        });
    }

    /**
     * Star/unstar email (using importance flag)
     */
    async star(messageId: string, isStarred: boolean): Promise<void> {
        await fetch(`https://graph.microsoft.com/v1.0/me/messages/${messageId}`, {
            method: 'PATCH',
            headers: {
                Authorization: `Bearer ${this.accessToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                importance: isStarred ? 'high' : 'normal',
            }),
        });
    }

    /**
     * Delete email
     */
    async delete(messageId: string): Promise<void> {
        await fetch(`https://graph.microsoft.com/v1.0/me/messages/${messageId}`, {
            method: 'DELETE',
            headers: {
                Authorization: `Bearer ${this.accessToken}`,
            },
        });
    }

    /**
     * Simple HTML to text conversion
     */
    private htmlToText(html: string): string {
        return html
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<\/p>/gi, '\n\n')
            .replace(/<[^>]*>/g, '')
            .replace(/&nbsp;/g, ' ')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&amp;/g, '&')
            .trim();
    }

    /**
     * Refresh Microsoft OAuth token
     */
    static async refreshToken(
        refreshToken: string,
        clientId: string,
        clientSecret: string
    ): Promise<{ access_token: string; refresh_token: string; expires_in: number }> {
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
            throw new Error(`Token refresh failed: ${response.statusText}`);
        }

        return response.json();
    }
}
