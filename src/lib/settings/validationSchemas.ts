import { z } from 'zod';

// Utility validators
const urlSchema = z.string().regex(
    /^(?:(?:https?):\/\/)?(?:[\w-]+\.)+[a-z]{2,}(?:\/.*)?$/i,
    'Invalid URL format'
).optional().or(z.literal(''));

const domainSchema = z.string().regex(
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/i,
    'Invalid domain format'
).optional().or(z.literal(''));

const timezoneSchema = z.string().refine(
    (tz) => {
        try {
            Intl.DateTimeFormat(undefined, { timeZone: tz });
            return true;
        } catch {
            return false;
        }
    },
    'Invalid timezone'
);

// Profile Settings Schema
export const profileSettingsSchema = z.object({
    name: z.string()
        .min(1, 'Name is required')
        .max(100, 'Name must be less than 100 characters')
        .regex(/^[a-zA-Z\s'-]+$/, 'Name contains invalid characters'),
    email: z.string()
        .email('Invalid email address')
        .toLowerCase(),
    timezone: timezoneSchema,
    avatarUrl: urlSchema,
});

// Notification Settings Schema
export const notificationSettingsSchema = z.object({
    emailReplies: z.boolean(),
    emailBounces: z.boolean(),
    campaignComplete: z.boolean(),
    warmupReady: z.boolean(),
    weeklyReport: z.boolean(),
    productUpdates: z.boolean(),
});

// Email Settings Schema
export const emailSettingsSchema = z.object({
    defaultSignature: z.string()
        .max(1000, 'Signature must be less than 1000 characters')
        .transform(sanitizeHtml),
    trackingDomain: domainSchema,
    unsubscribeText: z.string()
        .min(1, 'Unsubscribe text is required')
        .max(200, 'Unsubscribe text must be less than 200 characters')
        .transform(sanitizeText),
});

// Workspace Settings Schema
export const workspaceSettingsSchema = z.object({
    workspaceName: z.string()
        .min(1, 'Workspace name is required')
        .max(100, 'Workspace name must be less than 100 characters')
        .transform(sanitizeText),
    teamCollaborationEnabled: z.boolean(),
});

// Security Settings Schema
export const securitySettingsSchema = z.object({
    twoFactorEnabled: z.boolean(),
    twoFactorSecret: z.string().optional(),
    backupCodes: z.array(z.string()).optional(),
    lastPasswordChange: z.date().optional(),
});

// Password Schema
export const passwordSchema = z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string()
        .min(8, 'Password must be at least 8 characters')
        .max(128, 'Password must be less than 128 characters')
        .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
        .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
        .regex(/[0-9]/, 'Password must contain at least one number')
        .regex(/[^a-zA-Z0-9]/, 'Password must contain at least one special character'),
    confirmPassword: z.string(),
}).refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
});

// Combined Settings Schema
export const settingsSchema = z.object({
    profile: profileSettingsSchema,
    notifications: notificationSettingsSchema,
    email: emailSettingsSchema,
    workspace: workspaceSettingsSchema,
    security: securitySettingsSchema,
});

// Sanitization utilities
export function sanitizeText(text: string): string {
    return text
        .replace(/[<>]/g, '') // Remove potential HTML tags
        .replace(/javascript:/gi, '') // Remove javascript: protocol
        .replace(/on\w+=/gi, '') // Remove event handlers
        .trim();
}

export function sanitizeHtml(html: string): string {
    // Basic HTML sanitization - in production use DOMPurify
    return html
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '')
        .replace(/on\w+\s*=\s*["'][^"']*["']/gi, '')
        .replace(/javascript:/gi, '')
        .trim();
}

export function sanitizeDomain(domain: string): string {
    return domain
        .toLowerCase()
        .replace(/[^a-z0-9.-]/g, '')
        .replace(/^https?:\/\//, '')
        .replace(/\/$/, '')
        .trim();
}

// Validation helper functions
export function validateSection<T>(
    section: string,
    data: unknown,
    schema: z.ZodSchema<T>
): { valid: boolean; data?: T; errors?: z.ZodError } {
    try {
        const validated = schema.parse(data);
        return { valid: true, data: validated };
    } catch (error) {
        if (error instanceof z.ZodError) {
            return { valid: false, errors: error };
        }
        throw error;
    }
}

// Field-level validation
export function validateField(
    section: keyof typeof settingsSchema.shape,
    field: string,
    value: unknown
): { valid: boolean; error?: string } {
    try {
        const sectionSchema = settingsSchema.shape[section];
        const fieldSchema = (sectionSchema as any).shape[field];

        if (!fieldSchema) {
            return { valid: true };
        }

        fieldSchema.parse(value);
        return { valid: true };
    } catch (error) {
        if (error instanceof z.ZodError) {
            return { valid: false, error: (error as any).errors?.[0]?.message || 'Validation error' };
        }
        return { valid: false, error: 'Validation failed' };
    }
}

// Check password strength
export interface PasswordStrength {
    score: number; // 0-4
    feedback: string[];
    crackTime: string;
}

export function checkPasswordStrength(password: string): PasswordStrength {
    let score = 0;
    const feedback: string[] = [];

    if (password.length >= 12) score++;
    if (password.length >= 16) score++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^a-zA-Z0-9]/.test(password)) score++;

    // Feedback
    if (password.length < 8) feedback.push('Use at least 8 characters');
    if (!/[a-z]/.test(password)) feedback.push('Add lowercase letters');
    if (!/[A-Z]/.test(password)) feedback.push('Add uppercase letters');
    if (!/[0-9]/.test(password)) feedback.push('Add numbers');
    if (!/[^a-zA-Z0-9]/.test(password)) feedback.push('Add special characters');
    if (password.length < 12) feedback.push('Consider using 12+ characters for better security');

    // Estimate crack time
    const entropy = password.length * Math.log2(
        (/[a-z]/.test(password) ? 26 : 0) +
        (/[A-Z]/.test(password) ? 26 : 0) +
        (/[0-9]/.test(password) ? 10 : 0) +
        (/[^a-zA-Z0-9]/.test(password) ? 32 : 0)
    );

    const crackTime = entropy < 28 ? 'instantly' :
        entropy < 36 ? 'minutes' :
            entropy < 60 ? 'days' :
                entropy < 128 ? 'years' : 'centuries';

    return {
        score: Math.min(4, score),
        feedback: feedback.slice(0, 3),
        crackTime,
    };
}
