
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { contactId, campaignId, reason } = body;

        if (!contactId) {
            return NextResponse.json({ error: 'Contact ID is required' }, { status: 400 });
        }

        // 1. Verify contact exists
        const contact = await prisma.contact.findUnique({
            where: { id: contactId }
        });

        if (!contact) {
            return NextResponse.json({ error: 'Contact not found' }, { status: 404 });
        }

        const workspaceId = contact.workspaceId; // Assuming contact relates to workspace

        // 2. Perform Unsubscribe Transaction
        await prisma.$transaction([
            // Update Global Contact
            prisma.contact.update({
                where: { id: contactId },
                data: {
                    status: 'unsubscribed',
                    unsubscribedAt: new Date(),
                    unsubscribeReason: reason
                }
            }),
            // Update all Campaign Assignments
            prisma.campaignContact.updateMany({
                where: { contactId: contactId },
                data: { status: 'unsubscribed' }
            }),
            // Add to Global Blacklist (Upsert to avoid error if already exists)
            prisma.globalBlacklist.upsert({
                where: {
                    email_workspaceId: { // Matches @@unique([email, workspaceId])
                        workspaceId: workspaceId,
                        email: contact.email
                    }
                },
                create: {
                    workspaceId: workspaceId,
                    email: contact.email,
                    reason: `Unsubscribed: ${reason || 'User request'}`
                },
                update: {} // No update needed if exists
            })
        ]);

        // 3. Log Event if we have a campaign context
        if (campaignId) {
            try {
                // Find sent email to link event? Or just generic
                const latestSent = await prisma.sentEmail.findFirst({
                    where: { campaignId, contactId },
                    orderBy: { sentAt: 'desc' },
                    select: { id: true, emailAccountId: true } // Need account ID for some analytics
                });

                if (latestSent) {
                    await prisma.campaignEvent.create({
                        data: {
                            campaignId,
                            contactId,
                            sentEmailId: latestSent.id,
                            eventType: 'unsubscribe',
                            metadata: { reason },
                            timestamp: new Date()
                        }
                    });
                    // Propagate stats (EventAggregator usually handles this, but explicit increment is safe)
                    await prisma.campaignAnalytics.upsert({
                        where: { campaignId },
                        create: { campaignId, unsubscribeCount: 1 },
                        update: { unsubscribeCount: { increment: 1 } }
                    });
                }
            } catch (e) {
                console.error('[Unsubscribe API] Failed to log analytics event', e);
            }
        }

        return NextResponse.json({
            success: true,
            message: 'Unsubscribed successfully'
        });

    } catch (error) {
        console.error('[Unsubscribe API] Error:', error);
        return NextResponse.json(
            { error: 'Internal server error processing unsubscribe' },
            { status: 500 }
        );
    }
}
