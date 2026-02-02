import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { replaceVariables } from '@/lib/variables';
import { sendEmail } from '@/lib/email';

export async function POST(request: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
        }
        const userId = session.user.id;

        const body = await request.json();
        const { campaignId, recipientEmail, contactId, subject, body: emailBody, emailAccountId } = body;

        if (!recipientEmail || !subject || !emailBody) {
            return NextResponse.json({
                success: false,
                error: 'Missing required fields: recipientEmail, subject, body'
            }, { status: 400 });
        }

        // Fetch contact data if contactId provided
        let contactData: any = {};
        if (contactId) {
            const contact = await prisma.contact.findUnique({
                where: { id: contactId }
            });
            if (contact) {
                contactData = contact;
            }
        }

        // Replace variables in subject and body
        // [FIX] Strip "Test:" or "Test " or "[TEST]" prefix if present to send "real" looking email
        let cleanSubject = subject;
        const lowerSubject = cleanSubject.toLowerCase();
        if (lowerSubject.startsWith('test:')) {
            cleanSubject = cleanSubject.substring(5).trim();
        } else if (lowerSubject.startsWith('test ')) {
            cleanSubject = cleanSubject.substring(5).trim();
        } else if (lowerSubject.startsWith('[test]')) {
            cleanSubject = cleanSubject.substring(6).trim();
        }

        const finalSubject = replaceVariables(cleanSubject, contactData, '[Not Set]');
        const finalBody = replaceVariables(emailBody, contactData, '[Not Set]');

        // Fetch email account credentials
        let emailAccount = null;
        if (emailAccountId) {
            emailAccount = await prisma.emailAccount.findUnique({
                where: { id: emailAccountId }
            });
        } else {
            // If no email account specified, find first active account for this user
            const workspaceId = (session.user as any).workspaceId || session.user.id;
            emailAccount = await prisma.emailAccount.findFirst({
                where: {
                    workspaceId: workspaceId,
                    isActive: true
                }
            });
        }

        if (!emailAccount) {
            return NextResponse.json({
                success: false,
                error: 'No active email account found. Please connect an email account first.'
            }, { status: 400 });
        }

        // Use the robust sendEmail function which handles OAuth refreshing
        const result = await sendEmail(emailAccount.id, {
            to: recipientEmail,
            subject: finalSubject,
            text: finalBody.replace(/<[^>]*>?/gm, ''), // Simple strip tags for text version
            html: finalBody,
        });

        if (!result.success) {
            throw new Error(result.error || 'Failed to send email');
        }

        return NextResponse.json({
            success: true,
            message: 'Test email sent successfully',
            messageId: result.messageId,
            preview: {
                subject: finalSubject,
                body: finalBody,
            },
        });
    } catch (error: any) {
        console.error('Error sending test email:', error);
        return NextResponse.json({
            success: false,
            error: error.message || 'Failed to send test email',
        }, { status: 500 });
    }
}
