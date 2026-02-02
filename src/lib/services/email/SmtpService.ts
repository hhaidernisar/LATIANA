import nodemailer from 'nodemailer';

export class SmtpService {
    static async testConnection(config: any): Promise<{ success: boolean; error?: string }> {
        return new Promise((resolve) => {
            const transporter = nodemailer.createTransport({
                host: config.host,
                port: config.port,
                secure: config.secure, // true for 465, false for other ports
                auth: {
                    user: config.username,
                    pass: config.password,
                },
                tls: {
                    rejectUnauthorized: false // Consistent with IMAP, verify usually handles stricter checks
                }
            });

            transporter.verify((error) => {
                if (error) {
                    console.error('[SmtpService] Connection test failed:', error);
                    resolve({
                        success: false,
                        error: error.message || 'Failed to connect to SMTP server'
                    });
                } else {
                    resolve({ success: true });
                }
            });
        });
    }
}
