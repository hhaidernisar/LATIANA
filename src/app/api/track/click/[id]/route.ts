import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { EmailStatsService } from '@/lib/services/analytics/EmailStatsService';

/**
 * GET: Track link click
 * Called when user clicks a tracked link, then redirects to destination
 */
export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: trackingIdEncoded } = await params;
    const url = new URL(request.url);
    const destinationUrl = url.searchParams.get('url');

    // Default fallback URL if something goes wrong
    const fallbackUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';

    try {
        // Decode tracking ID (Handle URL-safe base64)
        let base64 = trackingIdEncoded
            .replace(/-/g, '+')
            .replace(/_/g, '/');

        // Pad with =
        while (base64.length % 4) {
            base64 += '=';
        }

        const trackingId = Buffer.from(base64, 'base64').toString();

        // Find sent email by tracking ID
        const sentEmail = await prisma.sentEmail.findFirst({
            where: { trackingId: trackingId },
            include: {
                emailAccount: true,
                campaign: { include: { settings: true } } // Fetch settings
            }
        });

        if (sentEmail && sentEmail.campaignId && sentEmail.contactId) {
            // Get user agent and IP for analytics
            const userAgent = request.headers.get('user-agent') || 'Unknown';
            const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'Unknown';
            const decodedUrl = destinationUrl ? decodeURIComponent(destinationUrl) : fallbackUrl;

            // ALWAYS create a new event (tracks multiple clicks and different URLs)
            await prisma.campaignEvent.create({
                data: {
                    campaignId: sentEmail.campaignId,
                    contactId: sentEmail.contactId,
                    sentEmailId: sentEmail.id,
                    eventType: 'click',
                    metadata: {
                        url: decodedUrl,
                        userAgent,
                        ip: ip.split(',')[0].trim(),
                        timestamp: new Date().toISOString()
                    },
                    timestamp: new Date()
                }
            });

            // Update clickedAt ONLY on first click (backward compatibility)
            if (!sentEmail.clickedAt) {
                await prisma.sentEmail.update({
                    where: { id: sentEmail.id },
                    data: { clickedAt: new Date() }
                });

                // [NEW] Stop on Click Logic
                if (sentEmail.campaign?.settings?.stopOnClick) {
                    await prisma.campaignContact.updateMany({
                        where: {
                            campaignId: sentEmail.campaignId,
                            contactId: sentEmail.contactId
                        },
                        data: {
                            status: 'clicked', // Special status that processor checks to stop
                            // We don't remove nextScheduledAt, just status change will block next send
                        }
                    });
                    console.log(`[Track] Stopped campaign for contact ${sentEmail.contactId} (stopOnClick)`);
                }

                // Update campaign analytics (use upsert to handle missing record)
                await prisma.campaignAnalytics.upsert({
                    where: { campaignId: sentEmail.campaignId },
                    create: {
                        campaignId: sentEmail.campaignId,
                        clickCount: 1,
                        sentCount: 0,
                        openCount: 0,
                        replyCount: 0,
                        bounceCount: 0
                    },
                    update: { clickCount: { increment: 1 } }
                });

                // Update A/B Testing Stats
                if (sentEmail.sequenceId) {
                    await prisma.campaignSequence.update({
                        where: { id: sentEmail.sequenceId },
                        data: { clickCount: { increment: 1 } }
                    });
                }

                console.log(`[Track] Link click tracked for campaign ${sentEmail.campaignId}, contact ${sentEmail.contactId}`);

                // Track Daily Stats (Click)
                const statsService = new EmailStatsService();
                await statsService.trackClick(sentEmail.emailAccountId);

                // REAL-TIME UPDATE
                try {
                    const { getSocket } = require('@/lib/socket');
                    const io = getSocket();
                    if (io) {
                        io.to(`workspace:${sentEmail.emailAccount.workspaceId}`).emit('campaign:clicked', {
                            campaignId: sentEmail.campaignId,
                            contactId: sentEmail.contactId,
                            sentEmailId: sentEmail.id,
                            timestamp: new Date().toISOString(),
                            url: decodedUrl
                        });
                    }
                } catch (e) {
                    console.error('[Track] Socket emit failed', e);
                }
            }
        }

        // Redirect to destination URL
        const decodedUrl = destinationUrl ? decodeURIComponent(destinationUrl) : fallbackUrl;

        return NextResponse.redirect(decodedUrl, { status: 302 });

    } catch (error) {
        console.error('Error tracking click:', error);
        // Still redirect even on error
        const decodedUrl = destinationUrl ? decodeURIComponent(destinationUrl) : fallbackUrl;
        return NextResponse.redirect(decodedUrl, { status: 302 });
    }
}
