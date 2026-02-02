
import { PrismaClient } from '@prisma/client';
import moment from 'moment-timezone';

const prisma = new PrismaClient();

async function debugSchedule() {
    try {
        console.log('Searching for campaign "Australia Business Coaches"...');
        const campaign = await prisma.campaign.findFirst({
            where: { name: 'Australia Business Coaches' },
            include: { settings: true }
        });

        if (!campaign) {
            console.error('Campaign not found! Listing all campaigns:');
            const all = await prisma.campaign.findMany({ select: { id: true, name: true } });
            console.table(all);
            return;
        }

        console.log('Found Campaign:', campaign.name, campaign.id);
        console.log('Settings:', JSON.stringify(campaign.settings, null, 2));

        const settings = campaign.settings as any;
        const timezone = settings.scheduleTimezone || 'America/New_York';
        const nowInTz = moment().tz(timezone);

        console.log(`\n--- Timezone Check ---`);
        console.log(`Configured Timezone: ${timezone}`);
        console.log(`Current Time in Timezone: ${nowInTz.format('YYYY-MM-DD HH:mm:ss')}`);
        console.log(`Day of Week (0-6): ${nowInTz.day()}`);

        const allowedDays = settings.scheduleDays || [1, 2, 3, 4, 5];
        console.log(`Allowed Days: ${JSON.stringify(allowedDays)}`);
        const isDayAllowed = allowedDays.includes(nowInTz.day());
        console.log(`Is Day Allowed? ${isDayAllowed}`);

        const [startH, startM] = (settings.scheduleStart || '09:00').split(':').map(Number);
        const [endH, endM] = (settings.scheduleEnd || '17:00').split(':').map(Number);

        const currentMinutes = nowInTz.hour() * 60 + nowInTz.minute();
        const startMinutes = startH * 60 + startM;
        const endMinutes = endH * 60 + endM;

        console.log(`\n--- Time Window Check ---`);
        console.log(`Schedule Start: ${settings.scheduleStart} -> ${startH}:${startM} -> ${startMinutes} minutes`);
        console.log(`Schedule End:   ${settings.scheduleEnd}   -> ${endH}:${endM}   -> ${endMinutes} minutes`);
        console.log(`Current Time:   ${nowInTz.format('HH:mm')}       -> ${currentMinutes} minutes`);

        const isTimeAllowed = currentMinutes >= startMinutes && currentMinutes < endMinutes;
        console.log(`Is Time Allowed (Strict <)? ${isTimeAllowed}`);

        if (currentMinutes >= endMinutes) {
            console.log('REASON: Current time is past the end time.');
        } else if (currentMinutes < startMinutes) {
            console.log('REASON: Current time is before start time.');
        }

    } catch (e) {
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}

debugSchedule();
