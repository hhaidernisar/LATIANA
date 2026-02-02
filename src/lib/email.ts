import nodemailer from 'nodemailer';
import prisma from '@/lib/db';
import { encrypt, decrypt, isEncrypted } from '@/lib/security';
import { withRetry, emailRetryOptions, oauthRetryOptions } from '@/lib/retry';

interface EmailOptions {
    to: string;
    subject: string;
    text: string;
    html?: string;
    headers?: Record<string, string>;
    messageId?: string;
    cc?: string[]; // Array or string? Nodemailer supports both, but let's stick to string array or comma-separated string
    bcc?: string[];
}

interface SendResult {
    success: boolean;
    messageId?: string;
    error?: string;
}

/**
 * Send an email using a specific email account
 * Handles both OAuth (Gmail) and SMTP accounts with automatic token refresh
 * Uses account settings: fromName, signature, schedule, dailyLimit
 */
/**
 * Send an email using a specific email account
 * Handles both OAuth (Gmail) and SMTP accounts with automatic token refresh
 * Uses account settings: fromName, signature, schedule, dailyLimit
 */

/**
 * Verify an email account connection (SMTP/OAuth)
 * Reuses the robust token refresh logic from sendEmail
 */
export async function verifyAccount(accountId: string): Promise<SendResult> {
    try {
        const account = await prisma.emailAccount.findUnique({
            where: { id: accountId }
        });

        if (!account) {
            return { success: false, error: 'Account not found' };
        }

        let transporter: nodemailer.Transporter;

        // For OAuth accounts (Gmail)
        if (account.authType === 'oauth' && account.provider === 'gmail') {
            // Decrypt tokens
            let accessToken = account.oauthAccessToken ? decrypt(account.oauthAccessToken) : '';
            const refreshToken = account.oauthRefreshToken ? decrypt(account.oauthRefreshToken) : '';

// Helper to get fresh token with retry logic
            const refreshAccessToken = () => withRetry(async () => {
                if (!refreshToken) throw new Error('No refresh token available');
                console.log(`[Verify] Refreshing token for ${account.email}...`);

                const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: new URLSearchParams({
                        client_id: process.env.GOOGLE_CLIENT_ID || '',
                        client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
                        refresh_token: refreshToken,
                        grant_type: 'refresh_token',
                    }),
                });

                const tokenData = await tokenResponse.json();

                if (tokenData.error) {
                    // Check for invalid_grant specifically
                    if (tokenData.error === 'invalid_grant' || tokenData.error_description?.includes('revoked')) {
                        throw new Error('RECONNECT_REQUIRED');
                    }
                    throw new Error(`OAuth Error: ${tokenData.error_description || tokenData.error}`);
                }

                const updateData: any = {
                    oauthAccessToken: encrypt(tokenData.access_token),
                    oauthExpiresAt: new Date(Date.now() + (tokenData.expires_in * 1000)),
                    connectionStatus: 'connected'
                };

                if (tokenData.refresh_token) {
                    updateData.oauthRefreshToken = encrypt(tokenData.refresh_token);
                }

                await prisma.emailAccount.update({
                    where: { id: accountId },
                    data: updateData
                });
                return tokenData.access_token;
            }, oauthRetryOptions);

            // 1. Check expiry
            const now = new Date();
            const isExpired = account.oauthExpiresAt ? now >= account.oauthExpiresAt : true;

            if (!accessToken || isExpired) {
                try {
                    accessToken = await refreshAccessToken();
                } catch (e: any) {
                    if (e.message === 'RECONNECT_REQUIRED') {
                        await prisma.emailAccount.update({ where: { id: accountId }, data: { connectionStatus: 'error' } });
                        return { success: false, error: 'Gmail authorization expired. Please reconnect your account.' };
                    }
                    return { success: false, error: `Authentication failed: ${e.message}` };
                }
            }

            // 2. Create Transporter & Verfiy
            const clientId = process.env.GOOGLE_CLIENT_ID;
            const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

            if (!clientId || !clientSecret) return { success: false, error: 'Missing OAuth Credentials' };

            const createTransporter = (token: string) => nodemailer.createTransport({
                service: 'gmail',
                auth: {
                    type: 'OAuth2',
                    user: account.email,
                    clientId,
                    clientSecret,
                    accessToken: token,
                    refreshToken: refreshToken || undefined,
                },
            });

            // Retry Logic
            let attempt = 0;
            const maxAttempts = 2;

            while (attempt < maxAttempts) {
                attempt++;
                try {
                    transporter = createTransporter(accessToken!);
                    await transporter.verify();
                    console.log(`[Verify] Connection verified for ${account.email}`);

                    // Explicitly mark as connected if successful
                    await prisma.emailAccount.update({
                        where: { id: accountId },
                        data: { connectionStatus: 'connected', lastConnectionTest: new Date() }
                    });

                    return { success: true };

                } catch (verifyErr: any) {
                    const isAuthError = verifyErr.message?.includes('535') ||
                        verifyErr.message?.includes('Invalid login') ||
                        verifyErr.message?.includes('invalid_grant') ||
                        verifyErr.message?.includes('Username and Password not accepted');

                    if (isAuthError && attempt < maxAttempts) {
                        console.log(`[Verify] Auth error (535) for ${account.email}. Refreshing...`);
                        try {
                            accessToken = await refreshAccessToken();
                            continue;
                        } catch (refreshErr: any) {
                            if (refreshErr.message === 'RECONNECT_REQUIRED') {
                                await prisma.emailAccount.update({ where: { id: accountId }, data: { connectionStatus: 'error' } });
                                return { success: false, error: 'Gmail authorization expired. Please reconnect your account.' };
                            }
                            return { success: false, error: `Token refresh failed: ${refreshErr.message}` };
                        }
                    } else {
                        await prisma.emailAccount.update({ where: { id: accountId }, data: { connectionStatus: 'error' } });
                        return { success: false, error: verifyErr.message || 'Connection failed' };
                    }
                }
            }
        }

        // For Outlook
        else if (account.authType === 'oauth' && account.provider === 'outlook') {
            // Logic for outlook verify... similar refresh check
            const { OutlookConnector } = await import('@/lib/email/connectors/outlook-connector');

            let accessToken = account.oauthAccessToken ? decrypt(account.oauthAccessToken) : '';
            const refreshToken = account.oauthRefreshToken ? decrypt(account.oauthRefreshToken) : '';

            const now = new Date();
            const isExpired = account.oauthExpiresAt ? now >= account.oauthExpiresAt : true;

            if (!accessToken || isExpired) {
                try {
                    const tokens = await OutlookConnector.refreshToken(
                        refreshToken,
                        process.env.AZURE_AD_CLIENT_ID!,
                        process.env.AZURE_AD_CLIENT_SECRET!
                    );
                    accessToken = tokens.access_token;
                    await prisma.emailAccount.update({
                        where: { id: accountId },
                        data: {
                            oauthAccessToken: encrypt(tokens.access_token),
                            oauthRefreshToken: tokens.refresh_token ? encrypt(tokens.refresh_token) : undefined,
                            oauthExpiresAt: new Date(Date.now() + (tokens.expires_in * 1000)),
                            connectionStatus: 'connected',
                            lastConnectionTest: new Date()
                        }
                    });
                } catch (e: any) {
                    await prisma.emailAccount.update({ where: { id: accountId }, data: { connectionStatus: 'error' } });
                    return { success: false, error: `Outlook Auth Failed: ${e.message}` };
                }
            }
            // Assume success if we have token or refreshed it, as we can't easily "verify" without sending
            return { success: true };
        }

        // For SMTP
        else {
            if (!account.smtpHost || !account.smtpPort) return { success: false, error: 'SMTP config incomplete' };
            const smtpPassword = account.smtpPassword ? decrypt(account.smtpPassword) : '';

            transporter = nodemailer.createTransport({
                host: account.smtpHost,
                port: account.smtpPort,
                secure: account.smtpSecure,
                auth: {
                    user: account.smtpUsername || account.email,
                    pass: smtpPassword,
                },
                connectionTimeout: 10000,
            });

            try {
                await transporter.verify();
                await prisma.emailAccount.update({
                    where: { id: accountId },
                    data: { connectionStatus: 'connected', lastConnectionTest: new Date() }
                });
                return { success: true };
            } catch (e: any) {
                return { success: false, error: e.message };
            }
        }

        return { success: false, error: 'Unknown provider' };

    } catch (error: any) {
        return { success: false, error: error.message };
    }
}

