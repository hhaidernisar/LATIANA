import Redis from 'ioredis';

const globalForRedis = global as unknown as { redis: Redis };

export const redis =
    globalForRedis.redis ||
    new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
        maxRetriesPerRequest: null,
        retryStrategy(times) {
            const delay = Math.min(times * 50, 2000);
            return delay;
        },
        // Fail silent in dev if no redis
        showFriendlyErrorStack: process.env.NODE_ENV !== 'production'
    });

if (process.env.NODE_ENV !== 'production') globalForRedis.redis = redis;
