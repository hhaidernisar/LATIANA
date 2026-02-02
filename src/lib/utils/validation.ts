/**
 * Validation utilities using Zod schemas
 */

import { z } from 'zod';

// Campaign ID validation
export const campaignIdSchema = z.string().uuid('Invalid campaign ID format');

// Email validation
export const emailSchema = z.string().email('Invalid email format');

// Process campaign request body
export const processCampaignSchema = z.object({
    maxEmailsToSend: z.number().int().min(1).max(100).default(1),
    forceImmediate: z.boolean().default(false)
});

// Create campaign request
export const createCampaignSchema = z.object({
    name: z.string().min(1).max(255),
    description: z.string().max(1000).optional(),
    emailAccountIds: z.array(z.string().uuid()).min(1),
    contactListIds: z.array(z.string().uuid()).min(1)
});

// Update campaign settings
export const campaignSettingsSchema = z.object({
    scheduleStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    scheduleEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    scheduleTimezone: z.string().optional(),
    scheduleDays: z.array(z.number().int().min(0).max(6)).optional(),
    minTimeGap: z.number().int().min(1).max(60).optional(),
    stopOnReply: z.boolean().optional(),
    trackOpens: z.boolean().optional(),
    trackClicks: z.boolean().optional(),
    includeUnsubscribe: z.boolean().optional(),
    naturalTiming: z.boolean().optional()
});

// Sequence schema
export const sequenceSchema = z.object({
    stepNumber: z.number().int().min(1),
    variantLetter: z.string().length(1).default('A'),
    subject: z.string().min(1).max(500),
    body: z.string().min(1),
    waitDays: z.number().int().min(0).max(365).default(1)
});

/**
 * Sanitize string input (remove potential XSS)
 */
export function sanitizeString(input: string): string {
    return input
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#x27;');
}

/**
 * Validate and parse request body
 */
export function validateBody<T>(schema: z.ZodSchema<T>, body: unknown): { success: true; data: T } | { success: false; errors: string[] } {
    const result = schema.safeParse(body);
    if (result.success) {
        return { success: true, data: result.data };
    }
    return {
        success: false,
        errors: (result.error as any).errors.map((e: any) => `${e.path.join('.')}: ${e.message}`)
    };
}

/**
 * Type exports for use in routes
 */
export type ProcessCampaignInput = z.infer<typeof processCampaignSchema>;
export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;
export type CampaignSettingsInput = z.infer<typeof campaignSettingsSchema>;
export type SequenceInput = z.infer<typeof sequenceSchema>;
