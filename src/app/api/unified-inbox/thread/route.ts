
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api-security';
import { GmailFetchService } from '@/lib/services/email/GmailFetchService';

export const dynamic = 'force-dynamic';

/**
 * GET /api/unified-inbox/thread
 * Fetch all messages in a thread
 */
export async function GET(request: NextRequest) {
    try {
        // Authenticate user
        const { error, user } = await requireAuth();
        if (error) return error;

        const searchParams = request.nextUrl.searchParams;
        const threadId = searchParams.get('threadId');
        const accountId = searchParams.get('accountId');

        if (!threadId || !accountId) {
            return NextResponse.json(
                { error: 'Thread ID and Account ID are required' },
                { status: 400 }
            );
        }

        const fetchService = new GmailFetchService(accountId);
        const messages = await fetchService.fetchThread(threadId);
        await fetchService.cleanup();

        // Add account info to each message
        const messagesWithAccount = messages.map(msg => ({
            ...msg,
            accountId
        }));

        return NextResponse.json({ messages: messagesWithAccount });

    } catch (error: any) {
        console.error('Error in thread API:', error);
        return NextResponse.json(
            { error: error.message || 'Failed to fetch thread' },
            { status: 500 }
        );
    }
}
