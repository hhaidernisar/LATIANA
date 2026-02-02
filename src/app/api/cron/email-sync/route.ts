import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

/**
 * GET /api/cron/email-sync
 * 
 * Periodic job to sync email accounts (Gmail OAuth, Outlook, IMAP).
 * Detects the correct sync method based on available credentials.
 */
export async function GET(request: Request) {
    try {
        console.log('[Cron] Starting email sync job...');

        // Get all active email accounts
        const accounts = await prisma.emailAccount.findMany({
            where: { isActive: true }
        });

        console.log(`[Cron] Found ${accounts.length} active accounts to sync`);

        const results = [];

        for (const account of accounts) {
            try {
                let service;

                // Detect sync method based on available credentials
                const hasOAuth = !!(account.oauthAccessToken || account.oauthRefreshToken);
                const hasImap = !!(account.imapHost && account.imapPassword);

                console.log(`[Cron] Account ${account.email}:`);
                console.log(`       Provider: ${account.provider}`);
                console.log(`       Has OAuth: ${hasOAuth}`);
                console.log(`       Has IMAP: ${hasImap}`);

                if (hasOAuth && (account.provider === 'gmail' || account.provider === 'google')) {
                    // Use Gmail API sync (requires OAuth)
                    const { GmailSyncService } = await import('@/lib/services/unibox/sync/GmailSyncService');
                    service = new GmailSyncService(prisma, account.id, account.workspaceId);
                    console.log(`[Cron] → Using GmailSyncService (OAuth)`);

                } else if (hasOAuth && (account.provider === 'outlook' || account.provider === 'microsoft')) {
                    // Use Outlook API sync (requires OAuth)
                    const { OutlookSyncService } = await import('@/lib/services/unibox/sync/OutlookSyncService');
                    service = new OutlookSyncService(prisma, account.id, account.workspaceId);
                    console.log(`[Cron] → Using OutlookSyncService (OAuth)`);

                } else if (hasImap) {
                    // Use IMAP sync (works for Gmail, Outlook, any IMAP server)
                    const { ImapSyncService } = await import('@/lib/services/unibox/sync/ImapSyncService');
                    service = new ImapSyncService(prisma, account.id, account.workspaceId);
                    console.log(`[Cron] → Using ImapSyncService (IMAP credentials)`);

                } else {
                    console.log(`[Cron] → SKIPPED: No valid credentials (no OAuth tokens & no IMAP config)`);
                    results.push({
                        id: account.id,
                        email: account.email,
                        provider: account.provider,
                        success: false,
                        error: 'No OAuth tokens or IMAP config found'
                    });
                    continue;
                }

                // Perform sync
                const syncResult = await service.sync({ fullSync: false, daysToSync: 90 });

                results.push({
                    id: account.id,
                    email: account.email,
                    provider: account.provider,
                    syncMethod: hasOAuth ? 'oauth' : 'imap',
                    success: syncResult.success,
                    messagesProcessed: syncResult.messagesProcessed,
                    newMessages: syncResult.newMessages,
                    error: syncResult.error?.message
                });

                console.log(`[Cron] ✓ ${account.email}: ${syncResult.newMessages} new messages`);

            } catch (error: any) {
                console.error(`[Cron] ✗ Failed to sync ${account.email}:`, error.message);
                results.push({
                    id: account.id,
                    email: account.email,
                    success: false,
                    error: error.message
                });
            }
        }

        // Summary
        const successful = results.filter(r => r.success).length;
        const failed = results.filter(r => !r.success).length;
        const totalNew = results.reduce((sum, r) => sum + (r.newMessages || 0), 0);

        console.log(`\n[Cron] === SYNC COMPLETE ===`);
        console.log(`[Cron] Successful: ${successful}`);
        console.log(`[Cron] Failed: ${failed}`);
        console.log(`[Cron] Total new messages: ${totalNew}`);

        return NextResponse.json({
            success: true,
            summary: {
                successful,
                failed,
                totalNewMessages: totalNew
            },
            details: results
        });

    } catch (error: any) {
        console.error('[Cron] Critical error:', error);
        return NextResponse.json({
            success: false,
            error: error.message
        }, { status: 500 });
    }
}