/**
 * Send an email using a specific email account
 * Handles both OAuth (Gmail) and SMTP accounts with automatic token refresh
 * Uses account settings: fromName, signature, schedule, dailyLimit
 */
export async function sendEmail(accountId: string, options: EmailOptions): Promise<SendResult> {
    try {
        const account = await prisma.emailAccount.findUnique({
            where: { id: accountId }
        });

        if (!account) {
            return { success: false, error: 'Account not found' };
        }

        if (!account.isActive) {
            return { success: false, error: 'Account is not active' };
        }

        // Check daily limit is NOT handled here blindly anymore if caller handles it (like process route)
        // But for single sends, we might want it.
        // Let's keep it but make it optional? No, safer to check.
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // We need to fetch sent count if not in account object, but findUnique above returns it if schema has it?
        // Schema usually has `sentToday` on the account, reset by cron.
        if (account.sentToday >= account.dailyLimit) {
            return { success: false, error: `Daily sending limit reached (${account.sentToday}/${account.dailyLimit})` };
        }

        const accountWithSchedule = account as typeof account & { fromName?: string, signature?: string };
        let transporter: nodemailer.Transporter = null as any;


        // For OAuth accounts (Gmail)
        if (account.authType === 'oauth' && account.provider === 'gmail') {
            // Decrypt tokens before use
            let accessToken = account.oauthAccessToken ? decrypt(account.oauthAccessToken) : '';
            const refreshToken = account.oauthRefreshToken ? decrypt(account.oauthRefreshToken) : '';

            console.log(`[Email] Account ${account.email} - AccessToken exists: ${!!accessToken}, RefreshToken exists: ${!!refreshToken}, ExpiresAt: ${account.oauthExpiresAt}`);

// Validate tokens are properly decrypted
            if (accessToken && isEncrypted(accessToken)) {
                console.warn(`[Email] Access token still encrypted for ${account.email} - forcing refresh`);
                accessToken = ''; // Force refresh
            }
            if (refreshToken && isEncrypted(refreshToken)) {
                console.error(`[Email] Refresh token still encrypted for ${account.email} - CRITICAL: User must reconnect`);
                await prisma.emailAccount.update({
                    where: { id: accountId },
                    data: { connectionStatus: 'error' }
                });
                return { success: false, error: 'Authentication Error: Please reconnect your Gmail account (encryption issue detected)' };
            }

            // Helper to get fresh token
            const refreshAccessToken = async () => {
                if (!refreshToken) {
                    throw new Error('No refresh token available');
                }
                console.log(`[Email] Refreshing token for ${account.email}...`);

                try {
                    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: new URLSearchParams({
                            client_id: process.env.GOOGLE_CLIENT_ID || '',
                            client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
                            refresh_token: refreshToken,
                            grant_type: 'refresh_token',
                        }),
                    });

                    const tokenData = await tokenResponse.json();

                    if (tokenData.error) {
                        console.error(`[Email] Token refresh error for ${account.email}:`, tokenData.error_description || tokenData.error);
                        throw new Error(`OAuth Error: ${tokenData.error_description || tokenData.error}`);
                    }

                    console.log(`[Email] Token refreshed successfully for ${account.email}, expires in ${tokenData.expires_in}s`);

                    // Prepare update data
                    const updateData: any = {
                        oauthAccessToken: encrypt(tokenData.access_token),
                        oauthExpiresAt: new Date(Date.now() + (tokenData.expires_in * 1000)),
                        connectionStatus: 'connected'
                    };

                    // IMPORTANT: Google might rotate the refresh token. If a new one is returned, WE MUST SAVE IT.
                    if (tokenData.refresh_token) {
                        console.log(`[Email] New refresh token received for ${account.email} - updating...`);
                        updateData.oauthRefreshToken = encrypt(tokenData.refresh_token);
                    }

                    // Update DB with ENCRYPTED token
                    await prisma.emailAccount.update({
                        where: { id: accountId },
                        data: updateData
                    });
                    return tokenData.access_token; // Return raw for immediate use
                } catch (fetchError: any) {
                    console.error(`[Email] Network error refreshing token for ${account.email}:`, fetchError.message);
                    throw new Error(`Token refresh failed: ${fetchError.message}`);
                }
            };

            // 1. Check expiry - IMPROVED: Always check if token is missing or expired
            const now = new Date();
            const isExpired = account.oauthExpiresAt ? now >= account.oauthExpiresAt : true; // Treat null as expired

            console.log(`[Email] Token status for ${account.email} - HasToken: ${!!accessToken}, IsExpired: ${isExpired}`);

            if (!accessToken || isExpired) {
                console.log(`[Email] Refreshing token for ${account.email}...`);
                try {
                    accessToken = await refreshAccessToken();
                    console.log(`[Email] Token refreshed successfully for ${account.email}`);
                } catch (e: any) {
                    console.error('[Email] Refresh failed:', e);
                    // If refresh fails (likely due to invalid refresh token from encryption mismatch or revocation)
                    // Mark as error so user sees they need to reconnect
                    await prisma.emailAccount.update({
                        where: { id: accountId },
                        data: {
                            connectionStatus: 'error',
                            // potentially add an 'errorDetail' field if schema supported it, for now rely on status
                        }
                    });
                    return {
                        success: false,
                        error: `Authentication failed: ${e.message || 'Please reconnect your Gmail account'}. Likely causes: refresh token expired/revoked, or OAuth credentials changed.`
                    };
                }
            }

            // 2. Create Transporter with Connection Pooling & Retry Logic
            const clientId = process.env.GOOGLE_CLIENT_ID;
            const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

            if (!clientId || !clientSecret) {
                console.error('[Email] CRITICAL: Google Client ID or Secret is missing in env variables!');
                return { success: false, error: 'Server Configuration Error: Missing OAuth Credentials' };
            }

            const createTransporter = (token: string) => nodemailer.createTransport({
                service: 'gmail',
                pool: true, // ENABLE POOLING for better performance and to reduce rate limits
                maxConnections: 5,
                maxMessages: 100,
                auth: {
                    type: 'OAuth2',
                    user: account.email,
                    clientId: clientId,
                    clientSecret: clientSecret,
                    accessToken: token,
                    refreshToken: refreshToken || undefined,
                },
            });

            // Robust Retry Loop
            let attempt = 0;
            const maxAttempts = 2; // Try once with current token, once after refresh

            while (attempt < maxAttempts) {
                attempt++;
                try {
                    // Use current best token
                    transporter = createTransporter(accessToken!);

                    // Verify connection
                    // Note: With pooling, verify() might check the pool's readiness
                    await transporter.verify();
                    console.log(`[Email] Connection verified successfully for ${account.email} (Attempt ${attempt})`);

                    // If we get here, connection is good. Break loop.
                    break;

                } catch (verifyErr: any) {
                    const isAuthError = verifyErr.message?.includes('535') ||
                        verifyErr.message?.includes('Invalid login') ||
                        verifyErr.message?.includes('invalid_grant') ||
                        verifyErr.message?.includes('Username and Password not accepted');

                    if (isAuthError && attempt < maxAttempts) {
                        console.log(`[Email] Auth error (535) detected for ${account.email} on attempt ${attempt}. Refreshing token...`);
                        try {
                            accessToken = await refreshAccessToken();
                            // Loop will continue with new token
                            continue;
                        } catch (refreshErr) {
                            console.error(`[Email] Token refresh failed during retry:`, refreshErr);
                            // If refresh fails, we can't do anything else.
                            throw refreshErr;
                        }
                    } else {
                        // Not an auth error OR we ran out of attempts
                        console.error(`[Email] Connection verification failed for ${account.email}:`, verifyErr.message);

                        // If it was an auth error that persisted after refresh (or couldn't refresh), update status
                        if (isAuthError) {
                            await prisma.emailAccount.update({
                                where: { id: accountId },
                                data: { connectionStatus: 'error' }
                            });
                            return { success: false, error: 'Invalid Credentials: Please reconnect your Gmail account.' };
                        }

                        // Other errors (network, timeout, etc.)
                        throw verifyErr;
                    }
                }
            }

            // For Outlook OAuth accounts
        } else if (account.authType === 'oauth' && account.provider === 'outlook') {
            let accessToken = account.oauthAccessToken ? decrypt(account.oauthAccessToken) : '';
            const refreshToken = account.oauthRefreshToken ? decrypt(account.oauthRefreshToken) : '';

            // Token Refresh Logic
            const now = new Date();
            const isExpired = account.oauthExpiresAt ? now >= account.oauthExpiresAt : true;

            if (!accessToken || isExpired) {
                console.log(`[Email] Refreshing Outlook token for ${account.email}...`);
                try {
                    // Import dynamically to avoid circular deps if any, or just standard import at top
                    const { OutlookConnector } = await import('@/lib/email/connectors/outlook-connector');
                    const tokens = await OutlookConnector.refreshToken(
                        refreshToken,
                        process.env.AZURE_AD_CLIENT_ID!,
                        process.env.AZURE_AD_CLIENT_SECRET!
                    );

                    accessToken = tokens.access_token;

                    await prisma.emailAccount.update({
                        where: { id: accountId },
                        data: {
                            oauthAccessToken: encrypt(tokens.access_token),
                            oauthRefreshToken: tokens.refresh_token ? encrypt(tokens.refresh_token) : undefined, // Outlook rotates refresh tokens
                            oauthExpiresAt: new Date(Date.now() + (tokens.expires_in * 1000)),
                            connectionStatus: 'connected'
                        }
                    });
                } catch (e: any) {
                    console.error('[Email] Outlook Refresh failed:', e);
                    await prisma.emailAccount.update({
                        where: { id: accountId },
                        data: { connectionStatus: 'error' }
                    });
                    return { success: false, error: `Outlook Authentication Failed: ${e.message}` };
                }
            }

            // Construct Graph API Message
            const { OutlookConnector } = await import('@/lib/email/connectors/outlook-connector');
            const connector = new OutlookConnector(accessToken!);

            const message = {
                subject: options.subject,
                body: {
                    contentType: options.html ? 'HTML' : 'Text',
                    content: options.html || options.text
                },
                toRecipients: options.to.split(',').map(email => ({ emailAddress: { address: email.trim() } })),
                ccRecipients: options.cc ? options.cc.map(email => ({ emailAddress: { address: email.trim() } })) : [],
                // bccRecipients: options.bcc ... Graph API handles BCC in header or separate field? 
                // sendMail endpoint takes to/cc/bccRecipients
                bccRecipients: options.bcc ? options.bcc.map(email => ({ emailAddress: { address: email.trim() } })) : []
            };

            // Use fromName/signature if needed? 
            // Outlook Connector sendEmail wraps it in { message: ... }
            // But we need to handle signature appending manually here like generic SMTP?
            // Yes, let's append signature to content first.
            const senderName = accountWithSchedule.fromName || account.displayName;
            let content = options.html || options.text;

            if (accountWithSchedule.signature) {
                if (options.html) {
                    content = `${content}<br><br>${accountWithSchedule.signature.replace(/\n/g, '<br>')}`;
                } else {
                    content = `${content}\n\n${accountWithSchedule.signature}`;
                }
                message.body.content = content;
            }

            await connector.sendEmail(message);

            // Update stats
            await prisma.emailAccount.update({
                where: { id: accountId },
                data: {
                    sentToday: { increment: 1 },
                    connectionStatus: 'connected',
                }
            });

            return { success: true, messageId: crypto.randomUUID() }; // Graph API doesn't return ID on send, it just sends.

        } else {
            // For SMTP accounts
            if (!account.smtpHost || !account.smtpPort) {
                return { success: false, error: 'SMTP configuration incomplete' };
            }

            const smtpPassword = account.smtpPassword ? decrypt(account.smtpPassword) : '';

            transporter = nodemailer.createTransport({
                host: account.smtpHost,
                port: account.smtpPort,
                secure: account.smtpSecure,
                auth: {
                    user: account.smtpUsername || account.email,
                    pass: smtpPassword,
                },
                connectionTimeout: 10000,
            });
        }

        // Use fromName if set, otherwise displayName
        const senderName = accountWithSchedule.fromName || account.displayName;

        // Append signature if set
        let emailText = options.text;
        let emailHtml = options.html;
        if (accountWithSchedule.signature) {
            // Simple signature append
            emailText = `${options.text}\n\n${accountWithSchedule.signature}`;
            if (emailHtml) {
                emailHtml = `${emailHtml}<br><br>${accountWithSchedule.signature.replace(/\n/g, '<br>')}`;
            }
        }

        // Send the email
        const result = await transporter.sendMail({
            from: `"${senderName}" <${account.email}>`,
            to: options.to,
            cc: options.cc,
            bcc: options.bcc,
            subject: options.subject,
            text: emailText,
            html: emailHtml,
            headers: options.headers,
            messageId: options.messageId
        });

        // Update sent count
        await prisma.emailAccount.update({
            where: { id: accountId },
            data: {
                sentToday: { increment: 1 },
                connectionStatus: 'connected',
            }
        });

        console.log(`[Email] Sent successfully to ${options.to}. ID: ${result.messageId}`);
        return { success: true, messageId: result.messageId };
    } catch (error) {
        console.error('Send email error detail:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to send email'
        };
    }
}

/**
 * Replace merge variables in email content
 */
export function replaceMergeVariables(
    template: string,
    contact: {
        email: string;
        firstName?: string | null;
        lastName?: string | null;
        company?: string | null;
        jobTitle?: string | null;
    }
): string {
    return template
        .replace(/\{\{email\}\}/g, contact.email)
        .replace(/\{\{firstName\}\}/g, contact.firstName || '')
        .replace(/\{\{lastName\}\}/g, contact.lastName || '')
        .replace(/\{\{company\}\}/g, contact.company || '')
        .replace(/\{\{jobTitle\}\}/g, contact.jobTitle || '');
}
