import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

// Vercel Cron Secret verification (optional but recommended)
function verifyCronSecret(request: Request): boolean {
    const authHeader = request.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;

    // If no secret configured, allow (for development)
    if (!cronSecret) return true;

    return authHeader === `Bearer ${cronSecret}`;
}

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // Allow up to 60 seconds for processing

// GET: Process all active campaigns (called by Vercel Cron)
export async function GET(request: Request) {
    // Verify cron secret in production
    if (!verifyCronSecret(request)) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.log('[CRON] Starting campaign processing...');

    try {
        // Get all active campaigns
        const activeCampaigns = await prisma.campaign.findMany({
            where: { status: 'active' },
            select: { id: true, name: true }
        });

        console.log(`[CRON] Found ${activeCampaigns.length} active campaigns`);

        const results = [];

        for (const campaign of activeCampaigns) {
            try {
                // Call the existing process endpoint for each campaign
                const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';
                const response = await fetch(`${baseUrl}/api/campaigns/${campaign.id}/process`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-cron-secret': process.env.CRON_SECRET || 'dev-secret'
                    },
                    body: JSON.stringify({ maxEmailsToSend: 5 }) // Process up to 5 emails per campaign per run
                });

                const data = await response.json();
                results.push({
                    campaignId: campaign.id,
                    campaignName: campaign.name,
                    success: data.success,
                    sent: data.sent || 0,
                    error: data.error
                });

                console.log(`[CRON] Campaign "${campaign.name}": sent ${data.sent || 0} emails`);

            } catch (error) {
                console.error(`[CRON] Error processing campaign ${campaign.id}:`, error);
                results.push({
                    campaignId: campaign.id,
                    campaignName: campaign.name,
                    success: false,
                    error: error instanceof Error ? error.message : 'Unknown error'
                });
            }
        }

        const totalSent = results.reduce((sum, r) => sum + (r.sent || 0), 0);
        console.log(`[CRON] Completed. Total emails sent: ${totalSent}`);

        return NextResponse.json({
            success: true,
            campaignsProcessed: activeCampaigns.length,
            totalEmailsSent: totalSent,
            results
        });

    } catch (error) {
        console.error('[CRON] Fatal error:', error);
        return NextResponse.json({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
