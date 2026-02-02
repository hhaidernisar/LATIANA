
import { prisma } from '@/lib/db';
import { EmailAccount } from '@prisma/client';
import { WarmupEngine } from '../warmup/WarmupEngine';

export class QuotaService {

    /**
     * Check if an account has capacity to send a CAMPAIGN email.
     * Reserves space for Warmup targets.
     */
    static async checkCampaignQuota(account: EmailAccount): Promise<{ canSend: boolean; remaining: number }> {
        // 1. Calculate max capacity
        let limit = account.dailyLimit;

        // Enforce Provider Hard Caps (Safety)
        if (account.provider === 'gmail' && limit > 500) limit = 500;
        if (account.provider === 'outlook' && limit > 300) limit = 300;

        const used = account.sentToday;

        if (used >= limit) {
            return { canSend: false, remaining: 0 };
        }

        // 2. Calculate Warmup Reservation
        // If warmup is active, we should try to save space for it.
        // But if warmup is already done for today, we don't need to reserve extra?
        // Simpler approach: Always reserve the DAILY TARGET for warmup if warming is on.
        let reservedForWarmup = 0;
        if (account.isWarming) {
            const target = WarmupEngine.calculateDailyTarget(account.warmupDayCount || 0);
            // We need to know how many warmup emails were ALREADY sent today to know how much MORE to reserve.
            // But WarmupEngine tracks `warmingEmailsSent` (total). It doesn't track `warmingEmailsSentToday` explicitly in DB schema on Account.
            // We can query SentEmail table for type='warmup' today.

            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const warmupSentToday = await prisma.sentEmail.count({
                where: {
                    emailAccountId: account.id,
                    type: 'warmup',
                    sentAt: { gte: today }
                }
            });

            const remainingWarmupNeeded = Math.max(0, target - warmupSentToday);
            reservedForWarmup = remainingWarmupNeeded;
        }

        const available = limit - used - reservedForWarmup;

        return {
            canSend: available > 0,
            remaining: Math.max(0, available)
        };
    }

    /**
     * Check if an account has capacity to send a WARMUP email.
     * Warmup has priority up to its target, but cannot exceed dailyLimit.
     */
    static async checkWarmupQuota(account: EmailAccount): Promise<{ canSend: boolean }> {
        const limit = account.dailyLimit;
        const used = account.sentToday;

        if (used >= limit) return { canSend: false };

        // Warmup respects its own calculated target (External check usually),
        // But here we just check if the HARD limit allows it.
        return { canSend: true };
    }
}
