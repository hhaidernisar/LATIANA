
import { prisma } from '@/lib/db';

async function main() {
    const campaignName = 'saad testing 1';
    const campaign = await prisma.campaign.findFirst({
        where: { name: campaignName }
    });

    if (!campaign) {
        console.log(`Campaign "${campaignName}" not found.`);
        return;
    }

    console.log(`Campaign: ${campaign.name} (${campaign.id})`);
    console.log(`Status: ${campaign.status}`);

    const contacts = await prisma.campaignContact.findMany({
        where: { campaignId: campaign.id }
    });

    console.log(`Total Contacts: ${contacts.length}`);
    console.log('--- Details ---');
    contacts.forEach(c => {
        console.log(`Email: ${c.contactId} (Status: ${c.status})`); // simplified logging
        console.log(`  Next Scheduled: ${c.nextScheduledAt}`);
        console.log(`  Current Step: ${c.currentStep}`);
        console.log(`  Created At: ${c.createdAt}`);
    });
}

main()
    .catch(e => console.error(e))
    .finally(async () => {
        await prisma.$disconnect();
    });
