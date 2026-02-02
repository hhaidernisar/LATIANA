import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { sendEmail, replaceMergeVariables } from '@/lib/email';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

// POST - Start sending emails for a campaign
export async function POST(request: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await request.json();
        const { campaignId, limit = 10 } = body;

        if (!campaignId) {
            return NextResponse.json({ error: 'Campaign ID required' }, { status: 400 });
        }

        // Get campaign with sequences and email accounts
        const campaign = await prisma.campaign.findUnique({
            where: { id: campaignId },
            include: {
                sequences: { orderBy: { stepNumber: 'asc' } },
                emailAccounts: { include: { emailAccount: true } },
                emailAccounts: { include: { emailAccount: true } },
                // Contacts fetched separately below to handle pending + active (follow-ups)
            }
        });

        if (!campaign) {
            return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
        }

        if (campaign.status !== 'active') {
            return NextResponse.json({ error: 'Campaign is not active' }, { status: 400 });
        }

        if (campaign.sequences.length === 0) {
            return NextResponse.json({ error: 'Campaign has no email sequences' }, { status: 400 });
        }

        const activeAccounts = campaign.emailAccounts
            .map(ca => ca.emailAccount)
            .filter(a => a.isActive && a.sentToday < a.dailyLimit);

        if (activeAccounts.length === 0) {
            return NextResponse.json({ error: 'No active email accounts available' }, { status: 400 });
        }

        // Query logic updated to catch BOTH new emails (Pending) and Follow-ups (Active + Scheduled time passed)
        const pendingContacts = await prisma.campaignContact.findMany({
            where: {
                campaignId: campaignId,
                OR: [
                    { status: 'pending' }, // Step 1
                    {
                        status: 'active',
                        nextScheduledAt: { lte: new Date() } // Scheduled time has passed
                    }
                ]
            },
            take: limit,
            include: { contact: true }
        });

        if (pendingContacts.length === 0) {
            return NextResponse.json({
                success: true,
                message: 'No pending contacts to send to',
                sent: 0
            });
        }

        let sentCount = 0;
        let errorCount = 0;
        const errors: string[] = [];

        // Round-robin through email accounts
        let accountIndex = 0;

        for (const campaignContact of pendingContacts) {
            const contact = campaignContact.contact;

            // Determine Step
            const currentStep = campaignContact.currentStep;

            // Find the sequence for the current step (using variantLetter 'A' as default or checking assignments)
            // THREADING FIX: Use Step 1's subject for all follow-ups to ensure Gmail threads them correctly
            // [FIX] Handle Variants: Find the SPECIFIC variant the contact received in Step 1

            // Get variant assignment if exists (assumed A if not)
            const variantMap = (campaignContact.variantAssignments as Record<string, string>) || {};
            const assignedVariant = variantMap[currentStep.toString()] || 'A';

            const currentSequence = campaign.sequences.find(
                s => s.stepNumber === currentStep && s.variantLetter === assignedVariant
            );

            if (!currentSequence) {
                // If sequence not found for this step (e.g. end of campaign), mark as completed
                await prisma.campaignContact.update({
                    where: { id: campaignContact.id },
                    data: { status: 'completed' }
                });
                continue;
            }

            // Get next available account (round-robin)
            const account = activeAccounts[accountIndex % activeAccounts.length];
            accountIndex++;

            // Check daily limit
            if (account.sentToday >= account.dailyLimit) {
                continue;
            }

            // Replace merge variables
            // Resolve Subject: Follow-ups use Step 1 Subject to Thread
            let subjectStr = currentSequence.subject;
            if (currentStep > 1) {
                const step1Variant = variantMap['1'] || 'A';
                const step1 = campaign.sequences.find(s => s.stepNumber === 1 && s.variantLetter === step1Variant);
                if (step1) {
                    // [FIX] Prepend "Re:" if not present (case-insensitive check)
                    const cleanStep1Subject = step1.subject;
                    if (!cleanStep1Subject.toLowerCase().startsWith('re:')) {
                        subjectStr = `Re: ${cleanStep1Subject}`;
                    } else {
                        subjectStr = cleanStep1Subject;
                    }
                } else { // Fallback
                    const step1Any = campaign.sequences.find(s => s.stepNumber === 1);
                    if (step1Any) {
                        const cleanStep1AnySubject = step1Any.subject;
                        if (!cleanStep1AnySubject.toLowerCase().startsWith('re:')) {
                            subjectStr = `Re: ${cleanStep1AnySubject}`;
                        } else {
                            subjectStr = cleanStep1AnySubject;
                        }
                    }
                }
            }

            const subject = replaceMergeVariables(subjectStr, contact);
            const emailBody = replaceMergeVariables(currentSequence.body, contact);

            // Threading Headers
            // Get previous message IDs for threading
            const messageIds = (campaignContact.messageIds as Record<string, string>) || {};
            const previousMessageIds = Object.values(messageIds);

            const headers: Record<string, string> = {};
            if (currentStep > 1 && previousMessageIds.length > 0) {
                const lastMessageId = previousMessageIds[previousMessageIds.length - 1];
                // Ensure ID is wrapped in <>
                headers['In-Reply-To'] = lastMessageId.startsWith('<') ? lastMessageId : `<${lastMessageId}>`;
                headers['References'] = previousMessageIds.map(id => id.startsWith('<') ? id : `<${id}>`).join(' ');
            }

            // Send the email
            const result = await sendEmail(account.id, {
                to: contact.email,
                subject,
                text: emailBody,
                html: emailBody.replace(/\n/g, '<br>'),
                headers: headers
                // sendEmail util needs to handle headers -> nodemailer options.headers
            });

            if (result.success) {
                sentCount++;

                // Store Message ID - Prefer RFC 5322 ID (valid for In-Reply-To)
                const storedMessageId = result.headerMessageId || result.messageId || '';
                const newMessageIds = { ...messageIds, [currentStep.toString()]: storedMessageId };

                // Calculate next scheduled time
                const nextSequence = campaign.sequences.find(
                    s => s.stepNumber === currentStep + 1
                );
                let nextScheduledAt = null;
                // Default wait time?
                if (nextSequence) {
                    // Simple logic: add waitDays
                    const waitDays = nextSequence.waitDays || 1;
                    // TODO: Use waitHours/Minutes if available in ExtendedStep interface logic
                    nextScheduledAt = new Date(Date.now() + waitDays * 24 * 60 * 60 * 1000);
                }

                // Update campaign contact status
                await prisma.campaignContact.update({
                    where: { id: campaignContact.id },
                    data: {
                        status: nextScheduledAt ? 'active' : 'completed',
                        lastSentAt: new Date(),
                        currentStep: campaignContact.currentStep + 1,
                        messageIds: newMessageIds,
                        nextScheduledAt: nextScheduledAt
                    }
                });

                // Create sent email record
                await prisma.sentEmail.create({
                    data: {
                        emailAccountId: account.id,
                        contactId: contact.id,
                        campaignId: campaign.id,
                        sequenceId: currentSequence.id,
                        subject,
                        variant: currentSequence.variantLetter,
                        sentAt: new Date(),
                        messageId: storedMessageId // Save proper ID
                    }
                });
            } else {
                errorCount++;
                errors.push(`${contact.email}: ${result.error}`);
            }
        }

        return NextResponse.json({
            success: true,
            sent: sentCount,
            errors: errorCount,
            errorDetails: errors.length > 0 ? errors.slice(0, 5) : undefined,
        });
    } catch (error) {
        console.error('Error sending campaign emails:', error);
        return NextResponse.json({ error: 'Failed to send emails' }, { status: 500 });
    }
}
