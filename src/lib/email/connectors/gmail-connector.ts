import { google } from 'googleapis';

export interface EmailAccount {
    id: string;
    email: string;
    name?: string | null;
    provider: string;
    accessToken?: string | null;
    refreshToken?: string | null;
    clientId?: string | null;
    clientSecret?: string | null;
}

export interface EmailConnector {
    connect(): Promise<void>;
    disconnect(): Promise<void>;
}

export class GmailConnector implements EmailConnector {
    private account: EmailAccount;
    private auth: any;

    constructor(account: EmailAccount) {
        this.account = account;
    }

    async connect(): Promise<void> {
        // Set up OAuth2 client for Gmail
        const oauth2Client = new google.auth.OAuth2(
            process.env.GOOGLE_CLIENT_ID,
            process.env.GOOGLE_CLIENT_SECRET
        );

        if (this.account.refreshToken) {
            oauth2Client.setCredentials({
                refresh_token: this.account.refreshToken,
                access_token: this.account.accessToken || undefined
            });
        }
        this.auth = oauth2Client;
        console.log(`[GmailConnector] Connected to ${this.account.email}`);
    }

    async disconnect(): Promise<void> {
        // Cleanup
        this.auth = null;
        console.log(`[GmailConnector] Disconnected from ${this.account.email}`);
    }
}
