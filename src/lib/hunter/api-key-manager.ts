/**
 * API Key management and rotation utilities for Hunter.io Pro
 */

export interface HunterApiKey {
    id: string;
    key: string;
    hasError: boolean;
    markedBadAt?: Date | null;
    requestCount: number;
    successCount: number;
    errorCount: number;
    remaining?: number | null;
    lastUsed?: Date | null;
    addedAt: Date;
}

const ONE_MONTH_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Get next available API key using smart rotation
 */
export function getNextKey(keys: HunterApiKey[], currentIndex: number = 0): {
    key: HunterApiKey | null;
    nextIndex: number;
} {
    // Filter out error keys
    const validKeys = keys.filter(k => !k.hasError);

    if (validKeys.length === 0) {
        // Try all keys anyway if all are marked bad
        if (keys.length > 0) {
            return { key: keys[0], nextIndex: 0 };
        }
        return { key: null, nextIndex: 0 };
    }

    // Rotate to next key
    const nextIndex = (currentIndex + 1) % validKeys.length;
    return { key: validKeys[nextIndex], nextIndex };
}

/**
 * Check if bad keys should be auto-reset (after 30 days)
 */
export function getKeysToReset(keys: HunterApiKey[]): HunterApiKey[] {
    const now = Date.now();

    return keys.filter(key => {
        if (!key.hasError || !key.markedBadAt) return false;

        const markedTime = new Date(key.markedBadAt).getTime();
        return (now - markedTime) >= ONE_MONTH_MS;
    });
}

/**
 * Calculate days until key reset
 */
export function getDaysUntilReset(markedBadAt: Date | null): number | null {
    if (!markedBadAt) return null;

    const resetTime = new Date(markedBadAt).getTime() + ONE_MONTH_MS;
    const daysLeft = Math.max(0, Math.ceil((resetTime - Date.now()) / (24 * 60 * 60 * 1000)));

    return daysLeft;
}

/**
 * Validate Hunter.io API key format
 */
export function validateApiKey(key: string): boolean {
    // Hunter.io keys are typically 40 characters long
    return typeof key === 'string' && key.length >= 20;
}

/**
 * Mask API key for display
 */
export function maskApiKey(key: string): string {
    if (key.length <= 14) return key;
    return `${key.slice(0, 8)}...${key.slice(-6)}`;
}

/**
 * Calculate API key health score
 */
export function calculateKeyHealth(key: HunterApiKey): {
    score: number;
    status: 'excellent' | 'good' | 'fair' | 'poor';
} {
    if (key.hasError) {
        return { score: 0, status: 'poor' };
    }

    if (key.requestCount === 0) {
        return { score: 100, status: 'excellent' };
    }

    const successRate = (key.successCount / key.requestCount) * 100;

    let status: 'excellent' | 'good' | 'fair' | 'poor';
    if (successRate >= 95) status = 'excellent';
    else if (successRate >= 80) status = 'good';
    else if (successRate >= 60) status = 'fair';
    else status = 'poor';

    return { score: Math.round(successRate), status };
}

/**
 * Sort keys by priority (best keys first)
 */
export function sortKeysByPriority(keys: HunterApiKey[]): HunterApiKey[] {
    return [...keys].sort((a, b) => {
        // Prioritize non-error keys
        if (a.hasError && !b.hasError) return 1;
        if (!a.hasError && b.hasError) return -1;

        // Then by success rate
        const aHealth = calculateKeyHealth(a);
        const bHealth = calculateKeyHealth(b);

        if (aHealth.score !== bHealth.score) {
            return bHealth.score - aHealth.score;
        }

        // Then by remaining quota (if available)
        if (a.remaining && b.remaining) {
            return b.remaining - a.remaining;
        }

        // Finally by least recently used
        const aLastUsed = a.lastUsed ? new Date(a.lastUsed).getTime() : 0;
        const bLastUsed = b.lastUsed ? new Date(b.lastUsed).getTime() : 0;

        return aLastUsed - bLastUsed;
    });
}

/**
 * Update key stats after API call
 */
export function updateKeyStats(
    key: HunterApiKey,
    success: boolean,
    remaining?: number
): Partial<HunterApiKey> {
    return {
        requestCount: key.requestCount + 1,
        successCount: key.successCount + (success ? 1 : 0),
        errorCount: key.errorCount + (success ? 0 : 1),
        remaining: remaining !== undefined ? remaining : key.remaining,
        lastUsed: new Date(),
        hasError: !success && key.errorCount >= 2, // Mark as error after 3 consecutive failures
        markedBadAt: (!success && key.errorCount >= 2) ? new Date() : key.markedBadAt
    };
}
