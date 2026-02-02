import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { requireAuth } from '@/lib/api-security';
import { GmailFetchService } from '@/lib/services/email/GmailFetchService';

const prisma = new PrismaClient();

/**
 * POST /api/unified-inbox/mark-read
 * Mark a message as read or unread
 */
export async function POST(request: NextRequest) {
    try {
        // Authenticate user
        const { error, user, workspaceId } = await requireAuth();
        if (error) return error;

        const body = await request.json();
        const { messageId, accountId, isRead } = body;

        if (!messageId || !accountId) {
            return NextResponse.json(
                { error: 'messageId and accountId are required' },
                { status: 400 }
            );
        }

        // Verify account belongs to user
        const account = await prisma.emailAccount.findFirst({
            where: {
                id: accountId,
                workspaceId: workspaceId!,
                provider: 'gmail',
                isActive: true
            }
        });

        if (!account) {
            return NextResponse.json({ error: 'Account not found' }, { status: 404 });
        }

        const fetchService = new GmailFetchService(accountId);

        if (isRead) {
            await fetchService.markAsRead(messageId);
        } else {
            await fetchService.markAsUnread(messageId);
        }

        await fetchService.cleanup();

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('Error marking message:', error);
        return NextResponse.json(
            { error: error.message || 'Failed to mark message' },
            { status: 500 }
        );
    }
}
