
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const campaignName = 'saad kg test';
        const campaigns = await prisma.campaign.findMany({
            where: { name: campaignName },
            include: {
                settings: true,
                sequences: true
            }
        });

        if (campaigns.length === 0) {
            return NextResponse.json({ error: `Campaign "${campaignName}" not found` });
        }

        const results = [];
        const now = new Date();

        for (const campaign of campaigns) {
            const contacts = await prisma.campaignContact.findMany({
                where: { campaignId: campaign.id },
                include: { contact: true }
            });

            const sentEmails = await prisma.sentEmail.findMany({
                where: { campaignId: campaign.id },
                orderBy: { sentAt: 'desc' },
                take: 5
            });

            results.push({
                campaign: {
                    id: campaign.id,
                    name: campaign.name,
                    status: campaign.status,
                    createdAt: campaign.createdAt,
                    settings: campaign.settings,
                    sequences: campaign.sequences
                },
                sentLog: sentEmails,
                stats: {
                    total: contacts.length,
                    pending: contacts.filter(c => c.status === 'pending').length,
                    active: contacts.filter(c => c.status === 'active').length,
                    completed: contacts.filter(c => c.status === 'completed').length,
                },
                contacts: contacts.map(c => ({
                    email: c.contact.email,
                    status: c.status,
                    nextScheduledAt: c.nextScheduledAt,
                    isReady: (c.status === 'pending' || c.status === 'active') &&
                        (!c.nextScheduledAt || new Date(c.nextScheduledAt) <= now)
                }))
            });
        }

        return NextResponse.json({
            now: now.toISOString(),
            campaigns: results
        });

    } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Unknown error' }, { status: 500 });
    }
}
