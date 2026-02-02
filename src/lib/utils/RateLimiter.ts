/**
 * Rate Limiter - In-memory with optional Redis support
 */

interface RateLimitEntry {
    count: number;
    resetAt: number;
}

interface RateLimiterConfig {
    maxRequests: number;
    windowMs: number;
}

const store = new Map<string, RateLimitEntry>();

/**
 * Simple in-memory rate limiter
 */
export class RateLimiter {
    private maxRequests: number;
    private windowMs: number;

    constructor(config: RateLimiterConfig) {
        this.maxRequests = config.maxRequests;
        this.windowMs = config.windowMs;
    }

    /**
     * Check if request is allowed
     */
    check(key: string): { allowed: boolean; remaining: number; resetAt: number } {
        const now = Date.now();
        let entry = store.get(key);

        // Reset if window expired
        if (!entry || entry.resetAt <= now) {
            entry = { count: 0, resetAt: now + this.windowMs };
            store.set(key, entry);
        }

        const remaining = Math.max(0, this.maxRequests - entry.count);

        return {
            allowed: entry.count < this.maxRequests,
            remaining,
            resetAt: entry.resetAt
        };
    }

    /**
     * Consume a request
     */
    consume(key: string): boolean {
        const { allowed } = this.check(key);
        if (allowed) {
            const entry = store.get(key)!;
            entry.count++;
            store.set(key, entry);
        }
        return allowed;
    }

    /**
     * Get rate limit headers
     */
    getHeaders(key: string): Record<string, string> {
        const info = this.check(key);
        return {
            'X-RateLimit-Limit': this.maxRequests.toString(),
            'X-RateLimit-Remaining': info.remaining.toString(),
            'X-RateLimit-Reset': Math.ceil(info.resetAt / 1000).toString()
        };
    }
}

// Pre-configured limiters
export const apiLimiter = new RateLimiter({ maxRequests: 100, windowMs: 60000 }); // 100/min
export const processingLimiter = new RateLimiter({ maxRequests: 10, windowMs: 60000 }); // 10/min per campaign
export const authLimiter = new RateLimiter({ maxRequests: 5, windowMs: 60000 }); // 5 auth attempts/min

/**
 * Apply rate limit to request
 */
export function applyRateLimit(
    limiter: RateLimiter,
    key: string
): { allowed: boolean; headers: Record<string, string> } {
    const allowed = limiter.consume(key);
    const headers = limiter.getHeaders(key);
    return { allowed, headers };
}

// Cleanup old entries periodically
setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store.entries()) {
        if (entry.resetAt <= now) {
            store.delete(key);
        }
    }
}, 60000);
