// Core TypeScript Types for Email Outreach Platform

// User Types
export interface User {
    id: string;
    email: string;
    name: string | null;
    displayName: string | null;
    photoURL: string | null;
    createdAt: Date;
    updatedAt: Date;
}

// Workspace Types
export interface Workspace {
    id: string;
    name: string;
    ownerId: string;
    createdAt: Date;
    updatedAt: Date;
}

export interface WorkspaceMember {
    id: string;
    workspaceId: string;
    userId: string;
    role: 'owner' | 'admin' | 'member' | 'viewer';
    createdAt: Date;
}

// Email Account Types
export type EmailProvider = 'gmail' | 'outlook' | 'custom';

export interface EmailAccountSmtp {
    host: string;
    port: number;
    secure: boolean;
    username: string;
    password: string; // Encrypted
}

export interface EmailAccountImap {
    host: string;
    port: number;
    secure: boolean;
    username: string;
    password: string; // Encrypted
}

export interface EmailAccount {
    id: string;
    workspaceId: string;
    email: string;
    displayName: string;
    provider: EmailProvider;
    smtp: EmailAccountSmtp;
    imap: EmailAccountImap;
    dailyLimit: number;
    sentToday: number;
    isActive: boolean;
    signature?: string;
    isWarming: boolean;
    warmupDayCount: number;
    warmingEmailsSent?: number; // Total warmup emails sent
    healthScore?: string; // 'new' | 'average' | 'good'
    lastConnectionTest: Date | null;
    connectionStatus: 'connected' | 'error' | 'unknown';
    requiresReconnect?: boolean;
    createdAt: Date;
    updatedAt: Date;
}

export interface WarmupConfig {
    id: string;
    emailAccountId: string;
    enabled: boolean;
    targetVolume: number;
    currentVolume: number;
    scheduleStart: string; // HH:MM
    scheduleEnd: string; // HH:MM
    timezone: string;
    createdAt: Date;
    updatedAt: Date;
}

// Contact Types
export interface Contact {
    id: string;
    workspaceId: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    company: string | null;
    jobTitle: string | null;
    phone: string | null;
    linkedinUrl: string | null;
    website: string | null;
    customFields: Record<string, string>;
    tags: string[];
    status: 'active' | 'unsubscribed' | 'bounced';
    source: string | null;
    createdAt: Date;
    updatedAt: Date;
}

export interface ContactList {
    id: string;
    workspaceId: string;
    name: string;
    description: string | null;
    contactCount: number;
    createdAt: Date;
    updatedAt: Date;
}

// Campaign Types
export type CampaignStatus = 'draft' | 'active' | 'paused' | 'completed' | 'error' | 'evergreen';

export interface Campaign {
    id: string;
    workspaceId: string;
    name: string;
    status: CampaignStatus;
    contactListIds: string[];
    emailAccountIds: string[];
    scheduleTimezone: string;
    scheduleStart: string; // HH:MM
    scheduleEnd: string; // HH:MM
    scheduleDays: number[]; // 0-6 (Sunday-Saturday)
    dailyLimit: number | null;
    stopOnReply: boolean;
    stopOnBounce: boolean;
    trackOpens: boolean;
    trackClicks: boolean;
    totalContacts: number;
    sentCount: number;
    openCount: number;
    clickCount: number;
    replyCount: number;
    bounceCount: number;
    opportunityCount?: number;
    nodes?: any[];
    edges?: any[];
    emailAccounts?: any[];
    createdAt: Date;
    updatedAt: Date;
}

export interface CampaignStep {
    id: string;
    campaignId: string;
    stepNumber: number;
    subject: string;
    subjectVariantB: string | null; // For A/B testing
    body: string;
    bodyVariantB: string | null; // For A/B testing
    delayDays: number;
    delayHours: number;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
}

export interface CampaignContact {
    id: string;
    campaignId: string;
    contactId: string;
    status: 'pending' | 'in_progress' | 'completed' | 'replied' | 'bounced' | 'unsubscribed' | 'active'; // Added active
    currentNodeId?: string | null;
    currentStep: number;
    nextSendAt: Date | null;
    lastSentAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
}

// Email Types
export type EmailStatus = 'queued' | 'sending' | 'sent' | 'delivered' | 'bounced' | 'failed';
export type EmailDirection = 'outbound' | 'inbound';
export type SentimentType = 'INTERESTED' | 'MEETING_BOOKED' | 'NOT_INTERESTED' | 'OUT_OF_OFFICE' | 'NEUTRAL';

export interface UserAccount {
    id: string;
    email: string;
    name?: string;
    photoURL?: string;
    accessToken?: string;
    signature?: string;
}

export interface Lead {
    email: string;
    firstName: string;
    company: string;
    role: string;
    campaign: string;
    status: string;
    value: number;
}

export interface Email {
    id: string;
    workspaceId: string;
    campaignId: string | null;
    campaignStepId: string | null;
    emailAccountId: string;
    contactId: string | null;
    direction: EmailDirection;
    messageId: string | null;
    inReplyTo: string | null;
    subject: string;
    body: string;
    bodyHtml: string | null;
    status: EmailStatus;
    sentAt: Date | null;
    receivedAt: Date | null;
    errorMessage: string | null;
    variant: 'A' | 'B' | null; // For A/B testing
    createdAt: Date;
    updatedAt: Date;
    sentiment?: SentimentType;
    from?: { name: string; email: string };
    to?: string[];
    threadId?: string;
    labels?: string[];
    htmlBody?: string;
    attachments?: any[];
    accountId?: string;
    date?: Date;
    snippet?: string;
    isRead?: boolean;
}

export interface EmailEvent {
    id: string;
    emailId: string;
    type: 'open' | 'click' | 'reply' | 'bounce' | 'unsubscribe';
    metadata: Record<string, unknown>;
    ipAddress: string | null;
    userAgent: string | null;
    createdAt: Date;
}

// Template Types
export interface Template {
    id: string;
    workspaceId: string;
    name: string;
    subject: string;
    body: string;
    category: string | null;
    isShared: boolean;
    usageCount: number;
    createdBy: string;
    createdAt: Date;
    updatedAt: Date;
}

// Activity Log Types
export interface ActivityLog {
    id: string;
    workspaceId: string;
    userId: string;
    action: string;
    entityType: string;
    entityId: string;
    metadata: Record<string, unknown>;
    createdAt: Date;
}

// API Response Types
export interface ApiResponse<T> {
    success: boolean;
    data?: T;
    error?: string;
    message?: string;
}

export interface PaginatedResponse<T> {
    success: boolean;
    data: T[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
}

// Dashboard Stats
export interface DashboardStats {
    totalContacts: number;
    totalCampaigns: number;
    activeCampaigns: number;
    emailsSentToday: number;
    emailsSentThisWeek: number;
    averageOpenRate: number;
    averageReplyRate: number;
    emailAccountsCount: number;
    warmingAccountsCount: number;
}

// Chart Data Types
export interface ChartDataPoint {
    date: string;
    sent: number;
    opened: number;
    clicked: number;
    replied: number;
    bounced: number;
}
