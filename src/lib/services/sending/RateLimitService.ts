
import { redis } from '@/lib/redis';

export class RateLimitService {
    private static PREFIX = 'rate_limit:';
    private static BOUNCE_PREFIX = 'bounce_score:';

    /**
     * Check if an account can send an email right now (Burst Limit)
     * e.g. 1 email per 5 seconds
     */
    static async checkBurstLimit(accountId: string, minGapSeconds: number = 5): Promise<{ allowed: boolean; waitTimeMs: number }> {
        const key = `${this.PREFIX}${accountId}:last_sent`;

        const lastSentStr = await redis.get(key);
        const lastSent = lastSentStr ? parseInt(lastSentStr) : 0;
        const now = Date.now();

        // Calculate cooldown multiplier based on recent bounces
        const cooldownMult = await this.getCoolDownMultiplier(accountId);
        const effectiveGapMs = (minGapSeconds * 1000) * cooldownMult;

        const nextAllowed = lastSent + effectiveGapMs;

        if (now < nextAllowed) {
            return { allowed: false, waitTimeMs: nextAllowed - now };
        }

        return { allowed: true, waitTimeMs: 0 };
    }

    /**
     * Record a send event to update the last sent timestamp
     */
    static async recordSend(accountId: string) {
        const key = `${this.PREFIX}${accountId}:last_sent`;
        // Store with 1 hour TTL just to keep it clean, though we only need it for seconds
        await redis.set(key, Date.now(), 'EX', 3600);
    }

    /**
     * Record a bounce event
     */
    static async recordBounce(accountId: string) {
        const key = `${this.BOUNCE_PREFIX}${accountId}`;
        // Increment score, expire in 24h. 
        // We use a sliding window via expiration renewal? 
        // Or simpler: increment and set expire if not exists.
        await redis.incr(key);
        // Ensure it expires in 24 hours (resetting expiry on every bounce is fine, keeps it active)
        await redis.expire(key, 24 * 60 * 60);
    }

    /**
     * Get cooldown multiplier based on bounce score
     * 0-2 bounces: 1x
     * 3-5 bounces: 2x
     * 6-10 bounces: 5x
     * >10 bounces: 10x (effectively pauses)
     */
    static async getCoolDownMultiplier(accountId: string): Promise<number> {
        const key = `${this.BOUNCE_PREFIX}${accountId}`;
        const scoreStr = await redis.get(key);
        const score = scoreStr ? parseInt(scoreStr) : 0;

        if (score > 10) return 10;
        if (score > 5) return 5;
        if (score > 2) return 2;
        return 1;
    }

    /**
     * Enforce a "sleep" if needed to respect the burst limit.
     * Returns true if slept, false if was ready.
     */
    static async enforceGap(accountId: string, minGapSeconds: number = 5): Promise<boolean> {
        const check = await this.checkBurstLimit(accountId, minGapSeconds);
        if (!check.allowed) {
            // Add a small buffer + randomization to prevent thundering herd if multiple workers retry at once
            const jitter = Math.floor(Math.random() * 1000);
            const wait = check.waitTimeMs + jitter;

            console.log(`[RateLimit] Account ${accountId} throttled. Waiting ${wait}ms.`);
            await new Promise(resolve => setTimeout(resolve, wait));
            return true;
        }
        return false;
    }
}
