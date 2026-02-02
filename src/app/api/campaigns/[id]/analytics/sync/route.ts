import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

/**
 * POST: Force recalculate analytics for a campaign
 */
export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        // 1. Get all sent emails for this campaign
        const sentEmails = await prisma.sentEmail.findMany({
            where: { campaignId }
        });

        // 2. Aggregate counts
        const totalSent = sentEmails.length;
        const totalOpened = sentEmails.filter(e => e.openedAt !== null).length;
        const totalClicked = sentEmails.filter(e => e.clickedAt !== null).length;
        const totalReplied = sentEmails.filter(e => e.repliedAt !== null).length;
        const totalBounced = sentEmails.filter(e => e.bouncedAt !== null).length;

        // Count contacts (may differ if multiple emails sent to same contact, but usually 1:1 for main count)
        // We can just query campaign.contacts count
        const campaign = await prisma.campaign.findUnique({
            where: { id: campaignId },
            include: { _count: { select: { contacts: true } } }
        });
        const totalContacts = campaign?._count.contacts || 0;

        // 3. Update CampaignAnalytics table
        const analytics = await prisma.campaignAnalytics.upsert({
            where: { campaignId },
            create: {
                campaignId,
                totalContacts,
                sentCount: totalSent,
                openCount: totalOpened,
                clickCount: totalClicked,
                replyCount: totalReplied,
                bounceCount: totalBounced
            },
            update: {
                totalContacts, // Update this too just in case
                sentCount: totalSent,
                openCount: totalOpened,
                clickCount: totalClicked,
                replyCount: totalReplied,
                bounceCount: totalBounced
            }
        });

        return NextResponse.json({
            success: true,
            data: analytics
        });

    } catch (error) {
        console.error('Error syncing analytics:', error);
        return NextResponse.json({
            error: 'Failed to sync analytics',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
