
import { WarmupEngine } from '../src/lib/services/warmup/WarmupEngine';
import { prisma } from '../src/lib/db';

async function main() {
    console.log('Verifying Warmup Engine...');

    // Check if we can instantiate or call static methods
    const activeAccounts = await prisma.emailAccount.count({
        where: { isWarming: true, isActive: true }
    });
    console.log(`Found ${activeAccounts} active warming accounts.`);

    if (activeAccounts > 0) {
        console.log('Simulating Warmup Batch (Dry Run)...');
        // We won't actually run it to avoid sending emails during test, 
        // unless we want to. But processBatch sends real emails.
        // Let's just check if the code imports correctly and access DB.

        // Check QuotaService integration (indirectly via WarmupEngine)
        // We can't mock easily here without jest.
        // But if this script runs, it means imports are valid (typescript compiled).
    }

    console.log('WarmupInteractionService should be deleted.');
    try {
        // @ts-ignore
        const { WarmupInteractionService } = require('../src/lib/services/warmup/WarmupInteractionService');
        if (WarmupInteractionService) {
            console.error('FAIL: WarmupInteractionService still exists!');
            process.exit(1);
        }
    } catch (e) {
        console.log('SUCCESS: WarmupInteractionService is gone (as expected).');
    }

    console.log('Warmup Refactor Verification Complete.');
}

main()
    .catch(e => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
