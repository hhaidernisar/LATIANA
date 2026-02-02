import { NextRequest } from 'next/server';
import crypto from 'crypto';

/**
 * CSRF Token Management
 * Prevents Cross-Site Request Forgery attacks
 */

const CSRF_SECRET = process.env.CSRF_SECRET || 'change-this-in-production-to-random-secret';
const TOKEN_VALIDITY_MS = 3600000; // 1 hour

interface CSRFToken {
    token: string;
    timestamp: number;
    sessionId: string;
}

/**
 * Generate CSRF token for a session
 */
export function generateCSRFToken(sessionId: string): string {
    const timestamp = Date.now();
    const random = crypto.randomBytes(32).toString('hex');
    const data = `${sessionId}:${timestamp}:${random}`;

    const hmac = crypto.createHmac('sha256', CSRF_SECRET);
    hmac.update(data);
    const signature = hmac.digest('hex');

    const token = Buffer.from(`${data}:${signature}`).toString('base64');
    return token;
}

/**
 * Verify CSRF token
 */
export function verifyCSRFToken(token: string, sessionId: string): boolean {
    try {
        const decoded = Buffer.from(token, 'base64').toString('utf8');
        const [tokenSessionId, timestamp, random, signature] = decoded.split(':');

        // Verify session ID matches
        if (tokenSessionId !== sessionId) {
            return false;
        }

        // Verify token hasn't expired
        const tokenTimestamp = parseInt(timestamp, 10);
        if (Date.now() - tokenTimestamp > TOKEN_VALIDITY_MS) {
            return false;
        }

        // Verify signature
        const data = `${tokenSessionId}:${timestamp}:${random}`;
        const hmac = crypto.createHmac('sha256', CSRF_SECRET);
        hmac.update(data);
        const expectedSignature = hmac.digest('hex');

        return signature === expectedSignature;
    } catch (error) {
        return false;
    }
}

/**
 * Extract CSRF token from request headers
 */
export function getCSRFTokenFromRequest(request: NextRequest): string | null {
    // Check X-CSRF-Token header
    const headerToken = request.headers.get('x-csrf-token');
    if (headerToken) return headerToken;

    // Check custom header
    const customToken = request.headers.get('csrf-token');
    if (customToken) return customToken;

    return null;
}

/**
 * Session Security Enhancement
 */

interface DeviceFingerprint {
    userAgent: string;
    acceptLanguage: string;
    acceptEncoding: string;
    ipAddress: string;
}

/**
 * Generate device fingerprint hash
 */
export function generateDeviceFingerprint(request: NextRequest): string {
    const fingerprint: DeviceFingerprint = {
        userAgent: request.headers.get('user-agent') || '',
        acceptLanguage: request.headers.get('accept-language') || '',
        acceptEncoding: request.headers.get('accept-encoding') || '',
        ipAddress: getIP(request),
    };

    const data = JSON.stringify(fingerprint);
    return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Get client IP address
 */
function getIP(request: NextRequest): string {
    const forwarded = request.headers.get('x-forwarded-for');
    const real = request.headers.get('x-real-ip');
    const cfConnectingIp = request.headers.get('cf-connecting-ip');

    if (cfConnectingIp) return cfConnectingIp;
    if (forwarded) return forwarded.split(',')[0].trim();
    if (real) return real;

    return 'unknown';
}

/**
 * Verify device fingerprint matches session
 */
export function verifyDeviceFingerprint(
    currentFingerprint: string,
    sessionFingerprint: string,
    strictMode: boolean = false
): boolean {
    if (strictMode) {
        // Strict mode: fingerprints must match exactly
        return currentFingerprint === sessionFingerprint;
    } else {
        // Relaxed mode: allow some variation (e.g., IP changes on mobile)
        // In production, you might implement more sophisticated logic
        return true;
    }
}

/**
 * IP-based Session Binding
 */

const ALLOWED_IP_CHANGES = 3; // Allow IP to change up to 3 times per session

interface SessionIPTracking {
    sessionId: string;
    ipAddresses: string[];
    lastIP: string;
    changeCount: number;
}

const sessionIPStore = new Map<string, SessionIPTracking>();

/**
 * Track and validate session IP changes
 */
export function validateSessionIP(
    sessionId: string,
    currentIP: string
): { valid: boolean; suspicious: boolean } {
    const tracking = sessionIPStore.get(sessionId);

    if (!tracking) {
        // First time seeing this session
        sessionIPStore.set(sessionId, {
            sessionId,
            ipAddresses: [currentIP],
            lastIP: currentIP,
            changeCount: 0,
        });
        return { valid: true, suspicious: false };
    }

    if (tracking.lastIP === currentIP) {
        // Same IP, all good
        return { valid: true, suspicious: false };
    }

    // IP changed
    tracking.changeCount++;
    tracking.ipAddresses.push(currentIP);
    tracking.lastIP = currentIP;

    if (tracking.changeCount > ALLOWED_IP_CHANGES) {
        // Too many IP changes - suspicious
        return { valid: false, suspicious: true };
    }

    return { valid: true, suspicious: tracking.changeCount > 1 };
}

/**
 * Clear session tracking (call on logout)
 */
export function clearSessionTracking(sessionId: string): void {
    sessionIPStore.delete(sessionId);
}

/**
 * Security Headers Enhancement
 */

export const SECURITY_HEADERS = {
    // Strict Transport Security
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',

    // Content Security Policy (more restrictive)
    'Content-Security-Policy': [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval'", // Adjust based on your needs
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: https:",
        "font-src 'self' data:",
        "connect-src 'self' https:",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
    ].join('; '),

    // Prevent clickjacking
    'X-Frame-Options': 'DENY',

    // Prevent MIME sniffing
    'X-Content-Type-Options': 'nosniff',

    // XSS Protection
    'X-XSS-Protection': '1; mode=block',

    // Referrer Policy
    'Referrer-Policy': 'strict-origin-when-cross-origin',

    // Permissions Policy (disable unnecessary features)
    'Permissions-Policy': [
        'camera=()',
        'microphone=()',
        'geolocation=()',
        'interest-cohort=()',
        'payment=()',
        'usb=()',
    ].join(', '),
};

/**
 * Generate nonce for CSP
 */
export function generateCSPNonce(): string {
    return crypto.randomBytes(16).toString('base64');
}
