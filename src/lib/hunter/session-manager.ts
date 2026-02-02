/**
 * Session management utilities for Hunter.io Pro
 */

export interface HunterSession {
    id: string;
    workspaceId: string;
    name: string;
    status: 'new' | 'in_progress' | 'paused' | 'completed';
    urls: string[];
    processedUrls: string[];
    failedUrls: string[];
    totalUrls: number;
    processedCount: number;
    failedCount: number;
    emailsFound: number;
    executivesFound: number;
    createdAt: Date;
    updatedAt: Date;
}

/**
 * Calculate session progress percentage
 */
export function calculateProgress(session: HunterSession): number {
    if (session.totalUrls === 0) return 0;
    return Math.round((session.processedCount / session.totalUrls) * 100);
}

/**
 * Calculate estimated time remaining
 */
export function calculateETA(
    processed: number,
    total: number,
    startTime: Date
): string {
    if (processed === 0 || total === 0) return '--';

    const elapsed = Date.now() - startTime.getTime();
    const rate = processed / (elapsed / 1000); // items per second
    const remaining = total - processed;
    const secondsLeft = remaining / rate;

    if (secondsLeft < 60) return `${Math.round(secondsLeft)}s`;
    if (secondsLeft < 3600) return `${Math.round(secondsLeft / 60)}m`;
    return `${Math.round(secondsLeft / 3600)}h ${Math.round((secondsLeft % 3600) / 60)}m`;
}

/**
 * Calculate processing speed (domains per minute)
 */
export function calculateSpeed(
    processed: number,
    startTime: Date
): number {
    if (processed === 0) return 0;

    const elapsed = Date.now() - startTime.getTime();
    const minutes = elapsed / (1000 * 60);
    return Math.round(processed / minutes);
}

/**
 * Get session status badge info
 */
export function getSessionStatusInfo(status: string): {
    color: string;
    icon: string;
    label: string;
} {
    switch (status) {
        case 'completed':
            return { color: 'success', icon: '✅', label: 'Completed' };
        case 'in_progress':
            return { color: 'warning', icon: '🔄', label: 'In Progress' };
        case 'paused':
            return { color: 'info', icon: '⏸️', label: 'Paused' };
        case 'new':
            return { color: 'default', icon: '📁', label: 'New' };
        default:
            return { color: 'default', icon: '❓', label: status };
    }
}

/**
 * Format session name with timestamp
 */
export function generateSessionName(): string {
    const now = new Date();
    const date = now.toLocaleDateString();
    const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `Search ${date} ${time}`;
}

/**
 * Validate session data
 */
export function validateSessionData(data: Partial<HunterSession>): {
    valid: boolean;
    errors: string[];
} {
    const errors: string[] = [];

    if (!data.name || data.name.trim().length === 0) {
        errors.push('Session name is required');
    }

    if (data.urls && !Array.isArray(data.urls)) {
        errors.push('URLs must be an array');
    }

    return {
        valid: errors.length === 0,
        errors
    };
}
