import { z } from 'zod';

// ============================================================================
// Type Definitions
// ============================================================================

export interface EmailAccount {
    id: string;
    email: string;
    displayName: string;
    provider: 'gmail' | 'outlook' | 'custom';
    authType: 'oauth' | 'password';
    dailyLimit: number;
    sentToday: number;
    isActive: boolean;
    isWarming: boolean;
    warmupDayCount: number;
    warmingEmailsSent: number;
    warmupMaxDaily: number;
    healthScore: number;
    connectionStatus: 'connected' | 'error' | 'pending';
    lastConnectionTest?: string;
    requiresReconnect?: boolean;
    createdAt: string;
}

export interface SmtpConfig {
    host: string;
    port: number;
    secure: boolean;
    username: string;
    password: string;
}

export interface ImapConfig {
    host: string;
    port: number;
    secure: boolean;
    username: string;
    password: string;
}

export interface AddAccountFormData {
    email: string;
    displayName: string;
    provider: 'gmail' | 'outlook' | 'custom';
    smtp: SmtpConfig;
    imap: ImapConfig;
    dailyLimit: number;
}

export interface BulkActionData {
    warmupMaxDaily?: number;
    isActive?: boolean;
    dailyLimit?: number;
}

export type ProviderType = 'gmail' | 'outlook' | 'custom';

export interface ProviderPreset {
    smtp: Omit<SmtpConfig, 'username' | 'password'>;
    imap: Omit<ImapConfig, 'username' | 'password'>;
}

// ============================================================================
// Validation Schemas (Zod)
// ============================================================================

export const emailSchema = z.string().email('Invalid email address').min(5).max(255);

export const smtpConfigSchema = z.object({
    host: z.string().min(1, 'SMTP host is required').max(255),
    port: z.number().int().min(1).max(65535),
    secure: z.boolean(),
    username: z.string().min(1).max(255),
    password: z.string().min(1, 'Password is required').max(1000),
});

export const imapConfigSchema = z.object({
    host: z.string().min(1, 'IMAP host is required').max(255),
    port: z.number().int().min(1).max(65535),
    secure: z.boolean(),
    username: z.string().min(1).max(255),
    password: z.string().min(1, 'Password is required').max(1000),
});

export const addAccountFormSchema = z.object({
    email: emailSchema,
    displayName: z.string().min(1, 'Display name is required').max(255),
    provider: z.enum(['gmail', 'outlook', 'custom']),
    smtp: smtpConfigSchema,
    imap: imapConfigSchema,
    dailyLimit: z.number().int().min(1).max(10000),
});

export const bulkActionSchema = z.object({
    action: z.enum(['delete', 'activate', 'deactivate', 'update_warming', 'update_limit']),
    accountIds: z.array(z.string()).min(1, 'At least one account must be selected'),
    data: z.object({
        warmupMaxDaily: z.number().int().min(1).max(50).optional(),
        isActive: z.boolean().optional(),
        dailyLimit: z.number().int().min(1).max(10000).optional(),
    }).optional(),
});

// ============================================================================
// Constants
// ============================================================================

export const PROVIDER_PRESETS: Record<ProviderType, ProviderPreset> = {
    gmail: {
        smtp: { host: 'smtp.gmail.com', port: 587, secure: false },
        imap: { host: 'imap.gmail.com', port: 993, secure: true },
    },
    outlook: {
        smtp: { host: 'smtp.office365.com', port: 587, secure: false },
        imap: { host: 'outlook.office365.com', port: 993, secure: true },
    },
    custom: {
        smtp: { host: '', port: 587, secure: false },
        imap: { host: '', port: 993, secure: true },
    },
};

export const HEALTH_SCORE_THRESHOLDS = {
    excellent: 90,
    good: 70,
    average: 50,
    poor: 30,
    new: 100,
} as const;

export const DEFAULT_DAILY_LIMIT = 50;
export const DEFAULT_WARMING_MAX_DAILY = 20;
export const REFETCH_INTERVAL = 15000; // 15 seconds
