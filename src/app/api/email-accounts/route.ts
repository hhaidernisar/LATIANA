import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { encrypt } from '@/lib/security';
import { ImapService } from '@/lib/services/email/ImapService';
import { SmtpService } from '@/lib/services/email/SmtpService';
import { requireAuth } from '@/lib/api-security';

export async function GET(req: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const accounts = await prisma.emailAccount.findMany({
            where: { workspaceId },
            select: {
                id: true,
                email: true,
                displayName: true,
                provider: true,
                connectionStatus: true,
                lastConnectionTest: true,
                // lastError: true, // Removed as per schema
                dailyLimit: true,
                sentToday: true,
                isWarming: true,
                isActive: true, // Added
                authType: true, // Added
                healthScore: true,
                createdAt: true, // Added for sorting/display
                // Do NOT select sensitive fields like password/token
            }
        });

        return NextResponse.json(accounts);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const body = await req.json();
        const {
            displayName,
            email,
            provider, // 'custom', 'gmail', 'outlook'
            imap,
            smtp
        } = body;

        // Validation
        if (!email || !provider) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        let encryptedImapPassword = null;
        let encryptedSmtpPassword = null;

        // If Custom/IMAP/SMTP, test connection first
        if (provider === 'custom' || provider === 'imap' || provider === 'smtp') {
            if (imap) {
                const imapTest = await ImapService.testConnection(imap);
                if (!imapTest.success) {
                    return NextResponse.json({ error: `IMAP Connection Failed: ${imapTest.error}` }, { status: 400 });
                }
                if (imap.password) {
                    encryptedImapPassword = encrypt(imap.password);
                }
            }

            if (smtp) {
                const smtpTest = await SmtpService.testConnection(smtp);
                if (!smtpTest.success) {
                    return NextResponse.json({ error: `SMTP Connection Failed: ${smtpTest.error}` }, { status: 400 });
                }
                if (smtp.password) {
                    encryptedSmtpPassword = encrypt(smtp.password);
                }
            }
        }

        // Create Account
        const account = await prisma.emailAccount.create({
            data: {
                workspaceId,
                email,
                displayName,
                provider,
                authType: 'password', // or oauth for others
                imapHost: imap?.host,
                imapPort: imap?.port,
                imapUsername: imap?.username,
                imapPassword: encryptedImapPassword,
                imapSecure: imap?.secure || true,
                smtpHost: smtp?.host,
                smtpPort: smtp?.port,
                smtpUsername: smtp?.username,
                smtpPassword: encryptedSmtpPassword,
                smtpSecure: smtp?.secure || false,
                connectionStatus: 'connected',
                lastConnectionTest: new Date(),
            }
        });

        return NextResponse.json(account);

    } catch (error: any) {
        console.error('Error creating email account:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
