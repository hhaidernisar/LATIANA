// Core Settings Types
export interface ProfileSettings {
    name: string;
    email: string;
    timezone: string;
    avatarUrl?: string;
}

export interface NotificationSettings {
    emailReplies: boolean;
    emailBounces: boolean;
    campaignComplete: boolean;
    warmupReady: boolean;
    weeklyReport: boolean;
    productUpdates: boolean;
}

export interface EmailSettings {
    defaultSignature: string;
    trackingDomain: string;
    unsubscribeText: string;
}

export interface WorkspaceSettings {
    workspaceName: string;
    teamCollaborationEnabled: boolean;
}

export interface SecuritySettings {
    twoFactorEnabled: boolean;
    twoFactorSecret?: string;
    backupCodes?: string[];
    lastPasswordChange?: Date;
}

export interface Settings {
    profile: ProfileSettings;
    notifications: NotificationSettings;
    email: EmailSettings;
    workspace: WorkspaceSettings;
    security: SecuritySettings;
}

// State Management Types
export interface SettingsState {
    settings: Settings;
    originalSettings: Settings;
    isDirty: boolean;
    isSaving: boolean;
    lastSaved?: Date;
    errors: Partial<Record<keyof Settings, string>>;
}

export type SettingsSection = keyof Settings;

export interface SettingsHistory {
    settings: Settings;
    timestamp: Date;
}

// API Types
export interface UpdateSettingsRequest {
    section: SettingsSection;
    data: Partial<Settings[SettingsSection]>;
}

export interface BatchUpdateRequest {
    updates: UpdateSettingsRequest[];
    timestamp: number;
}

export interface SettingsResponse {
    success: boolean;
    data: Settings;
    timestamp: number;
}

export interface ConflictResolution {
    strategy: 'server' | 'client' | 'merge';
    resolvedData: Settings;
}

// Plugin System Types
export interface SettingsPlugin {
    id: string;
    name: string;
    version: string;
    initialize: (context: PluginContext) => void;
    cleanup?: () => void;
}

export interface PluginContext {
    registerTab: (tab: PluginTab) => void;
    registerHook: (hook: PluginHook) => void;
    settings: Settings;
    updateSettings: (section: SettingsSection, data: any) => void;
}

export interface PluginTab {
    id: string;
    label: string;
    icon: React.ComponentType;
    component: React.ComponentType;
    order?: number;
}

export interface PluginHook {
    name: string;
    handler: (...args: any[]) => any;
}

// Feature Flags Types
export interface FeatureFlags {
    enableAdvancedSecurity: boolean;
    enableTeamCollaboration: boolean;
    enableSettingsSearch: boolean;
    enableAutoSave: boolean;
    enableKeyboardShortcuts: boolean;
    enablePlugins: boolean;
}

export interface ABTestVariant {
    id: string;
    name: string;
    weight: number;
    config: Record<string, any>;
}

export interface ABTest {
    id: string;
    name: string;
    variants: ABTestVariant[];
    activeVariant?: string;
}

// Validation Types
export interface ValidationError {
    field: string;
    message: string;
    code: string;
}

export interface ValidationResult {
    valid: boolean;
    errors: ValidationError[];
}

// Auto-save Types
export interface AutoSaveStatus {
    status: 'idle' | 'saving' | 'saved' | 'error';
    lastSaved?: Date;
    error?: string;
}

// Storage Types
export interface StorageMetadata {
    version: number;
    timestamp: number;
    compressed: boolean;
}

export interface StoredSettings {
    data: Settings;
    metadata: StorageMetadata;
}
