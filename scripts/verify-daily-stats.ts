
import { prisma } from '../src/lib/db';
import { EmailStatsService } from '../src/lib/services/analytics/EmailStatsService';
import { AlertService } from '../src/lib/services/alert/AlertService';

async function main() {
    console.log('--- Daily Stats & Alert Verification ---');

    // 1. Create a dummy email account
    const account = await prisma.emailAccount.create({
        data: {
            workspaceId: 'test-workspace',
            email: `test-stats-${Date.now()}@example.com`,
            displayName: 'Test Stats',
            healthScore: 100,
            dailyLimit: 100
        }
    });

    console.log(`Created account: ${account.email} (${account.id})`);

    try {
        const statsService = new EmailStatsService();

        // 2. Track Events for TODAY
        console.log('Tracking events...');
        await statsService.trackSent(account.id);
        await statsService.trackSent(account.id); // 2 Sent
        await statsService.trackOpen(account.id); // 1 Open
        await statsService.trackBounce(account.id); // 1 Bounce

        // 3. Verify Stats
        const todayStats = await prisma.dailyStats.findFirst({
            where: { emailAccountId: account.id }
        });

        console.log('Today Stats:', todayStats);

        if (todayStats?.sentCount === 2 && todayStats?.openCount === 1 && todayStats?.bounceCount === 1) {
            console.log('PASSED: Stats tracking working correctly.');
        } else {
            console.error('FAILED: Stats tracking incorrect.');
        }

        // 4. Test Alert Service (High Bounce Rate)
        // Seed past data: 3 days of high bounces
        const days = [1, 2, 3];
        const date = new Date();

        for (const i of days) {
            const d = new Date(date);
            d.setDate(d.getDate() - i);
            d.setUTCHours(0, 0, 0, 0); // Truncate

            await prisma.dailyStats.create({
                data: {
                    emailAccountId: account.id,
                    date: d,
                    sentCount: 100,
                    bounceCount: 10 // 10% bounce rate (> 5%)
                }
            });
        }

        console.log('Seeded 3 days of high bounces (10%). Running Alert Check...');
        const alertService = new AlertService();
        await alertService.checkAccountHealth(account.id);

        const updatedAccount = await prisma.emailAccount.findUnique({
            where: { id: account.id }
        });

        console.log('Updated Account Health:', updatedAccount?.healthScore);
        if ((updatedAccount?.healthScore || 0) < 100) {
            console.log('PASSED: Alert Service downgraded health score.');
        } else {
            console.error('FAILED: Alert Service did not downgrade health score.');
        }

    } catch (e) {
        console.error(e);
    } finally {
        // Cleanup
        await prisma.dailyStats.deleteMany({ where: { emailAccountId: account.id } });
        await prisma.emailAccount.delete({ where: { id: account.id } });
    }
}

main();
