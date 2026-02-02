import { redis } from '@/lib/redis';

/**
 * Check rate limit for a given key
 * @param key Unique key (e.g. IP + path)
 * @param limit Max requests allowed
 * @param windowSeconds Time window in seconds
 */
export async function checkRateLimit(
    key: string,
    limit: number,
    windowSeconds: number
): Promise<{ allowed: boolean; remaining: number; resetIn: number }> {
    const now = Date.now();
    const windowKey = `ratelimit:${key}:${Math.floor(now / (windowSeconds * 1000))}`;

    const current = await redis.incr(windowKey);

    if (current === 1) {
        await redis.expire(windowKey, windowSeconds);
    }

    const ttl = await redis.ttl(windowKey);

    return {
        allowed: current <= limit,
        remaining: Math.max(0, limit - current),
        resetIn: ttl
    };
}
