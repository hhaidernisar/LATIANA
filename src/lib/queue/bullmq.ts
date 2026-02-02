import { Queue, Worker, QueueEvents } from 'bullmq';
import { redis } from '@/lib/redis';

// Use a singleton approach or strictly re-use the ioredis connection
// BullMQ requires a connection option or a connection instance.
// Best practice: Reuse the connection from lib/redis but BullMQ needs standard connection options
// or we can pass the redis instance directly if compatible (BullMQ usually wants options or a connection factory).

// Actually, BullMQ Queue accepts `connection` which operates on IORedis.
// We can pass the existing global redis instance if we want, OR better, pass the config.
// Let's rely on the environment variables which `lib/redis` presumably uses too.

const QUEUE_NAME = 'email-campaigns';

export const emailQueue = new Queue(QUEUE_NAME, {
    connection: redis as any, // Cast to any to avoid version mismatch lint errors
    defaultJobOptions: {
        attempts: 3,
        backoff: {
            type: 'exponential',
            delay: 1000, // 1s, 2s, 4s
        },
        removeOnComplete: true, // Keep queue clean (optional: keep 100?)
        removeOnFail: { count: 1000 }, // Keep last 1000 failed for debugging
    }
});

export const queueEvents = new QueueEvents(QUEUE_NAME, {
    connection: redis as any
});

export type EmailJobData = {
    type: 'campaign:send' | 'warmup:send' | 'campaign:branch-eval';
    campaignId: string;
    contactId?: string; // For campaign:send
    emailAccountId?: string; // Optional for branch-eval (might not send email)
    sequenceStep?: number;
    nodeId?: string; // For branching
    // ... any other payload needed for sending
};

export type ProcessJobData = {
    type: 'campaign:process';
    campaignId: string;
};
