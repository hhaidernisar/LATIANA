import { NextRequest } from 'next/server';
import { prisma } from '@/lib/db';

/**
 * Security audit log levels
 */
export enum AuditLevel {
    INFO = 'info',
    WARNING = 'warning',
    CRITICAL = 'critical',
}

/**
 * Security audit event types
 */
export enum AuditEventType {
    // Authentication events
    LOGIN_SUCCESS = 'login_success',
    LOGIN_FAILED = 'login_failed',
    LOGOUT = 'logout',

    // Resource access
    UNAUTHORIZED_ACCESS = 'unauthorized_access',
    FORBIDDEN_ACCESS = 'forbidden_access',

    // Data operations
    CAMPAIGN_CREATED = 'campaign_created',
    CAMPAIGN_DELETED = 'campaign_deleted',
    CONTACT_IMPORTED = 'contact_imported',
    CONTACT_DELETED = 'contact_deleted',
    EMAIL_ACCOUNT_CREATED = 'email_account_created',
    EMAIL_ACCOUNT_DELETED = 'email_account_deleted',
    EMAIL_ACCOUNT_UPDATED = 'email_account_updated',

    // Security events
    RATE_LIMIT_EXCEEDED = 'rate_limit_exceeded',
    SUSPICIOUS_ACTIVITY = 'suspicious_activity',
    PASSWORD_CHANGED = 'password_changed',
    MFA_ENABLED = 'mfa_enabled',
    MFA_DISABLED = 'mfa_disabled',
}

/**
 * Audit log entry interface
 */
interface AuditLogEntry {
    level: AuditLevel;
    eventType: AuditEventType;
    userId?: string;
    workspaceId?: string;
    ipAddress: string;
    userAgent: string;
    resourceType?: string;
    resourceId?: string;
    details?: Record<string, any>;
    timestamp: Date;
}

/**
 * Get client IP address from request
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
 * Get user agent from request
 */
function getUserAgent(request: NextRequest): string {
    return request.headers.get('user-agent') || 'unknown';
}

/**
 * Log security audit event
 */
export async function logAuditEvent(
    request: NextRequest,
    event: {
        level: AuditLevel;
        eventType: AuditEventType;
        userId?: string;
        workspaceId?: string;
        resourceType?: string;
        resourceId?: string;
        details?: Record<string, any>;
    }
): Promise<void> {
    try {
        const entry: AuditLogEntry = {
            level: event.level,
            eventType: event.eventType,
            userId: event.userId,
            workspaceId: event.workspaceId,
            ipAddress: getClientIP(request),
            userAgent: getUserAgent(request),
            resourceType: event.resourceType,
            resourceId: event.resourceId,
            details: event.details,
            timestamp: new Date(),
        };

        // Log to database (create SecurityAuditLog table in Prisma schema)
        // For now, log to console in production you'd store in DB
        console.log('[AUDIT]', JSON.stringify(entry, null, 2));

        // In production, uncomment this:
        // await prisma.securityAuditLog.create({
        //   data: entry
        // });

        // For critical events, you might also want to:
        // - Send alerts to admin
        // - Trigger security webhooks
        // - Update security metrics
        if (event.level === AuditLevel.CRITICAL) {
            console.error('[CRITICAL SECURITY EVENT]', entry);
            // TODO: Send alert to security team
        }
    } catch (error) {
        // Never throw - logging should not break the application
        console.error('Failed to log audit event:', error);
    }
}

/**
 * Log unauthorized access attempt
 */
export async function logUnauthorizedAccess(
    request: NextRequest,
    userId?: string,
    resourceType?: string,
    resourceId?: string
): Promise<void> {
    await logAuditEvent(request, {
        level: AuditLevel.WARNING,
        eventType: AuditEventType.UNAUTHORIZED_ACCESS,
        userId,
        resourceType,
        resourceId,
        details: {
            path: request.nextUrl.pathname,
            method: request.method,
        },
    });
}

/**
 * Log forbidden access attempt (authenticated but not authorized)
 */
export async function logForbiddenAccess(
    request: NextRequest,
    userId: string,
    workspaceId: string,
    resourceType: string,
    resourceId: string
): Promise<void> {
    await logAuditEvent(request, {
        level: AuditLevel.WARNING,
        eventType: AuditEventType.FORBIDDEN_ACCESS,
        userId,
        workspaceId,
        resourceType,
        resourceId,
        details: {
            path: request.nextUrl.pathname,
            method: request.method,
            attemptedWorkspace: 'attempted to access resource from different workspace',
        },
    });
}

/**
 * Log rate limit exceeded
 */
export async function logRateLimitExceeded(
    request: NextRequest,
    userId?: string
): Promise<void> {
    await logAuditEvent(request, {
        level: AuditLevel.WARNING,
        eventType: AuditEventType.RATE_LIMIT_EXCEEDED,
        userId,
        details: {
            path: request.nextUrl.pathname,
            method: request.method,
        },
    });
}

/**
 * Log resource creation
 */
export async function logResourceCreated(
    request: NextRequest,
    userId: string,
    workspaceId: string,
    resourceType: string,
    resourceId: string,
    details?: Record<string, any>
): Promise<void> {
    await logAuditEvent(request, {
        level: AuditLevel.INFO,
        eventType: `${resourceType}_created` as AuditEventType,
        userId,
        workspaceId,
        resourceType,
        resourceId,
        details,
    });
}

/**
 * Log resource deletion
 */
export async function logResourceDeleted(
    request: NextRequest,
    userId: string,
    workspaceId: string,
    resourceType: string,
    resourceId: string,
    details?: Record<string, any>
): Promise<void> {
    await logAuditEvent(request, {
        level: AuditLevel.WARNING,
        eventType: `${resourceType}_deleted` as AuditEventType,
        userId,
        workspaceId,
        resourceType,
        resourceId,
        details,
    });
}

/**
 * Log resource update
 */
export async function logResourceUpdated(
    request: NextRequest,
    userId: string,
    workspaceId: string,
    resourceType: string,
    resourceId: string,
    details?: Record<string, any>
): Promise<void> {
    await logAuditEvent(request, {
        level: AuditLevel.INFO,
        eventType: `${resourceType}_updated` as AuditEventType,
        userId,
        workspaceId,
        resourceType,
        resourceId,
        details,
    });
}

/**
 * Detect and log suspicious activity patterns
 */
export async function detectSuspiciousActivity(
    request: NextRequest,
    userId: string,
    activity: {
        type: string;
        threshold: number;
        current: number;
    }
): Promise<void> {
    if (activity.current >= activity.threshold) {
        await logAuditEvent(request, {
            level: AuditLevel.CRITICAL,
            eventType: AuditEventType.SUSPICIOUS_ACTIVITY,
            userId,
            details: {
                activityType: activity.type,
                threshold: activity.threshold,
                currentValue: activity.current,
                path: request.nextUrl.pathname,
            },
        });
    }
}
