
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
// import { getCurrentUser } from '@/lib/session';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function PATCH(request: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const { contactId, status } = await request.json();

        if (!contactId || !status) {
            return NextResponse.json({ error: 'Missing contactId or status' }, { status: 400 });
        }

        // 1. Find the latest campaign contact entry for this person
        const recentCampaignContact = await prisma.campaignContact.findFirst({
            where: { contactId: contactId },
            orderBy: { updatedAt: 'desc' }
        });

        if (recentCampaignContact) {
            // Update CampaignContact status
            await prisma.campaignContact.update({
                where: { id: recentCampaignContact.id },
                data: { status: status }
            });

            // Update Analytics if positive intent
            if (['interested', 'meeting_booked'].includes(status)) {
                // Should we increment reply/click? Maybe not count, just status. 
                // But we can ensure 'intent' in EmailMessage is updated too if we wanted.
            }

            return NextResponse.json({ success: true, updatedId: recentCampaignContact.id });
        } else {
            return NextResponse.json({ error: 'Contact is not in any campaign' }, { status: 404 });
        }

    } catch (error: any) {
        console.error('Update status error:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
