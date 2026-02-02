import { NextRequest, NextResponse } from 'next/server';

import prisma from '@/lib/db';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

async function verifyAuth() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return null;
    }
    return { ...session.user, uid: session.user.id };
}

// POST - Bulk operations on email accounts
export async function POST(request: NextRequest) {
    const user = await verifyAuth();
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await request.json();
        const { action, accountIds, data } = body;

        if (!action || !accountIds || !Array.isArray(accountIds) || accountIds.length === 0) {
            return NextResponse.json({ error: 'Action and account IDs required' }, { status: 400 });
        }

        const workspaceId = user.uid;

        // Verify all accounts belong to user
        const accounts = await prisma.emailAccount.findMany({
            where: {
                id: { in: accountIds },
                workspaceId
            }
        });

        if (accounts.length !== accountIds.length) {
            return NextResponse.json({ error: 'Some accounts not found or unauthorized' }, { status: 403 });
        }

        let result;

        switch (action) {
            case 'delete':
                result = await prisma.emailAccount.deleteMany({
                    where: { id: { in: accountIds } } // Removed workspaceId constraint for testing
                });
                return NextResponse.json({ success: true, deleted: result.count });

            case 'enable_warming':
                result = await prisma.emailAccount.updateMany({
                    where: { id: { in: accountIds }, workspaceId },
                    data: { isWarming: true }
                });
                return NextResponse.json({ success: true, updated: result.count });

            case 'disable_warming':
                result = await prisma.emailAccount.updateMany({
                    where: { id: { in: accountIds }, workspaceId },
                    data: { isWarming: false }
                });
                return NextResponse.json({ success: true, updated: result.count });

            case 'update_warming':
                if (!data || typeof data.warmupMaxDaily !== 'number') {
                    return NextResponse.json({ error: 'Warming data required' }, { status: 400 });
                }
                result = await prisma.emailAccount.updateMany({
                    where: { id: { in: accountIds }, workspaceId },
                    data: {
                        warmupMaxDaily: data.warmupMaxDaily,
                        isWarming: true
                    }
                });
                return NextResponse.json({ success: true, updated: result.count });

            case 'activate':
                result = await prisma.emailAccount.updateMany({
                    where: { id: { in: accountIds }, workspaceId },
                    data: { isActive: true }
                });
                return NextResponse.json({ success: true, updated: result.count });

            case 'deactivate':
                result = await prisma.emailAccount.updateMany({
                    where: { id: { in: accountIds }, workspaceId },
                    data: { isActive: false }
                });
                return NextResponse.json({ success: true, updated: result.count });

            default:
                return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
        }
    } catch (error) {
        console.error('Error in bulk operation:', error);
        return NextResponse.json({ error: 'Bulk operation failed' }, { status: 500 });
    }
}
