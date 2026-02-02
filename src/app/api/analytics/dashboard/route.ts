import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAuth, verifyResourceAccess } from '@/lib/api-security';
import { startOfDay, subDays, format } from 'date-fns';

export async function GET(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const range = searchParams.get('range') || '7d';

    try {
        let dateFrom = subDays(new Date(), 7); // Default 7d
        if (range === '30d') dateFrom = subDays(new Date(), 30);
        if (range === '90d') dateFrom = subDays(new Date(), 90);
        if (range === 'all') dateFrom = new Date(0); // Epoch

        // Fetch all campaigns for workspace
        const campaigns = await prisma.campaign.findMany({
            where: { workspaceId },
            include: {
                analytics: true,
                _count: {
                    select: { sentEmails: true, conversations: { where: { status: 'reply' } } } // Approximation
                }
            }
        });

        // Overview Stats
        const overview = {
            totalSent: 0,
            openRate: 0,
            clickRate: 0,
            replyRate: 0,
            bounceRate: 0,
            totalCampaigns: campaigns.length,
            activeCampaigns: campaigns.filter(c => c.status === 'active').length,
            totalReplies: 0
        };

        // Aggregation
        let totalSent = 0;
        let totalOpens = 0;
        let totalClicks = 0;
        let totalReplies = 0;
        let totalBounces = 0;

        campaigns.forEach(c => {
            const stats = c.analytics || { sentCount: 0, openCount: 0, clickCount: 0, replyCount: 0, bounceCount: 0 };
            totalSent += stats.sentCount;
            totalOpens += stats.openCount;
            totalClicks += stats.clickCount;
            totalReplies += stats.replyCount;
            totalBounces += stats.bounceCount;
        });

        if (totalSent > 0) {
            overview.totalSent = totalSent;
            overview.openRate = Number(((totalOpens / totalSent) * 100).toFixed(1));
            overview.clickRate = Number(((totalClicks / totalSent) * 100).toFixed(1));
            overview.replyRate = Number(((totalReplies / totalSent) * 100).toFixed(1));
            overview.bounceRate = Number(((totalBounces / totalSent) * 100).toFixed(1));
        }
        overview.totalReplies = totalReplies;

        // Campaign Performance
        const campaignPerformance = campaigns.map(c => {
            const stats = c.analytics || { sentCount: 0, openCount: 0, replyCount: 0 };
            return {
                name: c.name,
                sentCount: stats.sentCount,
                openRate: stats.sentCount > 0 ? Number(((stats.openCount / stats.sentCount) * 100).toFixed(1)) : 0,
                replyRate: stats.sentCount > 0 ? Number(((stats.replyCount / stats.sentCount) * 100).toFixed(1)) : 0
            };
        }).sort((a, b) => b.sentCount - a.sentCount).slice(0, 10); // Top 10 by volume

        // Email Trend (Optimized: Single query for SentEmails in range)
        // Note: Joining with Campaign to filter by workspaceId is needed if SentEmail doesn't have workspaceId.
        // Schema: SentEmail -> Campaign -> Workspace.
        // Optimized: fetching all sentEmails for workspace campaigns in date range
        const campaignIds = campaigns.map(c => c.id);

        const trendDataRaw = await prisma.sentEmail.findMany({
            where: {
                campaignId: { in: campaignIds },
                sentAt: { gte: dateFrom }
            },
            select: {
                sentAt: true,
                openedAt: true,
                repliedAt: true
            }
        });

        // Group by Date
        const trendMap = new Map<string, { sent: number, opened: number, replied: number }>();

        trendDataRaw.forEach(email => {
            const dateKey = format(email.sentAt, 'MMM dd');
            const data = trendMap.get(dateKey) || { sent: 0, opened: 0, replied: 0 };
            data.sent++;
            if (email.openedAt) data.opened++;
            if (email.repliedAt) data.replied++;
            trendMap.set(dateKey, data);
        });

        // Fill gaps if needed, or just return existing days
        // For chart, sorting by date is good. But 'MMM dd' doesn't sort well alphabetically.
        // We'll trust the query order or re-sort if we used raw date keys.
        // Let's rely on JS sort.
        const emailTrend = Array.from(trendMap.entries()).map(([date, counts]) => ({
            date,
            ...counts
        })).sort((a, b) => {
            // Rough sort by parsing date or keeping original timestamps. 
            // Simple approach: rely on source data being roughly effectively sorted or just use simple sort.
            return new Date(a.date).getTime() - new Date(b.date).getTime();
            // 'MMM dd' is hard to parse without year. 
            // Better to keep ISO date key then format.
        });

        // Re-mapping for 'MMM dd' sort problem: 
        // Iterate days from dateFrom to now and fill.
        const filledTrend = [];
        let curr = dateFrom;
        const now = new Date();
        while (curr <= now) {
            const key = format(curr, 'MMM dd');
            const data = trendMap.get(key) || { sent: 0, opened: 0, replied: 0 };
            filledTrend.push({ date: key, ...data });
            curr = new Date(curr.setDate(curr.getDate() + 1));
        }

        return NextResponse.json({
            success: true,
            data: {
                overview,
                campaignPerformance,
                emailTrend: filledTrend
            }
        });

    } catch (error) {
        console.error('Error fetching dashboard analytics:', error);
        return NextResponse.json({ error: 'Failed to fetch analytics' }, { status: 500 });
    }
}
