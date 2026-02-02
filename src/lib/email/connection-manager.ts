import { EmailConnector, EmailAccount, GmailConnector } from './connectors/gmail-connector';

/**
 * Email Connection Manager
 * Factory pattern to create appropriate connector based on provider
 */
export class EmailConnectionManager {
    private connectors: Map<string, EmailConnector> = new Map();

    /**
     * Create a connector for an email account
     */
    createConnector(account: EmailAccount): EmailConnector {
        switch (account.provider) {
            case 'gmail':
            case 'google_workspace':
                return new GmailConnector(account);

            case 'outlook':
                // TODO: Implement OutlookConnector
                throw new Error('Outlook connector not implemented yet');

            case 'imap':
                // TODO: Implement IMAPConnector
                throw new Error('IMAP connector not implemented yet');

            default:
                throw new Error(`Unsupported email provider: ${account.provider}`);
        }
    }

    /**
     * Get or create a connector for an account
     */
    async getConnector(account: EmailAccount): Promise<EmailConnector> {
        const existing = this.connectors.get(account.id);
        if (existing) {
            return existing;
        }

        const connector = this.createConnector(account);
        await connector.connect();

        this.connectors.set(account.id, connector);
        return connector;
    }

    /**
     * Remove connector from cache
     */
    async removeConnector(accountId: string): Promise<void> {
        const connector = this.connectors.get(accountId);
        if (connector) {
            await connector.disconnect();
            this.connectors.delete(accountId);
        }
    }

    /**
     * Clear all connectors
     */
    async clearAll(): Promise<void> {
        for (const [accountId, connector] of this.connectors) {
            await connector.disconnect();
        }
        this.connectors.clear();
    }
}

// Singleton instance
export const emailConnectionManager = new EmailConnectionManager();
