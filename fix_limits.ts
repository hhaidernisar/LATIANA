
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function fixLimitsAndCheckContacts() {
    try {
        console.log('--- Fixing Email Account Limits ---');

        // 1. Reset sentToday if it's stale
        const accounts = await prisma.emailAccount.findMany();
        for (const account of accounts) {
            const startOfDay = new Date();
            startOfDay.setHours(0, 0, 0, 0);

            const actualSent = await prisma.sentEmail.count({
                where: {
                    emailAccountId: account.id,
                    sentAt: { gte: startOfDay }
                }
            });

            console.log(`Account ${account.email}: DB sentToday=${account.sentToday}, Actual=${actualSent}`);

            if (account.sentToday !== actualSent) {
                console.log(`  -> FIXING: Updating sentToday to ${actualSent}`);
                await prisma.emailAccount.update({
                    where: { id: account.id },
                    data: { sentToday: actualSent }
                });
            }
        }

        console.log('\n--- Verifying Campaign Contacts ---');
        const campaign = await prisma.campaign.findFirst({
            where: { name: 'Australia Business Coaches' }
        });

        if (campaign) {
            const total = await prisma.campaignContact.count({ where: { campaignId: campaign.id } });
            const pending = await prisma.campaignContact.count({ where: { campaignId: campaign.id, status: 'pending' } });
            const active = await prisma.campaignContact.count({ where: { campaignId: campaign.id, status: 'active' } });
            const completed = await prisma.campaignContact.count({ where: { campaignId: campaign.id, status: 'completed' } });
            const paused = await prisma.campaignContact.count({ where: { campaignId: campaign.id, status: 'paused' } }); // Check for paused/stopped

            console.log(`Total Contacts: ${total}`);
            console.log(`Pending: ${pending}`);
            console.log(`Active: ${active}`);
            console.log(`Completed: ${completed}`);
            console.log(`Paused: ${paused}`);

            // Check for other statuses
            const otherStats = await prisma.campaignContact.groupBy({
                by: ['status'],
                where: { campaignId: campaign.id },
                _count: { id: true }
            });
            console.log('All Statuses:', JSON.stringify(otherStats, null, 2));
        }

    } catch (e) {
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}

fixLimitsAndCheckContacts();
