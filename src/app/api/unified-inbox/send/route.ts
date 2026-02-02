import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api-security';
import { prisma } from '@/lib/db';
import { GmailActionService } from '@/lib/services/email/GmailActionService';

export async function POST(request: NextRequest) {
    try {
        const { error, user, workspaceId } = await requireAuth();
        if (error) return error;

        const body = await request.json();
        const { accountId, to, subject, body: emailBody, inReplyTo, references, threadId } = body;

        if (!accountId || !to || !subject || !emailBody) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        // Verify account ownership
        const account = await prisma.emailAccount.findFirst({
            where: {
                id: accountId,
                workspaceId: workspaceId!
            }
        });

        if (!account) {
            return NextResponse.json({ error: 'Account not found' }, { status: 404 });
        }

        const actionService = new GmailActionService(accountId);
        // Pass account name and email to ensure correct "From" header
        const result = await actionService.sendEmail(
            to,
            subject,
            // Check if body is HTML (simple check). If not, convert newlines to <br>
            /<[a-z][\s\S]*>/i.test(emailBody)
                ? emailBody
                : emailBody.replace(/\r\n/g, '<br>').replace(/\n/g, '<br>'),
            inReplyTo,
            references,
            threadId,
            account.displayName || undefined,  // Pass name if available
            account.email               // Pass email
        );
        await actionService.cleanup();

        if (result.success) {
            // Save to database so it appears in the conversation
            try {
                // We need to link it to a conversation. 
                // If threadId is provided, we can find the conversation by threadId or create one.
                // Assuming 'conversationId' might be passed, or we find it via references.
                // For simplicity, if no conversationId is passed, we might fail to show it in a specific 'chat' 
                // but we can still save the message.

                // Ideally the frontend sends conversationId. Let's add it to destructuring if present.
                // const { conversationId } = body; 

                // For now, let's try to find conversation by threadId if available
                let conversationId = body.conversationId;

                if (!conversationId && threadId) {
                    const existingMsg = await prisma.uniboxMessage.findFirst({
                        where: { threadId },
                        select: { conversationId: true }
                    });
                    if (existingMsg) conversationId = existingMsg.conversationId;
                }

                if (conversationId) {
                    await prisma.uniboxMessage.create({
                        data: {
                            conversationId,
                            workspaceId,
                            emailAccountId: accountId,
                            messageId: result.messageId || `sent-${Date.now()}`,
                            threadId: threadId || result.messageId, // Use messageId as thread if new
                            direction: 'outbound',
                            fromEmail: account.email,
                            fromName: account.displayName,
                            toEmails: [to], // Store as array
                            subject,
                            bodyHtml: emailBody, // Assuming WYSIWYG sends HTML
                            bodyText: emailBody.replace(/<[^>]*>?/gm, ''),
                            status: 'delivered',
                            isRead: true,
                            sentAt: new Date()
                        }
                    });

                    // distinct update to conversation 'lastMessageAt'
                    await prisma.uniboxConversation.update({
                        where: { id: conversationId },
                        data: {
                            lastMessageAt: new Date(),
                            lastMessagePreview: emailBody.substring(0, 100).replace(/<[^>]*>?/gm, ''),
                            lastMessageDirection: 'outbound'
                        }
                    });
                }
            } catch (dbError) {
                console.error('Failed to save sent message to DB:', dbError);
                // Don't fail the request, just log it. The email was sent.
            }

            return NextResponse.json({ success: true, messageId: result.messageId });
        } else {
            return NextResponse.json({ error: result.error }, { status: 500 });
        }

    } catch (error: any) {
        console.error('Error sending email:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
