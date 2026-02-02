import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { requireAuth } from '@/lib/api-security';
import { GmailFetchService } from '@/lib/services/email/GmailFetchService';

export const dynamic = 'force-dynamic';

const prisma = new PrismaClient();

/**
 * GET /api/unified-inbox/messages
 * Fetch messages from all connected Gmail accounts
 */
export async function GET(request: NextRequest) {
    try {
        // Authenticate user
        const { error, user, workspaceId } = await requireAuth();
        if (error) return error;

        const searchParams = request.nextUrl.searchParams;
        const maxResults = parseInt(searchParams.get('maxResults') || '50');
        const pageToken = searchParams.get('pageToken') || undefined;
        const query = searchParams.get('query') || undefined;
        const accountId = searchParams.get('accountId') || undefined;
        const labelIds = (searchParams.get('labelIds') || 'INBOX').split(',').filter(Boolean);

        // Get all connected Gmail accounts for this user
        const accounts = await prisma.emailAccount.findMany({
            where: {
                workspaceId: workspaceId!,
                provider: 'gmail',
                isActive: true,
                ...(accountId ? { id: accountId } : {})
            },
            select: {
                id: true,
                email: true
            }
        });

        if (accounts.length === 0) {
            return NextResponse.json({
                messages: [],
                nextPageToken: undefined,
                resultSizeEstimate: 0
            });
        }

        // Fetch messages from all accounts
        const allMessages: any[] = [];
        let combinedNextPageToken: string | undefined = undefined;
        let totalEstimate = 0;

        for (const account of accounts) {
            try {
                const fetchService = new GmailFetchService(account.id);
                const result = await fetchService.fetchMessages({
                    maxResults: Math.ceil(maxResults / accounts.length),
                    pageToken,
                    labelIds,
                    query
                });

                // Add account info to each message
                const messagesWithAccount = result.messages.map(msg => ({
                    ...msg,
                    accountId: account.id,
                    accountEmail: account.email
                }));

                allMessages.push(...messagesWithAccount);
                totalEstimate += result.resultSizeEstimate;

                // Store next page token (using the last account's token for simplicity)
                if (result.nextPageToken) {
                    combinedNextPageToken = result.nextPageToken;
                }

                await fetchService.cleanup();
            } catch (error: any) {
                console.error(`Error fetching from account ${account.email}:`, error);
                // Continue with other accounts even if one fails
            }
        }

        // Sort all messages by date (newest first)
        allMessages.sort((a, b) => b.date.getTime() - a.date.getTime());

        // Limit to maxResults
        const limitedMessages = allMessages.slice(0, maxResults);

        return NextResponse.json({
            messages: limitedMessages,
            nextPageToken: combinedNextPageToken,
            resultSizeEstimate: totalEstimate
        });
    } catch (error: any) {
        console.error('Error in unified inbox API:', error);
        return NextResponse.json(
            { error: error.message || 'Failed to fetch messages' },
            { status: 500 }
        );
    }
}
