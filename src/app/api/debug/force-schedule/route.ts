
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        // Update ALL campaigns to be wide open
        const campaigns = await prisma.campaign.findMany(); // Find ALL, not just by name

        for (const camp of campaigns) {
            await prisma.campaignSettings.upsert({
                where: { campaignId: camp.id },
                create: {
                    campaignId: camp.id,
                    scheduleStart: '00:00',
                    scheduleEnd: '23:59',
                },
                update: {
                    scheduleStart: '00:00',
                    scheduleEnd: '23:59'
                }
            });

            await prisma.campaignContact.updateMany({
                where: { campaignId: camp.id },
                data: {
                    status: 'pending', // Reset to pending to retry
                    nextScheduledAt: new Date(Date.now() - 60000)
                }
            });
        }

        return NextResponse.json({
            success: true,
            message: `Updated schedule for ALL ${campaigns.length} campaigns to 00:00 - 23:59.`
        });

    } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 });
    }
}
