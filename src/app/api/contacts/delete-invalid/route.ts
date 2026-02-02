import { NextRequest, NextResponse } from 'next/server';

import prisma from '@/lib/db';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function POST(request: NextRequest) {
    const session = await getServerSession(authOptions);

    if (!session || !session.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const workspaceId = session.user.id;

    try {
        const body = await request.json();
        const { listId } = body;

        if (!listId) {
            return NextResponse.json({ error: 'List ID required' }, { status: 400 });
        }

        // Logic to find invalid contacts in this list.
        // Since customFields is a Json, we can query it using Prisma raw or pathing if supported.
        // Or we find contacts in list, then filter.

        // Prisma Json filter support depends on DB. Assuming Postgres/MySQL with Json support.
        // Prisma Client syntax:

        // Fetch all contacts in the list first to filter manually (safer for JSON JSON fields)
        console.log(`[DELETE_INVALID] Processing list: ${listId} for workspace: ${workspaceId}`);

        const contactsInList = await prisma.contact.findMany({
            where: {
                workspaceId,
                lists: {
                    some: { listId }
                }
            },
            select: { id: true, customFields: true, email: true }
        });

        console.log(`[DELETE_INVALID] Found ${contactsInList.length} total contacts in list.`);

        // Filter valid contacts in memory and count stats
        const stats: Record<string, number> = {};
        const invalidContactIds = contactsInList.filter(c => {
            const cf = c.customFields as Record<string, any>;
            const status = cf?.validation || 'undefined';
            stats[status] = (stats[status] || 0) + 1;

            return status === 'invalid';
        }).map(c => c.id);

        console.log('[DELETE_INVALID] Status Distribution:', stats);
        console.log(`[DELETE_INVALID] Found ${invalidContactIds.length} invalid contacts to delete.`);

        if (invalidContactIds.length > 0) {
            const deleteResult = await prisma.contact.deleteMany({
                where: {
                    id: { in: invalidContactIds },
                    workspaceId // Security check
                }
            });
            console.log(`[DELETE_INVALID] Actually deleted: ${deleteResult.count}`);

            // Update list count
            const memberCount = await prisma.contactListMember.count({
                where: { listId },
            });
            await prisma.contactList.update({
                where: { id: listId },
                data: { contactCount: memberCount },
            });

            return NextResponse.json({ success: true, deletedCount: deleteResult.count });
        } else {
            return NextResponse.json({ success: true, deletedCount: 0 });
        }



    } catch (error) {
        console.error('Error deleting invalid contacts:', error);
        return NextResponse.json({ error: 'Failed to delete invalid contacts' }, { status: 500 });
    }
}
