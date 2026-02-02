
import { prisma } from '../../prisma';

export class EmailStatsService {
    /**
     * Helper to get the start of the current day (UTC) or specific date
     */
    private getToday(): Date {
        const date = new Date();
        date.setUTCHours(0, 0, 0, 0);
        return date;
    }

    async trackSent(emailAccountId: string) {
        await this.incrementStat(emailAccountId, 'sentCount');
    }

    async trackBounce(emailAccountId: string) {
        await this.incrementStat(emailAccountId, 'bounceCount');
    }

    async trackOpen(emailAccountId: string) {
        await this.incrementStat(emailAccountId, 'openCount');
    }

    async trackClick(emailAccountId: string) {
        await this.incrementStat(emailAccountId, 'clickCount');
    }

    async trackReply(emailAccountId: string) {
        await this.incrementStat(emailAccountId, 'replyCount');
    }

    private async incrementStat(emailAccountId: string, field: 'sentCount' | 'bounceCount' | 'openCount' | 'clickCount' | 'replyCount') {
        const today = this.getToday();

        try {
            await prisma.dailyStats.upsert({
                where: {
                    emailAccountId_date: {
                        emailAccountId,
                        date: today
                    }
                },
                update: {
                    [field]: { increment: 1 }
                },
                create: {
                    emailAccountId,
                    date: today,
                    [field]: 1
                }
            });
        } catch (error) {
            console.error(`[EmailStatsService] Failed to increment ${field} for account ${emailAccountId}`, error);
            // Non-blocking error, we don't want to stop the main flow
        }
    }
}
