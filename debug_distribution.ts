
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function checkAccountDistribution() {
    try {
        console.log('--- Checking Account Distribution: Australia Business Coaches ---');
        const campaign = await prisma.campaign.findFirst({
            where: { name: 'Australia Business Coaches' },
            include: { emailAccounts: { include: { emailAccount: true } } }
        });

        if (!campaign) {
            console.error('Campaign not found.');
            return;
        }

        console.log(`Campaign ID: ${campaign.id}`);

        // Group contacts by assignedEmailAccountId
        const distribution = await prisma.campaignContact.groupBy({
            by: ['assignedEmailAccountId', 'status'],
            where: { campaignId: campaign.id },
            _count: { id: true }
        });

        console.log('\n--- Contact Assignments ---');
        console.table(distribution.map(d => ({
            AccountID: d.assignedEmailAccountId || 'Unassigned (NULL)',
            Status: d.status,
            Count: d._count.id
        })));

        // Map IDs to Names for clarity
        console.log('\n--- Account Map ---');
        campaign.emailAccounts.forEach(ea => {
            console.log(`${ea.emailAccountId} -> ${ea.emailAccount.email}`);
        });

    } catch (e) {
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}

checkAccountDistribution();
