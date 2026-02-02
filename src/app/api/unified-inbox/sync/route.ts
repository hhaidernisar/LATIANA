import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { requireAuth } from '@/lib/api-security';
import { GmailFetchService } from '@/lib/services/email/GmailFetchService';

const prisma = new PrismaClient();

/**
 * GET /api/unified-inbox/sync
 * Get unread counts from all connected accounts
 */
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    try {
        // Authenticate user
        const { error, user, workspaceId } = await requireAuth();
        if (error) return error;

        const searchParams = request.nextUrl.searchParams;
        const accountId = searchParams.get('accountId') || undefined;

        // Get all connected Gmail accounts for this user (or specific one)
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
                totalUnread: 0,
                accounts: []
            });
        }

        // Get unread counts from each account
        const accountsWithCounts = [];
        let totalUnread = 0;

        for (const account of accounts) {
            try {
                const fetchService = new GmailFetchService(account.id);
                const unreadCount = await fetchService.getUnreadCount();

                accountsWithCounts.push({
                    accountId: account.id,
                    accountEmail: account.email,
                    unreadCount
                });

                totalUnread += unreadCount;

                await fetchService.cleanup();
            } catch (error: any) {
                console.error(`Error syncing account ${account.email}:`, error);
                // Continue with other accounts
                accountsWithCounts.push({
                    accountId: account.id,
                    accountEmail: account.email,
                    unreadCount: 0,
                    error: error.message
                });
            }
        }

        return NextResponse.json({
            totalUnread,
            accounts: accountsWithCounts,
            syncedAt: new Date().toISOString()
        });
    } catch (error: any) {
        console.error('Error in sync API:', error);
        return NextResponse.json(
            { error: error.message || 'Failed to sync' },
            { status: 500 }
        );
    }
}
