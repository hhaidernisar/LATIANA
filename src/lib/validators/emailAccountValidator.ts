import DOMPurify from 'isomorphic-dompurify';
import {
    emailSchema,
    smtpConfigSchema,
    imapConfigSchema,
    addAccountFormSchema,
    bulkActionSchema,
    type AddAccountFormData,
    type SmtpConfig,
    type ImapConfig
} from '@/types/emailAccount';

// ============================================================================
// Sanitization Functions
// ============================================================================

/**
 * Sanitizes email input by trimming and converting to lowercase
 */
export function sanitizeEmail(email: string): string {
    return email.trim().toLowerCase();
}

/**
 * Sanitizes general text input to prevent XSS attacks
 */
export function sanitizeTextInput(input: string): string {
    return DOMPurify.sanitize(input.trim(), {
        ALLOWED_TAGS: [],
        ALLOWED_ATTR: []
    });
}

/**
 * Sanitizes display name with basic HTML escaping
 */
export function sanitizeDisplayName(name: string): string {
    return sanitizeTextInput(name).slice(0, 255);
}

/**
 * Sanitizes hostname (removes protocol, special chars)
 */
export function sanitizeHostname(hostname: string): string {
    return hostname
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, '')
        .replace(/[^a-z0-9.-]/g, '');
}

/**
 * Validates port number range
 */
export function validatePort(port: number): boolean {
    return Number.isInteger(port) && port >= 1 && port <= 65535;
}

// ============================================================================
// Validation Functions
// ============================================================================

/**
 * Validates and sanitizes email address
 */
export function validateEmail(email: string): { valid: boolean; email?: string; error?: string } {
    try {
        const sanitized = sanitizeEmail(email);
        const result = emailSchema.safeParse(sanitized);

        if (result.success) {
            return { valid: true, email: result.data };
        }

        return {
            valid: false,
            error: result.error.errors[0]?.message || 'Invalid email address'
        };
    } catch (error) {
        return { valid: false, error: 'Email validation failed' };
    }
}

/**
 * Validates SMTP configuration
 */
export function validateSmtpConfig(config: SmtpConfig): { valid: boolean; error?: string } {
    try {
        const sanitized = {
            ...config,
            host: sanitizeHostname(config.host),
            username: sanitizeTextInput(config.username),
        };

        const result = smtpConfigSchema.safeParse(sanitized);

        if (result.success) {
            return { valid: true };
        }

        return {
            valid: false,
            error: result.error.errors[0]?.message || 'Invalid SMTP configuration'
        };
    } catch (error) {
        return { valid: false, error: 'SMTP validation failed' };
    }
}

/**
 * Validates IMAP configuration
 */
export function validateImapConfig(config: ImapConfig): { valid: boolean; error?: string } {
    try {
        const sanitized = {
            ...config,
            host: sanitizeHostname(config.host),
            username: sanitizeTextInput(config.username),
        };

        const result = imapConfigSchema.safeParse(sanitized);

        if (result.success) {
            return { valid: true };
        }

        return {
            valid: false,
            error: result.error.errors[0]?.message || 'Invalid IMAP configuration'
        };
    } catch (error) {
        return { valid: false, error: 'IMAP validation failed' };
    }
}

/**
 * Validates complete add account form data
 */
export function validateAddAccountForm(
    data: AddAccountFormData
): { valid: boolean; data?: AddAccountFormData; errors?: Record<string, string> } {
    try {
        const sanitized: AddAccountFormData = {
            email: sanitizeEmail(data.email),
            displayName: sanitizeDisplayName(data.displayName),
            provider: data.provider,
            smtp: {
                ...data.smtp,
                host: sanitizeHostname(data.smtp.host),
                username: sanitizeTextInput(data.smtp.username),
            },
            imap: {
                ...data.imap,
                host: sanitizeHostname(data.imap.host),
                username: sanitizeTextInput(data.imap.username),
            },
            dailyLimit: data.dailyLimit,
        };

        const result = addAccountFormSchema.safeParse(sanitized);

        if (result.success) {
            return { valid: true, data: result.data };
        }

        const errors: Record<string, string> = {};
        result.error.errors.forEach((err) => {
            const path = err.path.join('.');
            errors[path] = err.message;
        });

        return { valid: false, errors };
    } catch (error) {
        return {
            valid: false,
            errors: { general: 'Form validation failed' }
        };
    }
}

/**
 * Validates bulk action parameters
 */
export function validateBulkAction(params: {
    action: string;
    accountIds: string[];
    data?: Record<string, unknown>;
}): { valid: boolean; error?: string } {
    try {
        const result = bulkActionSchema.safeParse(params);

        if (result.success) {
            return { valid: true };
        }

        return {
            valid: false,
            error: result.error.errors[0]?.message || 'Invalid bulk action parameters'
        };
    } catch (error) {
        return { valid: false, error: 'Bulk action validation failed' };
    }
}

// ============================================================================
// Rate Limiting (Simple client-side implementation)
// ============================================================================

const rateLimitMap = new Map<string, number[]>();

/**
 * Simple rate limiting check (client-side)
 * @param key - Unique identifier for the action
 * @param maxRequests - Maximum requests allowed
 * @param windowMs - Time window in milliseconds
 */
export function checkRateLimit(
    key: string,
    maxRequests = 10,
    windowMs = 60000
): { allowed: boolean; retryAfter?: number } {
    const now = Date.now();
    const timestamps = rateLimitMap.get(key) || [];

    // Remove old timestamps outside the window
    const validTimestamps = timestamps.filter(t => now - t < windowMs);

    if (validTimestamps.length >= maxRequests) {
        const oldestTimestamp = Math.min(...validTimestamps);
        const retryAfter = Math.ceil((oldestTimestamp + windowMs - now) / 1000);
        return { allowed: false, retryAfter };
    }

    validTimestamps.push(now);
    rateLimitMap.set(key, validTimestamps);

    return { allowed: true };
}

/**
 * Clear rate limit for a specific key
 */
export function clearRateLimit(key: string): void {
    rateLimitMap.delete(key);
}
