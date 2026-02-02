import { Settings, StoredSettings, StorageMetadata } from './types';

const STORAGE_KEY = 'email_app_settings';
const VERSION = 1;
const COMPRESSION_THRESHOLD = 5120; // 5KB - larger threshold since we're not using compression

export class SettingsStore {
    private storageQuota = 5 * 1024 * 1024; // 5MB default quota

    /**
     * Save settings to localStorage
     */
    async save(settings: Settings): Promise<void> {
        try {
            const metadata: StorageMetadata = {
                version: VERSION,
                timestamp: Date.now(),
                compressed: false,
            };

            const stored: StoredSettings = {
                data: settings,
                metadata,
            };

            // Check quota
            const storageSize = JSON.stringify(stored).length;
            if (storageSize > this.storageQuota) {
                throw new Error('Storage quota exceeded');
            }

            localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
        } catch (error) {
            console.error('Failed to save settings to localStorage:', error);
            throw new Error('Failed to save settings locally');
        }
    }

    /**
     * Load settings from localStorage
     */
    async load(): Promise<Settings | null> {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (!stored) return null;

            const parsed: StoredSettings = JSON.parse(stored);

            // Handle version migration if needed
            if (parsed.metadata.version !== VERSION) {
                return this.migrate(parsed);
            }

            return parsed.data;
        } catch (error) {
            console.error('Failed to load settings from localStorage:', error);
            return null;
        }
    }

    /**
     * Clear all settings from localStorage
     */
    clear(): void {
        localStorage.removeItem(STORAGE_KEY);
    }

    /**
     * Get storage usage statistics
     */
    getStorageStats(): { used: number; total: number; percentage: number } {
        const stored = localStorage.getItem(STORAGE_KEY);
        const used = stored ? new Blob([stored]).size : 0;
        const total = this.storageQuota;
        const percentage = (used / total) * 100;

        return { used, total, percentage };
    }

    /**
     * Migrate settings from old version to new
     */
    private migrate(stored: StoredSettings): Settings {
        // Add migration logic here when version changes
        console.warn('Settings migration not implemented for version', stored.metadata.version);
        return stored.data;
    }

    /**
     * Save a specific section
     */
    async saveSection<K extends keyof Settings>(
        section: K,
        data: Settings[K]
    ): Promise<void> {
        const current = await this.load();
        if (!current) {
            throw new Error('No settings found to update');
        }

        const updated: Settings = {
            ...current,
            [section]: data,
        };

        await this.save(updated);
    }

    /**
     * Load a specific section
     */
    async loadSection<K extends keyof Settings>(
        section: K
    ): Promise<Settings[K] | null> {
        const settings = await this.load();
        return settings ? settings[section] : null;
    }

    /**
     * Check if settings exist in storage
     */
    hasSettings(): boolean {
        return localStorage.getItem(STORAGE_KEY) !== null;
    }

    /**
     * Get last sync timestamp
     */
    getLastSyncTime(): number | null {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (!stored) return null;

            const parsed: StoredSettings = JSON.parse(stored);
            return parsed.metadata.timestamp;
        } catch {
            return null;
        }
    }
}

// Singleton instance
export const settingsStore = new SettingsStore();
