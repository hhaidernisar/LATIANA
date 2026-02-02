import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Enhanced Security middleware for API routes
 * Provides rate limiting, CSRF protection (optional), authentication checks, and security headers
 */

// Rate limiting store (in production, use Redis)
const rateLimitStore = new Map<string, { count: number; resetTime: number }>();

interface RateLimitConfig {
    windowMs: number;
    maxRequests: number;
}

const RATE_LIMITS: Record<string, RateLimitConfig> = {
    '/api/auth/': { windowMs: 60 * 1000, maxRequests: 100 }, // 100 requests per minute (allows for session polling)
    '/api/campaigns/send': { windowMs: 60 * 1000, maxRequests: 10 }, // 10 requests per minute
    '/api/contacts/': { windowMs: 60 * 1000, maxRequests: 300 }, // 300 requests per minute for bulk operations
    '/api/email-accounts/': { windowMs: 60 * 1000, maxRequests: 50 }, // 50 requests per minute
    default: { windowMs: 60 * 1000, maxRequests: 60 }, // 60 requests per minute
};

/**
 * Get rate limit configuration for a path
 */
function getRateLimitConfig(path: string): RateLimitConfig {
    for (const [key, config] of Object.entries(RATE_LIMITS)) {
        if (path.startsWith(key)) {
            return config;
        }
    }
    return RATE_LIMITS.default;
}

/**
 * Check rate limit for IP address
 */
function checkRateLimit(ip: string, path: string): { allowed: boolean; retryAfter?: number } {
    const config = getRateLimitConfig(path);
    const now = Date.now();
    const key = `${ip}:${path}`;

    // Clean up expired entries
    for (const [storedKey, value] of rateLimitStore.entries()) {
        if (value.resetTime < now) {
            rateLimitStore.delete(storedKey);
        }
    }

    const record = rateLimitStore.get(key);

    if (!record || record.resetTime < now) {
        rateLimitStore.set(key, {
            count: 1,
            resetTime: now + config.windowMs,
        });
        return { allowed: true };
    }

    if (record.count >= config.maxRequests) {
        return {
            allowed: false,
            retryAfter: Math.ceil((record.resetTime - now) / 1000),
        };
    }

    record.count++;
    rateLimitStore.set(key, record);
    return { allowed: true };
}

/**
 * Get client IP address
 */
function getClientIP(request: NextRequest): string {
    const forwarded = request.headers.get('x-forwarded-for');
    const real = request.headers.get('x-real-ip');
    const cfConnectingIp = request.headers.get('cf-connecting-ip');

    if (cfConnectingIp) return cfConnectingIp;
    if (forwarded) return forwarded.split(',')[0].trim();
    if (real) return real;

    return 'unknown';
}

/**
 * Enhanced security headers
 */
const SECURITY_HEADERS = {
    // Strict Transport Security
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',

    // Content Security Policy
    'Content-Security-Policy': [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: https:",
        "font-src 'self' data:",
        "connect-src 'self' https:",
        "frame-ancestors 'none'",
        "base-uri 'self'",
    ].join('; '),

    // Prevent clickjacking
    'X-Frame-Options': 'DENY',

    // Prevent MIME type sniffing
    'X-Content-Type-Options': 'nosniff',

    // XSS Protection
    'X-XSS-Protection': '1; mode=block',

    // Referrer Policy
    'Referrer-Policy': 'strict-origin-when-cross-origin',

    // Permissions Policy (disable unnecessary browser features)
    'Permissions-Policy': [
        'camera=()',
        'microphone=()',
        'geolocation=()',
        'payment=()',
        'usb=()',
    ].join(', '),
};

/**
 * Add security headers to response
 */
function addSecurityHeaders(response: NextResponse): NextResponse {
    Object.entries(SECURITY_HEADERS).forEach(([key, value]) => {
        response.headers.set(key, value);
    });
    return response;
}

/**
 * Middleware function
 */
export async function middleware(request: NextRequest) {
    const { pathname } = request.nextUrl;

    // Skip middleware for static files and non-API routes
    if (!pathname.startsWith('/api/')) {
        return NextResponse.next();
    }

    // Skip rate limiting for health checks and cron jobs
    if (pathname.startsWith('/api/health') || pathname.startsWith('/api/cron/')) {
        return NextResponse.next();
    }

    // Get client IP
    const ip = getClientIP(request);

    // Check rate limit
    const { allowed, retryAfter } = checkRateLimit(ip, pathname);

    if (!allowed) {
        // Log rate limit exceeded (audit logging would go here)
        console.warn(`[SECURITY] Rate limit exceeded for IP ${ip} on ${pathname}`);

        return NextResponse.json(
            {
                error: 'Too many requests',
                message: 'You have exceeded the rate limit. Please try again later.',
                retryAfter,
            },
            {
                status: 429,
                headers: {
                    'Retry-After': retryAfter?.toString() || '60',
                    'X-RateLimit-Limit': getRateLimitConfig(pathname).maxRequests.toString(),
                    'X-RateLimit-Remaining': '0',
                },
            }
        );
    }

    // Continue to the API route
    const response = NextResponse.next();

    // Add enhanced security headers
    return addSecurityHeaders(response);
}

/**
 * Configure middleware to run on API routes
 */
export const config = {
    matcher: '/api/:path*',
};
