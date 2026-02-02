
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const campaignName = 'saad kg test';

        const campaign = await prisma.campaign.findFirst({
            where: { name: campaignName }
        });

        if (!campaign) {
            return NextResponse.json({ error: 'Campaign not found' });
        }

        // Reset all contacts in this campaign
        const updated = await prisma.campaignContact.updateMany({
            where: { campaignId: campaign.id },
            data: {
                status: 'pending',
                currentStep: 0,
                nextScheduledAt: new Date(Date.now() - 60000), // Set to 1 min ago instead of null to be safe
                lastSentAt: null,
                messageIds: {},
                variantAssignments: {}
            }
        });

        // Also clear sent logs for this campaign so we can see new ones
        await prisma.sentEmail.deleteMany({
            where: { campaignId: campaign.id }
        });

        // Also reset contact status in main table
        // We find contact IDs first
        const contacts = await prisma.campaignContact.findMany({
            where: { campaignId: campaign.id },
            select: { contactId: true }
        });

        await prisma.contact.updateMany({
            where: { id: { in: contacts.map(c => c.contactId) } },
            data: { status: 'Not Contacted' }
        });

        return NextResponse.json({
            success: true,
            message: `Reset ${updated.count} contacts in campaign "${campaign.name}"`,
            clearedLogs: true
        });

    } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 });
    }
}
