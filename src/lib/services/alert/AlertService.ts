
import { prisma } from '../../prisma';
import { NotificationService } from '../notification/NotificationService';

export class AlertService {
    async checkAccountHealth(emailAccountId: string) {
        try {
            // Fetch last 3 days of stats (excluding today to ensure full data, or including today if needed)
            // Let's look at the last 3 entries overall
            const stats = await prisma.dailyStats.findMany({
                where: { emailAccountId },
                orderBy: { date: 'desc' },
                take: 3
            });

            if (stats.length < 3) return; // Not enough history

            let highBounceDays = 0;

            for (const day of stats) {
                if (day.sentCount > 10) { // Only check if significant volume sent
                    const bounceRate = day.bounceCount / day.sentCount;
                    if (bounceRate > 0.05) {
                        highBounceDays++;
                    }
                }
            }

            if (highBounceDays === 3) {
                await this.triggerHealthAlert(emailAccountId, 'High Bounce Rate (>5%) detected for 3 consecutive days.');
            }

        } catch (error) {
            console.error('[AlertService] Error checking account health', error);
        }
    }

    private async triggerHealthAlert(emailAccountId: string, reason: string) {
        console.warn(`[AlertService] ALERT for Account ${emailAccountId}: ${reason}`);

        // 1. Downgrade Health Score & Capture Workspace ID
        const account = await prisma.emailAccount.update({
            where: { id: emailAccountId },
            data: {
                healthScore: { decrement: 20 }, // significant hit
                lastError: reason
            }
        });

        // 2. Create In-App Notification
        await NotificationService.create({
            workspaceId: account.workspaceId,
            title: 'Email Account Alert',
            message: `Account ${account.email} has issues: ${reason}`,
            type: 'error',
            metadata: { emailAccountId, reason }
        });
    }
}
