import { prisma } from './src/lib/db';
import { CampaignService } from './src/lib/services/campaign/CampaignService';

async function diagnose() {
    console.log('--- DIAGNOSTIC START ---');

    // 1. Check Email Accounts
    const accounts = await prisma.emailAccount.findMany();
    console.log(`Email Accounts: ${accounts.length}`);
    accounts.forEach(a => {
        console.log(`- ${a.email}: Active=${a.isActive}, Status=${a.connectionStatus}, Daily=${a.sentToday}/${a.dailyLimit}`);
    });

    // 2. Check Campaigns
    const campaigns = await prisma.campaign.findMany({
        include: {
            emailAccounts: true,
            sequences: true,
            _count: { select: { contacts: true } }
        }
    });
    console.log(`\nCampaigns: ${campaigns.length}`);

    for (const c of campaigns) {
        console.log(`\nCampaign: "${c.name}" (ID: ${c.id})`);
        console.log(`- Status: ${c.status}`);
        console.log(`- Contacts: ${c._count.contacts}`);
        console.log(`- Sequences: ${c.sequences.length}`);
        console.log(`- Connected Accounts: ${c.emailAccounts.length}`);

        if (c.status !== 'active') {
            console.log('  [WARN] Campaign is not ACTIVE.');
        }

        // Check Queued Contacts
        const pending = await prisma.campaignContact.count({
            where: { campaignId: c.id, status: 'pending' }
        });
        const active = await prisma.campaignContact.count({
            where: { campaignId: c.id, status: 'active', nextScheduledAt: { lte: new Date() } }
        });
        console.log(`- Pending (Step 1): ${pending}`);
        console.log(`- Ready Active (Follow-ups): ${active}`);

        if (c.status === 'active' && (pending > 0 || active > 0)) {
            console.log('\n>>> ATTEMPTING DRY RUN PROCESSING <<<');
            try {
                // Simulate Service
                const service = new CampaignService(c.id);
                // Inspect locks
                console.log('- Checking Locks...');
                // We can't easily check redis locks from here without connection, but we can try catch

                // Check Settings/Window
                console.log('- Checking Sending Window...');
                // @ts-ignore
                const inWindow = service.isWithinSendingWindow(c.settings);
                console.log(`- In Sending Window: ${inWindow}`);

                if (!inWindow) {
                    // @ts-ignore
                    console.log('  [INFO] Outside window settings:', c.settings?.scheduleStart, '-', c.settings?.scheduleEnd);
                }
            } catch (e: any) {
                console.error('- Error init service:', e.message);
            }
        }
    }
    console.log('\n--- DIAGNOSTIC END ---');
}

diagnose()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
