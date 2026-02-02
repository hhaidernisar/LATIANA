const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function debugContacts() {
    console.log('=== DEBUG: CampaignContact State ===\n');

    // Get recent campaign contacts
    const contacts = await prisma.campaignContact.findMany({
        take: 10,
        orderBy: { lastSentAt: 'desc' },
        include: {
            contact: { select: { email: true, firstName: true } },
            campaign: { select: { name: true, status: true } }
        }
    });

    console.log('Recent CampaignContacts:\n');
    for (const c of contacts) {
        console.log(`Contact: ${c.contact.email}`);
        console.log(`  Campaign: ${c.campaign.name} (${c.campaign.status})`);
        console.log(`  currentStep: ${c.currentStep}`);
        console.log(`  status: ${c.status}`);
        console.log(`  nextScheduledAt: ${c.nextScheduledAt}`);
        console.log(`  lastSentAt: ${c.lastSentAt}`);
        console.log(`  assignedEmailAccountId: ${c.assignedEmailAccountId ? c.assignedEmailAccountId.substring(0, 8) + '...' : 'null'}`);
        console.log('');
    }

    // Check for contacts that SHOULD be picked up for follow-ups
    const now = new Date();
    console.log('=== Contacts Ready for Follow-up ===\n');
    console.log(`Current time: ${now.toISOString()}\n`);

    const readyContacts = await prisma.campaignContact.findMany({
        where: {
            campaign: { status: 'active' },
            status: { in: ['pending', 'active', 'initial_email', 'follow_up'] },
            OR: [
                { nextScheduledAt: null },
                { nextScheduledAt: { lte: now } }
            ]
        },
        include: {
            contact: { select: { email: true } },
            campaign: { select: { name: true } }
        }
    });

    console.log(`Found ${readyContacts.length} contacts ready for processing:\n`);
    for (const c of readyContacts) {
        console.log(`- ${c.contact.email} (Step ${c.currentStep + 1})`);
        console.log(`  Campaign: ${c.campaign.name}`);
        console.log(`  Status: ${c.status}`);
        console.log(`  nextScheduledAt: ${c.nextScheduledAt}`);
    }

    // Check sequences for the first campaign
    if (contacts.length > 0) {
        const campaignId = contacts[0].campaignId;
        console.log('\n=== Sequences for Campaign ===\n');
        const sequences = await prisma.campaignSequence.findMany({
            where: { campaignId },
            orderBy: { stepNumber: 'asc' }
        });

        for (const s of sequences) {
            console.log(`Step ${s.stepNumber} (${s.variantLetter}): "${s.subject.substring(0, 30)}..."`);
            console.log(`  waitDays: ${s.waitDays}, waitHours: ${s.waitHours}, waitMinutes: ${s.waitMinutes}`);
        }
    }

    await prisma.$disconnect();
}

debugContacts().catch(console.error);
