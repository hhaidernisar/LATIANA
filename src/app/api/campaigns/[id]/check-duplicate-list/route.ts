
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
        const { listId } = body;

        if (!listId) {
            return NextResponse.json({ error: 'List ID is required' }, { status: 400 });
        }

        // Check if any contacts from this list are already in the campaign
        // This logic depends on your data model.
        // Assuming CampaignContact has contactId and Campaign has generic link to contacts.

        // 1. Get all contact IDs in the list
        // 1. Get all contact IDs in the list via ContactListMember
        const members = await prisma.contactListMember.findMany({
            where: { listId: listId },
            select: { contactId: true }
        });

        const contactIdsInList = members.map(m => m.contactId);

        if (contactIdsInList.length === 0) {
            return NextResponse.json({ hasDuplicates: false, count: 0 });
        }

        // 2. Count how many of these are already in CampaignContact for this campaign
        const duplicateCount = await prisma.campaignContact.count({
            where: {
                campaignId: campaignId,
                contactId: { in: contactIdsInList }
            }
        });

        return NextResponse.json({
            hasDuplicates: duplicateCount > 0,
            duplicateCount: duplicateCount
        });

    } catch (error) {
        console.error('Error checking duplicate list:', error);
        return NextResponse.json({
            error: 'Failed to check duplicates',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
