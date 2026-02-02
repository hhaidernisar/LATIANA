import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import nodemailer from 'nodemailer';
import { decrypt } from '@/lib/security';
import { GmailSendService } from '@/lib/services/email/GmailSendService';

export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session?.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await request.json();
        const { stepNumber, variantLetter } = body;

        if (!stepNumber || !variantLetter) {
            return NextResponse.json({ error: 'Missing defined step or variant' }, { status: 400 });
        }

        // 1. Get First Campaign Contact
        const campaignContact = await prisma.campaignContact.findFirst({
            where: { campaignId },
            include: { contact: true },
            orderBy: { createdAt: 'desc' } // Newest contact
        });

        if (!campaignContact) {
            return NextResponse.json({ error: 'No contacts in campaign to test with' }, { status: 400 });
        }

        // 2. Get Step Content
        const sequence = await prisma.campaignSequence.findFirst({
            where: {
                campaignId,
                stepNumber,
                variantLetter
            }
        });

        if (!sequence) {
            return NextResponse.json({ error: 'Sequence step not found' }, { status: 404 });
        }

        // 3. Get Assigned Email Account (or use first valid one from campaign)
        // Check explicit assignment first
        let emailAccount = await prisma.campaignEmailAccount.findFirst({
            where: { campaignId },
            include: { emailAccount: true }
        });

        // If no campaign account, try to find any account owned by user? No, must be campaign account.
        if (!emailAccount) {
            return NextResponse.json({ error: 'No email account assigned to this campaign' }, { status: 400 });
        }

        const account = emailAccount.emailAccount;

        // 4. Render Variables
        const contact = campaignContact.contact;
        let subject = sequence.subject;
        let htmlBody = sequence.body;

        // [FIX] Mimic threading for Follow-ups (Step > 1)
        let replyToMessageId: string | undefined;
        let references: string[] = [];

        // If testing step 2+, try to use Test 1's subject to show how it threads in Gmail
        if (Number(stepNumber) > 1) {
            const step1 = await prisma.campaignSequence.findFirst({
                where: {
                    campaignId,
                    stepNumber: 1,
                    // Try to match variant if possible, else just take A
                    variantLetter: variantLetter || 'A'
                }
            });

            // If exact variant not found at step 1 (e.g. testing Variant B of step 2, but step 1 only has A), fallback
            let baseSubject = '';
            if (step1) {
                baseSubject = step1.subject;
            } else {
                // Fallback to finding ANY step 1
                const anyStep1 = await prisma.campaignSequence.findFirst({
                    where: { campaignId, stepNumber: 1 }
                });
                if (anyStep1) baseSubject = anyStep1.subject;
            }

            if (baseSubject) {
                // Check if starts with Re:
                if (!baseSubject.toLowerCase().startsWith('re:')) {
                    subject = `Re: ${baseSubject}`;
                } else {
                    subject = baseSubject;
                }
            }

            // [NEW] Fetch previous test emails to get Message-IDs for true threading
            // We want the LAST sent test email to this contact for this campaign
            const previousEmails = await prisma.sentEmail.findMany({
                where: {
                    campaignId,
                    contactId: contact.id,
                    type: 'test' // Only look for other tests
                },
                orderBy: { sentAt: 'asc' },
                select: { messageId: true }
            });

            if (previousEmails.length > 0) {
                const validIds = previousEmails.map(e => e.messageId).filter(Boolean) as string[];
                if (validIds.length > 0) {
                    references = validIds;
                    replyToMessageId = validIds[validIds.length - 1];
                }
            }
        }

        const variables: Record<string, string> = {
            firstName: contact.firstName || '',
            lastName: contact.lastName || '',
            email: contact.email,
            company: contact.company || '',
            jobTitle: contact.jobTitle || '',
            yourEmailName: account.displayName || account.email
        };

        // Simple replacements
        Object.entries(variables).forEach(([key, value]) => {
            const regex = new RegExp(`{{${key}}}`, 'gi');
            subject = subject.replace(regex, value);
            htmlBody = htmlBody.replace(regex, value);
        });

        // 5. Send Email
        let sent = false;
        let errorMsg = '';
        let sentMessageId: string | undefined;

        if (account.authType === 'oauth' && account.provider === 'gmail') {
            try {
                const gmailService = new GmailSendService(account);
                const result = await gmailService.send({
                    to: [{ email: contact.email }],
                    subject: subject, // [FIX] Removed [TEST] prefix
                    html: htmlBody.replace(/\n/g, '<br />'),
                    replyToMessageId, // Pass threading headers
                    references
                });
                if (result.success) {
                    sent = true;
                    // [FIX] Use headerMessageId (RFC 5322) for threading, fallback to messageId
                    sentMessageId = result.headerMessageId || result.messageId;
                } else {
                    errorMsg = result.error || 'Gmail send failed';
                }
            } catch (e: any) {
                errorMsg = e.message;
            }
        } else if (account.smtpHost && account.smtpPort) {
            try {
                const password = account.smtpPassword ? decrypt(account.smtpPassword) : '';
                const transporter = nodemailer.createTransport({
                    host: account.smtpHost,
                    port: account.smtpPort,
                    secure: account.smtpSecure,
                    auth: {
                        user: account.smtpUsername || account.email,
                        pass: password
                    }
                });

                const info = await transporter.sendMail({
                    from: `"${account.displayName}" <${account.email}>`,
                    to: contact.email,
                    subject: subject, // [FIX] Removed [TEST] prefix
                    html: htmlBody.replace(/\n/g, '<br />'),
                    inReplyTo: replyToMessageId, // Nodemailer uses inReplyTo
                    references: references.length > 0 ? references.join(' ') : undefined
                });
                sent = true;
                sentMessageId = info.messageId;
            } catch (e: any) {
                errorMsg = e.message;
            }
        } else {
            errorMsg = 'Invalid account configuration';
        }

        if (sent) {
            // [NEW] Log the test email so future tests can thread off it
            await prisma.sentEmail.create({
                data: {
                    type: 'test',
                    emailAccountId: account.id,
                    campaignId,
                    contactId: contact.id,
                    subject: subject, // [FIX] Removed [TEST] prefix
                    // body field removed as it doesn't exist in SentEmail schema
                    sentAt: new Date(),
                    messageId: sentMessageId, // Critical for threading next time
                    sequenceId: sequence.id
                }
            });

            return NextResponse.json({
                success: true,
                contactEmail: contact.email
            });
        } else {
            return NextResponse.json({ error: errorMsg }, { status: 500 });
        }

    } catch (error) {
        console.error('Error sending test email:', error);
        return NextResponse.json({
            error: 'Failed to send test email',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
