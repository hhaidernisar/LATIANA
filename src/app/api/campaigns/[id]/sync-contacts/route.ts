import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

/**
 * POST: Sync contacts from linked lists to campaign
 */
export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        // 1. Get all linked list IDs
        const linkedLists = await prisma.campaignContactList.findMany({
            where: { campaignId },
            select: { listId: true }
        });

        const listIds = linkedLists.map(l => l.listId);

        if (listIds.length === 0) {
            return NextResponse.json({
                success: true,
                addedCount: 0,
                message: 'No linked lists found'
            });
        }

        // 2. Get all contacts in these lists
        const contactsInLists = await prisma.contactListMember.findMany({
            where: {
                listId: { in: listIds }
            },
            select: { contactId: true }
        });

        // Get unique contact IDs
        const contactIdSet = new Set(contactsInLists.map((c) => c.contactId));
        const uniqueContactIds = Array.from(contactIdSet);

        // 3. Insert into CampaignContact (skipping duplicates)
        // Note: createMany with skipDuplicates is efficient
        let addedCount = 0;

        if (uniqueContactIds.length > 0) {
            const result = await prisma.campaignContact.createMany({
                data: uniqueContactIds.map((contactId) => ({
                    campaignId,
                    contactId,
                    status: 'pending',
                    currentStep: 1
                })),
                skipDuplicates: true
            });
            addedCount = result.count;
        }

        // 4. Update total contacts count in CampaignAnalytics
        // Count actual contacts now
        const totalContacts = await prisma.campaignContact.count({
            where: { campaignId }
        });

        await prisma.campaignAnalytics.upsert({
            where: { campaignId },
            create: {
                campaignId,
                totalContacts,
                sentCount: 0,
            },
            update: {
                totalContacts
            }
        });

        return NextResponse.json({
            success: true,
            addedCount,
            totalContacts
        });

    } catch (error) {
        console.error('Error syncing contacts:', error);
        return NextResponse.json({
            error: 'Failed to sync contacts',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
