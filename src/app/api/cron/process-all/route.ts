import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { processCampaign } from '@/lib/campaign-processor';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // Allow 60 seconds max

/**
 * GET /api/cron/process-all
 * Finds all active campaigns and processes them one by one.
 * This is the "Master Switch" driven by a cron job or background worker.
 */
export async function GET(request: Request) {
    try {
        console.log('[CRON] Starting global campaign processing...');

        // 1. Find all active campaigns
        const activeCampaigns = await prisma.campaign.findMany({
            where: {
                status: 'active'
            },
            select: { id: true, name: true }
        });

        if (activeCampaigns.length === 0) {
            console.log('[CRON] No active campaigns found');
            return NextResponse.json({ message: 'No active campaigns', processed: 0 });
        }

        console.log(`[CRON] Found ${activeCampaigns.length} active campaigns`);

        const results = [];

        // 2. Loop through each campaign and call the process logic
        for (const campaign of activeCampaigns) {
            try {
                console.log(`[CRON] Processing campaign: ${campaign.name} (${campaign.id})`);

                // CALL DIRECTLY - No fetch, no auth required (since we are on server)
                const result = await processCampaign(campaign.id, 2);

                results.push({
                    campaign: campaign.name,
                    success: true,
                    data: result
                });

            } catch (err) {
                console.error(`[CRON] Failed to process ${campaign.name}:`, err);
                results.push({
                    campaign: campaign.name,
                    success: false,
                    error: err instanceof Error ? err.message : 'Unknown error'
                });
            }
        }

        // 3. Trigger Reply Detection
        try {
            console.log('[CRON] Triggering reply check...');
            const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 500); // Fire and forget (500ms)

            fetch(`${baseUrl}/api/cron/check-replies`, {
                headers: { 'Authorization': `Bearer ${process.env.CRON_SECRET || ''}` },
                signal: controller.signal
            }).catch(e => {
                if (e.name === 'AbortError') {
                    // This is expected, we just wanted to trigger it
                    console.log('[CRON] Triggered reply check (background)');
                } else {
                    console.error('Failed to trigger background reply check', e);
                }
            }).finally(() => clearTimeout(timeout));
        } catch (e) {
            console.error('Error triggering reply check', e);
        }

        const totalEmailsSent = results.reduce((sum, res) => sum + (res.data?.sent || 0), 0);

        return NextResponse.json({
            success: true,
            processed: activeCampaigns.length,
            emailsSent: totalEmailsSent,
            results
        });

    } catch (error) {
        console.error('[CRON] Global processing error:', error);
        return NextResponse.json({
            error: 'Internal Server Error',
            details: error instanceof Error ? error.message : 'Unknown'
        }, { status: 500 });
    }
}
