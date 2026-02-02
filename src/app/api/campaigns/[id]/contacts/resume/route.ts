import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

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
        const { contactIds } = body;

        if (!contactIds || !Array.isArray(contactIds)) {
            return NextResponse.json({ error: 'Invalid contactIds' }, { status: 400 });
        }

        const count = await prisma.campaignContact.updateMany({
            where: {
                campaignId,
                contactId: { in: contactIds },
                // Only resume if paused or perhaps errors? 
                // Usually just check if it exists. 
                // Let's assume we want to force status to pending.
            },
            data: {
                status: 'pending',
                pauseReason: null,
                pausedAt: null,
                resumedAt: new Date(),
                resumedBy: session.user.id
            }
        });

        return NextResponse.json({ success: true, count: count.count });
    } catch (error) {
        console.error('Error resuming contacts:', error);
        return NextResponse.json({
            error: 'Failed to resume contacts',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
