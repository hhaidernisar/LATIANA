
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: Request) {
    const authHeader = request.headers.get('authorization');

    // Fail closed if secret is missing or header doesn't match
    if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.log('[CRON-RAMPUP] Starting daily limit ramp-up...');

    try {
        // Find accounts that are warming up and haven't reached max limit
        // Using raw query or filtering in code because we need to compare columns
        const warmingAccounts = await prisma.emailAccount.findMany({
            where: {
                isWarming: true,
                isActive: true
            }
        });

        let updatedCount = 0;
        const now = new Date();
        const yesterday = new Date(now);
        yesterday.setDate(yesterday.getDate() - 1);
        yesterday.setHours(0, 0, 0, 0);

        for (const account of warmingAccounts) {
            // Default ramp settings if not set
            const increaseAmount = account.warmupGradualIncrease || 5;
            const maxLimit = account.maxDailyLimit || 50;

            // Get Yesterday's Stats
            const stats = await prisma.dailyStats.findFirst({
                where: {
                    emailAccountId: account.id,
                    date: {
                        gte: yesterday, // Handle different time precision if needed, but start of day is best
                        lt: new Date(yesterday.getTime() + 24 * 60 * 60 * 1000)
                    }
                }
            });

            // If no stats found for yesterday, it means we sent nothing.
            // Don't increase if we didn't send anything (unless it's a new account, maybe check if created recently?)
            // Safest policy: usage required for growth.
            const sent = stats?.sentCount || 0;
            const bounced = stats?.bounceCount || 0;
            const bounceRate = sent > 0 ? (bounced / sent) : 0;
            const currentLimit = account.dailyLimit;

            // 1. SAFETY BRAKE: High Bounces (> 5% with meaningful volume > 10 emails)
            if (sent > 10 && bounceRate > 0.05) {
                // Decrease by 50% or minimum 5
                let newLimit = Math.floor(currentLimit * 0.5);
                if (newLimit < 5) newLimit = 5;

                if (newLimit < currentLimit) {
                    await prisma.emailAccount.update({
                        where: { id: account.id },
                        data: { dailyLimit: newLimit }
                    });
                    console.log(`[CRON-RAMPUP] BRAKE: Decreased limit for ${account.email} due to high bounce rate (${(bounceRate * 100).toFixed(1)}%): ${currentLimit} -> ${newLimit}`);
                    updatedCount++;
                    continue; // Skip increase check
                }
            }

            // 2. UTILIZATION CHECK: Only increase if we used > 80% of current limit
            // And Bounce rate is healthy (< 2%) AND Health Score is good (> 80)
            const utilization = sent / currentLimit;

            if (currentLimit < maxLimit) {
                if (utilization >= 0.8 && bounceRate < 0.02 && account.healthScore >= 80) {
                    const newLimit = Math.min(currentLimit + increaseAmount, maxLimit);

                    if (newLimit > currentLimit) {
                        await prisma.emailAccount.update({
                            where: { id: account.id },
                            data: { dailyLimit: newLimit }
                        });
                        updatedCount++;
                        console.log(`[CRON-RAMPUP] Increased limit for ${account.email}: ${currentLimit} -> ${newLimit}`);
                    }
                } else {
                    console.log(`[CRON-RAMPUP] Skipped increase for ${account.email}. Utilization: ${(utilization * 100).toFixed(1)}%, Bounce: ${(bounceRate * 100).toFixed(1)}%, Health: ${account.healthScore}`);
                }
            }
        }

        return NextResponse.json({
            success: true,
            updatedAccounts: updatedCount
        });

    } catch (error) {
        console.error('[CRON-RAMPUP] Error:', error);
        return NextResponse.json({ success: false, error: 'Internal Error' }, { status: 500 });
    }
}
