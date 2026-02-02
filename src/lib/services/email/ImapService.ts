import imaps from 'imap-simple';

export class ImapService {
    static async testConnection(config: any): Promise<{ success: boolean; error?: string }> {
        try {
            const imapConfig = {
                imap: {
                    user: config.username,
                    password: config.password,
                    host: config.host,
                    port: config.port,
                    tls: config.secure,
                    authTimeout: 10000,
                    tlsOptions: { rejectUnauthorized: false } // For compatibility, maybe make configurable
                }
            };

            const connection = await imaps.connect(imapConfig);
            await connection.end();

            return { success: true };
        } catch (error: any) {
            console.error('[ImapService] Connection test failed:', error);
            return {
                success: false,
                error: error.message || 'Failed to connect to IMAP server'
            };
        }
    }
}
