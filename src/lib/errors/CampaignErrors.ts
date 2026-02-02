/**
 * Custom Campaign Error Classes
 */

export class CampaignError extends Error {
    public statusCode: number;
    public code: string;

    constructor(message: string, statusCode: number = 500, code: string = 'CAMPAIGN_ERROR') {
        super(message);
        this.name = 'CampaignError';
        this.statusCode = statusCode;
        this.code = code;
    }
}

export class CampaignNotFoundError extends CampaignError {
    constructor(campaignId: string) {
        super(`Campaign not found: ${campaignId}`, 404, 'CAMPAIGN_NOT_FOUND');
        this.name = 'CampaignNotFoundError';
    }
}

export class CampaignForbiddenError extends CampaignError {
    constructor(campaignId: string) {
        super(`Access denied to campaign: ${campaignId}`, 403, 'CAMPAIGN_FORBIDDEN');
        this.name = 'CampaignForbiddenError';
    }
}

export class DailyLimitReachedError extends CampaignError {
    constructor(accountEmail: string, limit: number) {
        super(`Daily limit (${limit}) reached for ${accountEmail}`, 429, 'DAILY_LIMIT_REACHED');
        this.name = 'DailyLimitReachedError';
    }
}

export class NoEmailAccountError extends CampaignError {
    constructor() {
        super('No email account configured for campaign', 400, 'NO_EMAIL_ACCOUNT');
        this.name = 'NoEmailAccountError';
    }
}

export class SettingsNotInitializedError extends CampaignError {
    constructor(campaignId: string) {
        super(`Campaign settings not initialized: ${campaignId}`, 400, 'SETTINGS_NOT_INITIALIZED');
        this.name = 'SettingsNotInitializedError';
    }
}

export class RateLimitError extends CampaignError {
    constructor() {
        super('Too many requests', 429, 'RATE_LIMIT_EXCEEDED');
        this.name = 'RateLimitError';
    }
}

export class ValidationError extends CampaignError {
    public errors: string[];

    constructor(errors: string[]) {
        super(`Validation failed: ${errors.join(', ')}`, 400, 'VALIDATION_ERROR');
        this.name = 'ValidationError';
        this.errors = errors;
    }
}

/**
 * Convert error to API response format
 */
export function toErrorResponse(error: unknown): { error: string; code?: string; details?: string[] } {
    if (error instanceof ValidationError) {
        return { error: error.message, code: error.code, details: error.errors };
    }
    if (error instanceof CampaignError) {
        return { error: error.message, code: error.code };
    }
    // Don't expose internal errors in production
    if (process.env.NODE_ENV === 'production') {
        return { error: 'Internal server error' };
    }
    return { error: error instanceof Error ? error.message : 'Unknown error' };
}

/**
 * Get HTTP status from error
 */
export function getErrorStatus(error: unknown): number {
    if (error instanceof CampaignError) {
        return error.statusCode;
    }
    return 500;
}
