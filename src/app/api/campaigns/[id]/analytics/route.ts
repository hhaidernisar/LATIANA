import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

/**
 * GET: Campaign-specific analytics with real data from SentEmail table
 */
export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        // Get campaign with contacts count
        const campaign = await prisma.campaign.findUnique({
            where: { id: campaignId },
            include: {
                contacts: true,
                analytics: true
            }
        });

        if (!campaign) {
            return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
        }

        // Get all sent emails for this campaign
        const sentEmails = await prisma.sentEmail.findMany({
            where: { campaignId },
            include: { sequence: true },
            orderBy: { sentAt: 'desc' }
        });

        // Calculate real metrics
        const totalContacts = campaign.contacts.length;
        const totalSent = sentEmails.length;
        const totalOpened = sentEmails.filter(e => e.openedAt !== null).length;
        const totalClicked = sentEmails.filter(e => e.clickedAt !== null).length;
        const totalReplied = sentEmails.filter(e => e.repliedAt !== null).length;
        const totalBounced = sentEmails.filter(e => e.bouncedAt !== null).length;

        // Calculate rates
        const confirmedSent = totalSent;
        const delivered = Math.max(0, confirmedSent - totalBounced);

        const openRate = delivered > 0 ? ((totalOpened / delivered) * 100) : 0;
        const clickRate = delivered > 0 ? ((totalClicked / delivered) * 100) : 0;
        const replyRate = delivered > 0 ? ((totalReplied / delivered) * 100) : 0;
        const bounceRate = confirmedSent > 0 ? ((totalBounced / confirmedSent) * 100) : 0;

        // Sequence progress (Per-step analytics)
        const stepStats: { [key: number]: { sent: number; opened: number; replied: number; clicked: number } } = {};

        // Deliverability breakdown
        const bounceBreakdown: { [reason: string]: number } = {};

        // Hourly distribution for Best Time Analysis
        // Format: "dayIndex-hourIndex" (0-6)-(0-23)
        const timeAnalysis: { [key: string]: number } = {};

        sentEmails.forEach(email => {
            // Step Stats
            const step = email.sequence?.stepNumber || 0;
            if (step > 0) {
                if (!stepStats[step]) {
                    stepStats[step] = { sent: 0, opened: 0, replied: 0, clicked: 0 };
                }
                stepStats[step].sent++;
                if (email.openedAt) stepStats[step].opened++;
                if (email.repliedAt) stepStats[step].replied++;
                if (email.clickedAt) stepStats[step].clicked++;
            }

            // Bounce Breakdown
            if (email.bouncedAt) {
                const reason = email.bounceReason || 'Unknown';
                bounceBreakdown[reason] = (bounceBreakdown[reason] || 0) + 1;
            }

            // Time Analysis (based on Open time, as getting attention is the goal)
            if (email.openedAt) {
                const date = new Date(email.openedAt);
                // 0 = Sunday, 1 = Monday, etc.
                const day = date.getDay();
                const hour = date.getHours();
                const key = `${day}-${hour}`;
                timeAnalysis[key] = (timeAnalysis[key] || 0) + 1;
            }
        });

        // Convert breakdown to array
        const deliverabilityBreakdown = Object.entries(bounceBreakdown).map(([reason, count]) => ({
            reason,
            count
        })).sort((a, b) => b.count - a.count);

        // Get time-series data (last 7 days)
        const last7Days = [];
        const now = new Date();
        for (let i = 6; i >= 0; i--) {
            const date = new Date(now);
            date.setDate(date.getDate() - i);
            date.setHours(0, 0, 0, 0);
            const nextDay = new Date(date);
            nextDay.setDate(nextDay.getDate() + 1);

            const dayEmails = sentEmails.filter(e => {
                const sentDate = new Date(e.sentAt);
                return sentDate >= date && sentDate < nextDay;
            });

            last7Days.push({
                date: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                sent: dayEmails.length,
                opened: dayEmails.filter(e => e.openedAt !== null).length,
                clicked: dayEmails.filter(e => e.clickedAt !== null).length,
                replied: dayEmails.filter(e => e.repliedAt !== null).length
            });
        }

        // Recent activity (last 10 events)
        const contactIds = [...new Set(sentEmails.slice(0, 20).map(e => e.contactId).filter((id): id is string => id !== null))];
        const contactsData = await prisma.contact.findMany({
            where: { id: { in: contactIds } },
            select: { id: true, email: true, firstName: true }
        });
        const contactMap = new Map(contactsData.map(c => [c.id, { email: c.email, name: c.firstName }]));

        const recentActivity = sentEmails.slice(0, 10).map(email => ({
            type: email.repliedAt ? 'replied' :
                email.clickedAt ? 'clicked' :
                    email.openedAt ? 'opened' : 'sent',
            contactEmail: contactMap.get(email.contactId ?? '')?.email || 'Unknown',
            contactName: contactMap.get(email.contactId ?? '')?.name || '',
            stepNumber: email.sequence?.stepNumber || 0,
            timestamp: (email.repliedAt || email.clickedAt || email.openedAt || email.sentAt).toISOString()
        }));

        return NextResponse.json({
            success: true,
            data: {
                overview: {
                    totalContacts,
                    totalSent,
                    totalOpened,
                    totalClicked,
                    totalReplied,
                    totalBounced,
                    openRate: parseFloat(openRate.toFixed(1)),
                    clickRate: parseFloat(clickRate.toFixed(1)),
                    replyRate: parseFloat(replyRate.toFixed(1)),
                    bounceRate: parseFloat(bounceRate.toFixed(1))
                },
                stepProgress: Object.entries(stepStats).map(([step, stats]) => ({
                    step: parseInt(step),
                    sent: stats.sent,
                    opens: stats.opened,
                    clicks: stats.clicked,
                    replies: stats.replied,
                    openRate: stats.sent > 0 ? parseFloat(((stats.opened / stats.sent) * 100).toFixed(1)) : 0,
                    replyRate: stats.sent > 0 ? parseFloat(((stats.replied / stats.sent) * 100).toFixed(1)) : 0
                })).sort((a, b) => a.step - b.step),
                emailTrend: last7Days,
                recentActivity,
                revenue: {
                    total: campaign.analytics?.totalRevenue || 0,
                    count: campaign.contacts.filter(c => c.status === 'won').length,
                    currency: 'USD'
                },
                deliverability: {
                    totalBounces: totalBounced,
                    breakdown: deliverabilityBreakdown
                },
                timeAnalysis // Heatmap data
            }
        });
    } catch (error) {
        console.error('Error fetching campaign analytics:', error);
        return NextResponse.json({
            error: 'Failed to fetch analytics',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
