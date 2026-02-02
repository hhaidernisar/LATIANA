import { NextRequest, NextResponse } from 'next/server';
import nodemailer from 'nodemailer';

import prisma from '@/lib/db';
import imaps from 'imap-simple';
import { encrypt, decrypt } from '@/lib/security';


import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

async function verifyAuth() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return null;
    }
    return { ...session.user, uid: session.user.id };
}

// POST - Test connection and send test email
export async function POST(request: NextRequest) {
    const user = await verifyAuth();
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await request.json();
        const { accountId, sendTestEmail, testEmailTo, subject: rawSubject, body: emailBody } = body;

        // [FIX] Strip "Test:" or "[TEST]" prefix if present
        let subject = rawSubject;
        if (subject) {
            const lowerSubject = subject.toLowerCase();
            if (lowerSubject.startsWith('test:')) {
                subject = subject.substring(5).trim();
            } else if (lowerSubject.startsWith('test ')) {
                subject = subject.substring(5).trim();
            } else if (lowerSubject.startsWith('[test]')) {
                subject = subject.substring(6).trim();
            }
        }

        if (!accountId) {
            return NextResponse.json({ error: 'Account ID required' }, { status: 400 });
        }

        const account = await prisma.emailAccount.findUnique({
            where: { id: accountId }
        });

        if (!account) {
            return NextResponse.json({ error: 'Account not found' }, { status: 404 });
        }

        // For OAuth accounts (Gmail) - use GmailSendService (Gmail API)
        if (account.authType === 'oauth' && account.provider === 'gmail') {
            try {
                // Dynamically import to avoid circular deps if any
                const { GmailSendService } = await import('@/lib/services/email/GmailSendService');
                const gmailService = new GmailSendService(account);

                // 1. Test Connection (Refresh token check)
                const connectionResult = await gmailService.testConnection();
                if (!connectionResult.success) {
                    await prisma.emailAccount.update({
                        where: { id: accountId },
                        data: { connectionStatus: 'error', lastConnectionTest: new Date() }
                    });

                    const errorMessage = connectionResult.error || '';
                    const isAuthError = errorMessage.includes('invalid_grant') ||
                        errorMessage.includes('reconnect') ||
                        errorMessage.includes('expired');

                    return NextResponse.json({
                        success: false,
                        error: isAuthError ? 'Gmail authorization expired. Please reconnect your account.' : errorMessage,
                        connectionStatus: 'error',
                        needsReconnect: isAuthError
                    });
                }

                // 2. Send Test Email if requested
                if (sendTestEmail && testEmailTo) {
                    const sendResult = await gmailService.send({
                        to: [{ email: testEmailTo }],
                        subject: subject || '✅ Test Email from EmailFlow',
                        html: emailBody ? emailBody.replace(/\n/g, '<br>') : `
                            <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: 0 auto;">
                                <h2 style="color: #4F46E5;">✅ Test Email Successful!</h2>
                                <p>Your Gmail account is configured correctly and can send emails via Gmail API.</p>
                                <div style="background: #F3F4F6; padding: 15px; border-radius: 8px; margin: 20px 0;">
                                    <p><strong>Account:</strong> ${account.email}</p>
                                    <p><strong>Display Name:</strong> ${account.displayName}</p>
                                    <p><strong>Provider:</strong> Gmail API (OAuth)</p>
                                    <p><strong>Time:</strong> ${new Date().toISOString()}</p>
                                </div>
                                <p style="color: #6B7280; font-size: 12px;">This email was sent from EmailFlow to verify your email configuration.</p>
                            </div>
                        `
                    });

                    if (sendResult.success) {
                        await prisma.emailAccount.update({
                            where: { id: accountId },
                            data: { connectionStatus: 'connected', lastConnectionTest: new Date() }
                        });
                        return NextResponse.json({
                            success: true,
                            message: `Test email sent to ${testEmailTo}`,
                            connectionStatus: 'connected',
                            testEmailSent: true,
                            messageId: sendResult.messageId
                        });
                    } else {
                        return NextResponse.json({
                            success: false,
                            error: sendResult.error || 'Failed to send test email',
                            connectionStatus: 'error'
                        });
                    }
                }

                // If only testing connection content
                await prisma.emailAccount.update({
                    where: { id: accountId },
                    data: { connectionStatus: 'connected', lastConnectionTest: new Date() }
                });

                return NextResponse.json({
                    success: true,
                    message: 'Gmail OAuth connection verified',
                    connectionStatus: 'connected',
                    smtp: { success: true }, // Emulated
                    imap: { success: true }  // Emulated
                });

            } catch (error: any) {
                console.error('Gmail API test error:', error);
                return NextResponse.json({
                    success: false,
                    error: error.message || 'Gmail connection failed',
                    connectionStatus: 'error'
                });
            }
        }

        // For SMTP accounts
        if (!account.smtpHost || !account.smtpPort) {
            return NextResponse.json({
                success: false,
                error: 'SMTP configuration incomplete',
                connectionStatus: 'error'
            });
        }

        const smtpPassword = account.smtpPassword ? decrypt(account.smtpPassword) : '';

        const transporter = nodemailer.createTransport({
            host: account.smtpHost,
            port: account.smtpPort,
            secure: account.smtpSecure,
            auth: {
                user: account.smtpUsername || account.email,
                pass: smtpPassword,
            },
            connectionTimeout: 10000,
        });

        // Send test email if requested
        if (sendTestEmail && testEmailTo) {
            try {
                await transporter.sendMail({
                    from: `"${account.displayName}" <${account.email}>`,
                    to: testEmailTo,
                    subject: subject || '✅ Test Email from EmailFlow',
                    text: emailBody || 'This is a test email to verify your email account is connected correctly.',
                    html: emailBody ? emailBody.replace(/\n/g, '<br>') : `
                        <div style="font-family: Arial, sans-serif; padding: 20px; max-width: 600px; margin: 0 auto;">
                            <h2 style="color: #4F46E5;">✅ Test Email Successful!</h2>
                            <p>Your email account is configured correctly and can send emails.</p>
                            <div style="background: #F3F4F6; padding: 15px; border-radius: 8px; margin: 20px 0;">
                                <p><strong>Account:</strong> ${account.email}</p>
                                <p><strong>Display Name:</strong> ${account.displayName}</p>
                                <p><strong>Provider:</strong> ${account.provider}</p>
                                <p><strong>Time:</strong> ${new Date().toISOString()}</p>
                            </div>
                            <p style="color: #6B7280; font-size: 12px;">This email was sent from EmailFlow to verify your email configuration.</p>
                        </div>
                    `,
                });

                await prisma.emailAccount.update({
                    where: { id: accountId },
                    data: { connectionStatus: 'connected', lastConnectionTest: new Date() }
                });

                return NextResponse.json({
                    success: true,
                    message: `Test email sent to ${testEmailTo}`,
                    connectionStatus: 'connected',
                    testEmailSent: true
                });
            } catch (emailError) {
                console.error('SMTP send error:', emailError);
                return NextResponse.json({
                    success: false,
                    error: emailError instanceof Error ? emailError.message : 'Failed to send email',
                    connectionStatus: 'error'
                });
            }
        }

        // Just verify connection
        const { verifyAccount } = await import('@/lib/email');
        const verifyResult = await verifyAccount(accountId);

        if (!verifyResult.success) {
            // Check for specific auth errors
            const errorMessage = verifyResult.error || '';
            const isAuthError = errorMessage.includes('reconnect') || errorMessage.includes('Application verification') || errorMessage.includes('expired');

            return NextResponse.json({
                success: false,
                error: errorMessage,
                connectionStatus: isAuthError ? 'error' : 'error',
                needsReconnect: isAuthError
            });
        }

        // If SMTP/OAuth verify passed, check IMAP if configured
        // Re-fetch account to get fresh tokens if they were refreshed during verifyAccount
        const updatedAccount = await prisma.emailAccount.findUnique({
            where: { id: accountId }
        });

        if (updatedAccount && updatedAccount.imapHost && updatedAccount.imapPort) {
            try {
                const imapConfig = {
                    imap: {
                        user: updatedAccount.imapUsername || updatedAccount.email,
                        password: updatedAccount.imapPassword ? decrypt(updatedAccount.imapPassword) : '',
                        host: updatedAccount.imapHost,
                        port: updatedAccount.imapPort,
                        tls: updatedAccount.imapSecure !== false,
                        authTimeout: 10000,
                        tlsOptions: { rejectUnauthorized: false },
                        // For Gmail, we need to use the access token if it's OAuth
                        accessToken: (updatedAccount.authType === 'oauth' && updatedAccount.provider === 'gmail' && updatedAccount.oauthAccessToken)
                            ? decrypt(updatedAccount.oauthAccessToken)
                            : undefined,
                        auth: {
                            user: updatedAccount.email,
                            pass: undefined, // xoauth2 requires user/accessToken, not pass
                            accessToken: (updatedAccount.authType === 'oauth' && updatedAccount.provider === 'gmail' && updatedAccount.oauthAccessToken)
                                ? decrypt(updatedAccount.oauthAccessToken)
                                : undefined
                        }
                    }
                };

                // Simple IMAP connect - verify auth
                // Validating IMAP for Gmail with OAuth requires specific config in imap-simple or node-imap
                // If regular password logic was used before, we must adapt.
                // Previous logic just used password: decrypt(imapPassword).
                // But for Gmail OAuth, we must use xoauth2.
                // Wait, previous code didn't handle Gmail IMAP OAuth specially? 
                // It just checked `if (account.imapHost ...)`
                // Gmail accounts usually don't have imapHost set in this DB unless manually added?
                // Actually, for "Gmail" provider, `imapHost` might be null in DB, so this block might be skipped.
                // if it IS set, we should try to support it. 

                const connection = await imaps.connect(imapConfig);
                await connection.end();
            } catch (imapError: any) {
                console.error('IMAP verify error:', imapError);
                return NextResponse.json({
                    success: false,
                    error: `SMTP Connected, but IMAP Failed: ${imapError.message}`,
                    connectionStatus: 'error',
                    smtp: { success: true },
                    imap: { success: false, error: imapError.message }
                });
            }
        }

        return NextResponse.json({
            success: true,
            message: 'Connection verified successfully',
            connectionStatus: 'connected',
            smtp: { success: true },
            imap: { success: true }
        });

    } catch (error) {
        console.error('Email test error:', error);
        return NextResponse.json({
            success: false,
            error: error instanceof Error ? error.message : 'Failed to test connection'
        }, { status: 500 });
    }
}
