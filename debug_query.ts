import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    try {
        // 1. Current Campaign State
        console.log('\n--- CURRENT CAMPAIGN STATE ---');
        const campaigns: any[] = await prisma.$queryRawUnsafe(`
        SELECT id, name, status, "createdAt"
        FROM "Campaign"
        WHERE status = 'active'
    `);
        console.log(JSON.stringify(campaigns, null, 2));

        let campaignId = 'CAMPAIGN_ID_PLACEHOLDER';
        if (campaigns.length > 0) {
            campaignId = campaigns[0].id;
        } else {
            const anyCampaign = await prisma.campaign.findFirst();
            if (anyCampaign) campaignId = anyCampaign.id;
        }

        // 2. Current Campaign Contact State
        // Join with Contact to get email
        console.log('\n--- CURRENT CAMPAIGN CONTACT STATE ---');
        if (campaignId !== 'CAMPAIGN_ID_PLACEHOLDER') {
            try {
                const contacts = await prisma.$queryRawUnsafe(`
                SELECT cc.id, c.email, cc."currentStep", cc.status, cc."nextScheduledAt", cc."lastSentAt"
                FROM "CampaignContact" cc
                JOIN "Contact" c ON cc."contactId" = c.id
                WHERE cc."campaignId" = '${campaignId}'
                LIMIT 10
            `);
                console.log(JSON.stringify(contacts, null, 2));
            } catch (e: any) {
                console.log("Error querying contacts:", e.message);
            }
        } else {
            console.log("No campaign found.");
        }

        // 3. Recent Sent Emails
        // Select available columns only
        console.log('\n--- RECENT SENT EMAILS ---');
        try {
            const sent = await prisma.$queryRawUnsafe(`
            SELECT id, "contactId", "sequenceId", "messageId", "sentAt"
            FROM "SentEmail"
            ORDER BY "sentAt" DESC
            LIMIT 10
        `);
            console.log(JSON.stringify(sent, null, 2));
        } catch (e: any) {
            console.log("Error querying sent emails:", e.message);
        }

    } catch (e) {
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}
main();
