import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAuth, verifyResourceAccess } from '@/lib/api-security';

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
        });

        if (!campaign) {
            return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
        }

        const accessError = verifyResourceAccess(campaign.workspaceId, workspaceId);
        if (accessError) return accessError;

        // Fetch contacts with their tags and outcomes
        // We need: tags, and whether they opened/clicked/replied/bounced
        const contacts = await prisma.campaignContact.findMany({
            where: { campaignId: id },
            include: {
                contact: {
                    select: { tags: true }
                }
            }
        });

        // We also need the events for these contacts in this campaign.
        // Optimally, we'd join this, but Prisma relations might be tricky if not set up directly.
        // `CampaignContact` tracks status, but granular events (open/click) are in `CampaignEvent` or `SentEmail`.

        // Let's rely on CampaignContact.status for a rough cohort if possible, or fetch SentEmails.
        // Actually `SentEmail` has `openedAt`, `clickedAt` etc. AND `contactId`.
        const sentEmails = await prisma.sentEmail.findMany({
            where: { campaignId: id },
            select: {
                contactId: true,
                openedAt: true,
                clickedAt: true,
                repliedAt: true,
                bouncedAt: true
            }
        });

        // Map outcomes by contactId
        const outcomes = new Map<string, { open: boolean, click: boolean, reply: boolean, bounce: boolean }>();
        sentEmails.forEach(email => {
            if (!email.contactId) return;
            const current = outcomes.get(email.contactId) || { open: false, click: false, reply: false, bounce: false };
            if (email.openedAt) current.open = true;
            if (email.clickedAt) current.click = true;
            if (email.repliedAt) current.reply = true;
            if (email.bouncedAt) current.bounce = true;
            outcomes.set(email.contactId, current);
        });

        // Aggregate by Tag
        const cohortStats: Record<string, { total: number, opens: number, clicks: number, replies: number, bounces: number }> = {};

        contacts.forEach(cc => {
            const tags = cc.contact.tags || ['(No Tag)'];
            if (tags.length === 0) tags.push('(No Tag)');

            const outcome = outcomes.get(cc.contactId) || { open: false, click: false, reply: false, bounce: false };

            tags.forEach(tag => {
                if (!cohortStats[tag]) {
                    cohortStats[tag] = { total: 0, opens: 0, clicks: 0, replies: 0, bounces: 0 };
                }
                cohortStats[tag].total++;
                if (outcome.open) cohortStats[tag].opens++;
                if (outcome.click) cohortStats[tag].clicks++;
                if (outcome.reply) cohortStats[tag].replies++;
                if (outcome.bounce) cohortStats[tag].bounces++;
            });
        });

        const formattedCohorts = Object.entries(cohortStats).map(([tag, stats]) => ({
            tag,
            ...stats,
            openRate: stats.total > 0 ? stats.opens / stats.total : 0,
            clickRate: stats.total > 0 ? stats.clicks / stats.total : 0,
            replyRate: stats.total > 0 ? stats.replies / stats.total : 0,
        })).sort((a, b) => b.total - a.total); // Sort by size

        return NextResponse.json({ cohorts: formattedCohorts });

    } catch (error) {
        console.error('Error fetching cohorts:', error);
        return NextResponse.json({ error: 'Failed to fetch cohort data' }, { status: 500 });
    }
}
