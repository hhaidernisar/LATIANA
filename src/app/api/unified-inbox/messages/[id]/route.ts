import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { requireAuth } from '@/lib/api-security';
import { GmailFetchService } from '@/lib/services/email/GmailFetchService';

const prisma = new PrismaClient();

/**
 * GET /api/unified-inbox/messages/[id]
 * Fetch a single message by ID
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        // Authenticate user
        const { error, user, workspaceId } = await requireAuth();
        if (error) return error;

        const { id: messageId } = await params;
        const searchParams = request.nextUrl.searchParams;
        const accountId = searchParams.get('accountId');

        if (!accountId) {
            return NextResponse.json({ error: 'accountId is required' }, { status: 400 });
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
        const message = await fetchService.fetchMessageById(messageId);

        await fetchService.cleanup();

        if (!message) {
            return NextResponse.json({ error: 'Message not found' }, { status: 404 });
        }

        return NextResponse.json({
            ...message,
            accountId: account.id,
            accountEmail: account.email
        });
    } catch (error: any) {
        console.error('Error fetching message:', error);
        return NextResponse.json(
            { error: error.message || 'Failed to fetch message' },
            { status: 500 }
        );
    }
}
