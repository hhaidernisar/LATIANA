
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function debugCampaignStatus() {
    try {
        console.log('--- Analyzing Campaign: Australia Business Coaches ---');
        const campaign = await prisma.campaign.findFirst({
            where: { name: 'Australia Business Coaches' },
            include: {
                emailAccounts: { include: { emailAccount: true } }
            }
        });

        if (!campaign) {
            console.error('Campaign not found.');
            return;
        }

        console.log(`Campaign ID: ${campaign.id}`);
        console.log(`Status: ${campaign.status}`);

        // 1. Check Contacts Status Distribution
        console.log('\n--- Contact Statuses ---');
        const statusCounts = await prisma.campaignContact.groupBy({
            by: ['status'],
            where: { campaignId: campaign.id },
            _count: { id: true }
        });
        console.table(statusCounts.map(s => ({ Status: s.status, Count: s._count.id })));

        // 2. Check "Pending" Contacts specifically
        // Why are they not being picked up?
        const pendingContacts = await prisma.campaignContact.findMany({
            where: {
                campaignId: campaign.id,
                status: { in: ['pending', 'active'] } // 'active' might be used for ongoing sequences
            },
            take: 5,
            select: {
                id: true,
                status: true,
                nextScheduledAt: true,
                currentStep: true,
                contact: { select: { email: true } }
            }
        });

        console.log('\n--- Sample Pending/Active Contacts (Top 5) ---');
        if (pendingContacts.length === 0) {
            console.log('No pending or active contacts found! This is why it is not sending.');
        } else {
            console.table(pendingContacts.map(c => ({
                Email: c.contact.email,
                Status: c.status,
                Step: c.currentStep,
                NextScheduledAt: c.nextScheduledAt ? c.nextScheduledAt.toLocaleString() : 'NULL (Ready)',
                IsReadyNow: !c.nextScheduledAt || new Date(c.nextScheduledAt) <= new Date()
            })));
        }

        // 3. Check Email Accounts
        console.log('\n--- Email Accounts Health ---');
        for (const ea of campaign.emailAccounts) {
            const account = ea.emailAccount;
            console.log(`Account: ${account.email}`);
            console.log(`  - Provider: ${account.provider}`);
            console.log(`  - Status: ${account.connectionStatus}`);
            console.log(`  - Daily Limit: ${account.dailyLimit}`);
            console.log(`  - Sent Today (DB Field): ${account.sentToday}`);

            // Check actual sent count from SentEmail table for today
            const startOfDay = new Date();
            startOfDay.setHours(0, 0, 0, 0);
            const actualSent = await prisma.sentEmail.count({
                where: {
                    emailAccountId: account.id,
                    sentAt: { gte: startOfDay }
                }
            });
            console.log(`  - Actual Sent Today (Count): ${actualSent}`);
            console.log(`  - Has Remaining Capacity: ${actualSent < account.dailyLimit}`);
        }

    } catch (e) {
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}

debugCampaignStatus();
