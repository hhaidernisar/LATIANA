
import { emailQueue } from '@/lib/queue/bullmq';
import { redis } from '@/lib/redis';
import { Job } from 'bullmq';

export class QueueService {

    /**
     * Pause a campaign:
     * 1. Remove pending jobs from queue
     * 2. Set Redis flag for workers to stop processing immediately
     */
    static async pauseCampaign(campaignId: string) {
        // Set Kill Switch / Pause Flag (Permanent until resumed)
        // We use a simple key that workers check.
        await redis.set(`campaign:paused:${campaignId}`, '1');

        // Remove jobs from queue
        // We look for 'delayed', 'waiting', 'active' (active ones we can't fully stop unless worker checks flag)
        const jobTypes: any[] = ['delayed', 'waiting'];
        const jobs = await emailQueue.getJobs(jobTypes);

        let removedCount = 0;
        for (const job of jobs) {
            if (job.data && job.data.campaignId === campaignId) {
                try {
                    await job.remove();
                    removedCount++;
                } catch (e) {
                    console.error(`[QueueService] Failed to remove job ${job.id}`, e);
                }
            }
        }
        console.log(`[QueueService] Paused campaign ${campaignId}. Removed ${removedCount} jobs from queue.`);
    }

    /**
     * Resume a campaign:
     * 1. Clear Redis pause flag
     */
    static async resumeCampaign(campaignId: string) {
        await redis.del(`campaign:paused:${campaignId}`);

        // Trigger immediate processing
        await emailQueue.add('campaign:process', { campaignId }, {
            jobId: `process_${campaignId}_${Date.now()}`, // Unique ID to prevent dupes in same ms
            removeOnComplete: true
        });

        console.log(`[QueueService] Resumed campaign ${campaignId}. Cleared pause flag and triggered immediate processing.`);
    }

    /**
     * Check if campaign is paused (Fast check for Workers)
     */
    static async isCampaignPaused(campaignId: string): Promise<boolean> {
        const flag = await redis.get(`campaign:paused:${campaignId}`);
        return flag === '1';
    }
}
