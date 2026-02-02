import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { EmailStatsService } from '@/lib/services/analytics/EmailStatsService';

/**
 * GET: Track email open
 * Called when tracking pixel loads
 */
export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: trackingIdEncoded } = await params;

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
        // console.log(`[Open Track] Decoded: ${trackingIdEncoded} -> ${trackingId}`);

        // Find sent email by tracking ID
        const sentEmail = await prisma.sentEmail.findFirst({
            where: { trackingId: trackingId },
            include: { emailAccount: true }
        });

        if (sentEmail && sentEmail.campaignId && sentEmail.contactId) {
            // 3. User Agent & Fake Open Detection
            const userAgent = request.headers.get('user-agent') || 'Unknown';
            const ip = request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip') || 'Unknown';
            const ua = userAgent.toLowerCase();

            // Detect Bots / Mac MPP / Proxies
            let isMachineOpen = false;

            // A. Known Bots & Proxies
            if (ua.includes('bot') || ua.includes('crawl') || ua.includes('spider') || ua.includes('preview') ||
                ua.includes('googleimageproxy') || ua.includes('facebookexternalhit')) {
                isMachineOpen = true;
            }

            // B. Apple Mail Privacy Protection (MPP) / "Fake" Mac Opens
            // Signal: "Mozilla/5.0 ... (like Mac OS X) ... AppleMail" (or variations used by Apple Image Proxy)
            // While real Mac users have similar UAs, MPP pre-fetches images via proxy.
            // User request: Flag if contains "Mozilla/5.0 ... (like Mac OS X) ... AppleMail"
            if (ua.includes('moz') && ua.includes('mac os x') && ua.includes('applemail')) {
                isMachineOpen = true; // Flag as machine open per user request
            }
            // More strict MPP check (optional): often lacks specific version numbers or comes from specific IPs (104.28.*)
            // For now, adhering to user's explicit heuristic for AppleMail.

            // ALWAYS create a new event (tracks all activity)
            await prisma.campaignEvent.create({
                data: {
                    campaignId: sentEmail.campaignId,
                    contactId: sentEmail.contactId,
                    sentEmailId: sentEmail.id,
                    eventType: isMachineOpen ? 'machine_open' : 'open',
                    userAgent: userAgent,
                    isMachineOpen: isMachineOpen,
                    metadata: {
                        userAgent,
                        ip: ip.split(',')[0].trim(),
                        timestamp: new Date().toISOString()
                    },
                    timestamp: new Date()
                }
            });

            // Update openedAt ONLY on "REAL" open
            // If it's a machine open, we do NOT count it as the "first open" for analytics/triggers.
            if (!isMachineOpen && !sentEmail.openedAt) {
                // Update specific email status
                await prisma.sentEmail.update({
                    where: { id: sentEmail.id },
                    data: {
                        openedAt: new Date(),
                        isMachineOpen: false, // Confirmed real
                        userAgent: userAgent
                    }
                });

                // Update campaign analytics (use upsert to handle missing record)
                await prisma.campaignAnalytics.upsert({
                    where: { campaignId: sentEmail.campaignId },
                    create: {
                        campaignId: sentEmail.campaignId,
                        openCount: 1,
                        sentCount: 0,
                        clickCount: 0,
                        replyCount: 0,
                        bounceCount: 0
                    },
                    update: { openCount: { increment: 1 } }
                });

                // Update A/B Testing Stats
                if (sentEmail.sequenceId) {
                    await prisma.campaignSequence.update({
                        where: { id: sentEmail.sequenceId },
                        data: { openCount: { increment: 1 } }
                    });
                }

                // Track Daily Stats (Human Opens Only)
                const statsService = new EmailStatsService();
                await statsService.trackOpen(sentEmail.emailAccountId);

                // REAL-TIME UPDATE
                try {
                    const { getSocket } = require('@/lib/socket');
                    const io = getSocket();
                    if (io) {
                        io.to(`workspace:${sentEmail.emailAccount.workspaceId}`).emit('campaign:opened', {
                            campaignId: sentEmail.campaignId,
                            contactId: sentEmail.contactId,
                            sentEmailId: sentEmail.id,
                            timestamp: new Date().toISOString()
                        });
                    }
                } catch (e) {
                    console.error('[Track] Socket emit failed', e);
                }
            } else if (isMachineOpen && !sentEmail.openedAt) {
                // First match was machine. We can choose to flag the row but leave openedAt null.
                await prisma.sentEmail.update({
                    where: { id: sentEmail.id },
                    data: {
                        isMachineOpen: true,
                        userAgent: userAgent
                        // Do NOT set openedAt logic
                    }
                });
            }
        }

        // Return 1x1 transparent pixel
        const pixel = Buffer.from(
            'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
            'base64'
        );

        return new NextResponse(pixel, {
            status: 200,
            headers: {
                'Content-Type': 'image/gif',
                'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
                'Pragma': 'no-cache',
                'Expires': '0'
            }
        });
    } catch (error) {
        console.error('Error tracking open:', error);
        // Still return pixel even on error
        const pixel = Buffer.from(
            'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
            'base64'
        );
        return new NextResponse(pixel, {
            status: 200,
            headers: { 'Content-Type': 'image/gif' }
        });
    }
}
