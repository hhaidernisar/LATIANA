import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

/**
 * Cron endpoint - triggers email sending for all active campaigns
 * Call this endpoint every minute to process campaigns
 */
export async function GET(request: Request) {
    try {
        // Get all active campaigns
        const activeCampaigns = await prisma.campaign.findMany({
            where: { status: 'active' }
        });

        if (activeCampaigns.length === 0) {
            return NextResponse.json({
                success: true,
                message: 'No active campaigns',
                processed: 0
            });
        }

        const results = [];

        // Process each campaign (send 1 email per campaign)
        for (const campaign of activeCampaigns) {
            try {
                const response = await fetch(`${process.env.NEXT_PUBLIC_APP_URL}/api/campaigns/${campaign.id}/process`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        // Add internal API key for cron authentication
                        'X-Cron-Secret': process.env.CRON_SECRET || 'your-secret-key'
                    },
                    body: JSON.stringify({ maxEmailsToSend: 1 })
                });

                const data = await response.json();
                results.push({
                    campaignId: campaign.id,
                    campaignName: campaign.name,
                    ...data
                });
            } catch (error) {
                console.error(`Error processing campaign ${campaign.id}:`, error);
                results.push({
                    campaignId: campaign.id,
                    error: error instanceof Error ? error.message : 'Unknown error'
                });
            }
        }

        return NextResponse.json({
            success: true,
            processed: activeCampaigns.length,
            results
        });

    } catch (error) {
        console.error('Error in cron job:', error);
        return NextResponse.json({
            error: 'Cron job failed',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
