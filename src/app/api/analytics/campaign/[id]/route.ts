import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAuth, verifyResourceAccess } from '@/lib/api-security';

function calculateZScore(p1: number, n1: number, p2: number, n2: number) {
    if (n1 === 0 || n2 === 0) return 0;
    const p = (p1 * n1 + p2 * n2) / (n1 + n2);
    const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
    if (se === 0) return 0;
    return (p1 - p2) / se;
}

export async function GET(
    request: NextRequest,
    context: { params: Promise<{ id: string }> }
) {
    const { id } = await context.params;
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const campaign = await prisma.campaign.findUnique({
            where: { id },
            include: {
                analytics: true,
                sequences: true,
                _count: {
                    select: { contacts: true }
                }
            }
        });

        if (!campaign) {
            return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
        }

        const accessError = verifyResourceAccess(campaign.workspaceId, workspaceId);
        if (accessError) return accessError;

        // Parallel Data Fetching
        const [conversions, sentEmailsStats, bounces, openEvents, linkClicks, sentEmailsTrend, recentActivity] = await Promise.all([
            // 1. Revenue
            prisma.conversion.aggregate({
                where: { campaignId: id },
                _sum: { amount: true },
                _count: true
            }),
            // 2. A/B Stats (Group by variant)
            // Also used for Aggregated Overview counts
            prisma.sentEmail.groupBy({
                by: ['variant'],
                where: { campaignId: id },
                _count: { _all: true, openedAt: true, clickedAt: true, repliedAt: true }
            }),
            // 3. Deliverability (Bounces)
            prisma.sentEmail.groupBy({
                by: ['bounceReason'],
                where: { campaignId: id, bouncedAt: { not: null } },
                _count: true
            }),
            // 4. Time Analysis (Opens)
            prisma.campaignEvent.findMany({
                where: { campaignId: id, eventType: 'open' },
                select: { timestamp: true }
            }),
            // 5. Link Heatmaps (Clicks)
            prisma.campaignEvent.groupBy({
                by: ['metadata'],
                where: { campaignId: id, eventType: 'click' },
                _count: true
            }),
            // 6. Trend Data (Last 30 days) - Optimised: Fetch daily counts
            prisma.sentEmail.findMany({
                where: { campaignId: id }, // Optional: constrain date sentAt: { gte: subDays(new Date(), 30) }
                select: { sentAt: true, openedAt: true, repliedAt: true, clickedAt: true }
            }),
            // 7. Recent Activity (Top 10)
            prisma.campaignEvent.findMany({
                where: { campaignId: id },
                take: 10,
                orderBy: { timestamp: 'desc' },
                include: { contact: { select: { email: true, firstName: true, lastName: true } } }
            })
        ]);

        // --- PROCESSING ---

        // Overview Calculation (Aggregate from A/B variants groups)
        let totalSent = 0, totalOpened = 0, totalClicked = 0, totalReplied = 0;
        sentEmailsStats.forEach(stat => {
            totalSent += stat._count._all;
            totalOpened += stat._count.openedAt;
            totalClicked += stat._count.clickedAt;
            totalReplied += stat._count.repliedAt;
        });

        const totalBounced = bounces.reduce((sum, b) => sum + b._count, 0);

        const overview = {
            totalContacts: campaign._count.contacts,
            totalSent,
            totalOpened,
            totalClicked,
            totalReplied,
            totalBounced,
            openRate: totalSent > 0 ? Number(((totalOpened / totalSent) * 100).toFixed(1)) : 0,
            clickRate: totalSent > 0 ? Number(((totalClicked / totalSent) * 100).toFixed(1)) : 0,
            replyRate: totalSent > 0 ? Number(((totalReplied / totalSent) * 100).toFixed(1)) : 0,
            bounceRate: totalSent > 0 ? Number(((totalBounced / totalSent) * 100).toFixed(1)) : 0
        };

        // A/B Test Processing
        let abTestStats = sentEmailsStats.map(v => ({
            variant: v.variant,
            sent: v._count._all,
            opens: v._count.openedAt,
            clicks: v._count.clickedAt,
            replies: v._count.repliedAt,
            openRate: v._count._all > 0 ? v._count.openedAt / v._count._all : 0,
            clickRate: v._count._all > 0 ? v._count.clickedAt / v._count._all : 0,
            replyRate: v._count._all > 0 ? v._count.repliedAt / v._count._all : 0,
            significance: 'neutral' as 'better' | 'worse' | 'neutral' | null
        }));

        if (abTestStats.length > 1) {
            const baseline = abTestStats.find(s => s.variant === 'A') || abTestStats[0];
            abTestStats = abTestStats.map(stat => {
                if (stat.variant === baseline.variant) return { ...stat, significance: null };
                const zScore = calculateZScore(stat.openRate, stat.sent, baseline.openRate, baseline.sent);
                const isSignificant = Math.abs(zScore) > 1.96;
                return { ...stat, significance: isSignificant ? (zScore > 0 ? 'better' : 'worse') : 'neutral' };
            });
        }

        // Time Heatmap Processing
        const timeHeatmap: Record<string, number> = {};
        openEvents.forEach(e => {
            const date = new Date(e.timestamp);
            const key = `${date.getDay()}-${date.getHours()}`;
            timeHeatmap[key] = (timeHeatmap[key] || 0) + 1;
        });

        // Link Heatmap Processing
        const topLinks = linkClicks.map(c => {
            const meta = c.metadata as { url?: string } | null;
            return {
                url: meta?.url || 'Unknown',
                count: c._count
            };
        }).sort((a, b) => b.count - a.count).slice(0, 10);

        // Trend Processing (Group by Date)
        const trendMap = new Map<string, { sent: number, opened: number, clicked: number, replied: number }>();
        const now = new Date();
        const thirtyDaysAgo = new Date(now.setDate(now.getDate() - 30));

        sentEmailsTrend.forEach(email => {
            if (new Date(email.sentAt) < thirtyDaysAgo) return;
            const dateKey = email.sentAt.toISOString().split('T')[0]; // YYYY-MM-DD
            const entry = trendMap.get(dateKey) || { sent: 0, opened: 0, clicked: 0, replied: 0 };
            entry.sent++;
            if (email.openedAt) entry.opened++;
            if (email.clickedAt) entry.clicked++;
            if (email.repliedAt) entry.replied++;
            trendMap.set(dateKey, entry);
        });

        const emailTrend = Array.from(trendMap.entries())
            .map(([date, counts]) => ({ date, ...counts }))
            .sort((a, b) => a.date.localeCompare(b.date));

        // Recent Activity Format
        const formattedActivity = recentActivity.map(a => ({
            type: a.eventType,
            contactEmail: a.contact.email,
            contactName: a.contact.firstName ? `${a.contact.firstName} ${a.contact.lastName || ''}`.trim() : a.contact.email,
            timestamp: a.timestamp.toISOString()
        }));

        return NextResponse.json({
            success: true,
            data: {
                overview,
                emailTrend,
                recentActivity: formattedActivity,
                revenue: {
                    total: conversions._sum.amount || 0,
                    count: conversions._count,
                    currency: 'USD'
                },
                abTests: abTestStats,
                deliverability: {
                    totalBounces: totalBounced,
                    breakdown: bounces.map(b => ({ reason: b.bounceReason || 'Unknown', count: b._count }))
                },
                timeAnalysis: timeHeatmap,
                linkHeatmap: topLinks
            }
        });

    } catch (error) {
        console.error('Error fetching analytics:', error);
        return NextResponse.json({ error: 'Failed to fetch analytics' }, { status: 500 });
    }
}
