import {
    Settings,
    SettingsSection,
    UpdateSettingsRequest,
    BatchUpdateRequest,
    SettingsResponse,
    ConflictResolution,
} from './types';

interface QueuedUpdate {
    request: UpdateSettingsRequest;
    resolve: (value: any) => void;
    reject: (reason: any) => void;
}

export class SettingsApi {
    private baseUrl = '/api/settings';
    private updateQueue: QueuedUpdate[] = [];
    private batchTimeout: NodeJS.Timeout | null = null;
    private readonly BATCH_DELAY = 500; // ms

    /**
     * Fetch all settings from server
     */
    async fetchSettings(): Promise<Settings> {
        try {
            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
            };

            const response = await fetch(this.baseUrl, {
                method: 'GET',
                headers,
            });

            if (!response.ok) {
                throw new Error(`Failed to fetch settings: ${response.statusText}`);
            }

            const data: SettingsResponse = await response.json();
            return data.data;
        } catch (error) {
            console.error('Settings fetch error:', error);
            throw error;
        }
    }

    /**
     * Update a specific settings section
     */
    async updateSection<K extends SettingsSection>(
        section: K,
        data: Partial<Settings[K]>,
        options: { batch?: boolean } = {}
    ): Promise<Settings> {
        const request: UpdateSettingsRequest = { section, data };

        if (options.batch) {
            return this.queueUpdate(request);
        }

        return this.executeUpdate(request);
    }

    /**
     * Queue update for batching
     */
    private queueUpdate(request: UpdateSettingsRequest): Promise<Settings> {
        return new Promise((resolve, reject) => {
            this.updateQueue.push({ request, resolve, reject });

            // Clear existing timeout
            if (this.batchTimeout) {
                clearTimeout(this.batchTimeout);
            }

            // Set new timeout to process batch
            this.batchTimeout = setTimeout(() => {
                this.processBatch();
            }, this.BATCH_DELAY);
        });
    }

    /**
     * Process queued updates as a batch
     */
    private async processBatch(): Promise<void> {
        if (this.updateQueue.length === 0) return;

        const batch = [...this.updateQueue];
        this.updateQueue = [];

        const batchRequest: BatchUpdateRequest = {
            updates: batch.map((item) => item.request),
            timestamp: Date.now(),
        };

        try {
            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
            };

            const response = await fetch(`${this.baseUrl}/batch`, {
                method: 'PUT',
                headers,
                body: JSON.stringify(batchRequest),
            });

            if (!response.ok) {
                throw new Error(`Batch update failed: ${response.statusText}`);
            }

            const data: SettingsResponse = await response.json();

            // Resolve all queued promises
            batch.forEach((item) => item.resolve(data.data));
        } catch (error) {
            console.error('Batch update error:', error);
            // Reject all queued promises
            batch.forEach((item) => item.reject(error));
        }
    }

    /**
     * Execute single update immediately
     */
    private async executeUpdate(request: UpdateSettingsRequest): Promise<Settings> {
        try {
            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
            };

            const response = await fetch(`${this.baseUrl}/${request.section}`, {
                method: 'PUT',
                headers,
                body: JSON.stringify({ data: request.data }),
            });

            if (!response.ok) {
                if (response.status === 409) {
                    // Conflict detected
                    const conflict = await response.json();
                    return this.resolveConflict(conflict);
                }
                throw new Error(`Update failed: ${response.statusText}`);
            }

            const data: SettingsResponse = await response.json();
            return data.data;
        } catch (error) {
            console.error('Settings update error:', error);
            throw error;
        }
    }

    /**
     * Resolve conflicts between local and server settings
     */
    private async resolveConflict(conflict: any): Promise<Settings> {
        // Default strategy: server wins
        // In production, you might want to show a UI to let user choose
        const resolution: ConflictResolution = {
            strategy: 'server',
            resolvedData: conflict.serverData,
        };

        return resolution.resolvedData;
    }

    /**
     * Save entire settings object
     */
    async saveAll(settings: Settings): Promise<Settings> {
        try {
            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
            };

            const response = await fetch(this.baseUrl, {
                method: 'PUT',
                headers,
                body: JSON.stringify({ settings }),
            });

            if (!response.ok) {
                throw new Error(`Save failed: ${response.statusText}`);
            }

            const data: SettingsResponse = await response.json();
            return data.data;
        } catch (error) {
            console.error('Settings save error:', error);
            throw error;
        }
    }

    /**
     * Generate 2FA secret
     */
    async generate2FASecret(): Promise<{ secret: string; qrCode: string; backupCodes: string[] }> {
        try {
            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
            };

            const response = await fetch(`${this.baseUrl}/2fa/generate`, {
                method: 'POST',
                headers,
            });

            if (!response.ok) {
                throw new Error(`2FA generation failed: ${response.statusText}`);
            }

            return response.json();
        } catch (error) {
            console.error('2FA generation error:', error);
            throw error;
        }
    }

    /**
     * Verify 2FA code
     */
    async verify2FACode(code: string, secret: string): Promise<boolean> {
        try {
            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
            };

            const response = await fetch(`${this.baseUrl}/2fa/verify`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ code, secret }),
            });

            if (!response.ok) {
                return false;
            }

            const data = await response.json();
            return data.valid;
        } catch (error) {
            console.error('2FA verification error:', error);
            return false;
        }
    }

    /**
     * Enable/disable 2FA
     */
    async toggle2FA(enabled: boolean, secret?: string): Promise<Settings> {
        return this.updateSection('security', {
            twoFactorEnabled: enabled,
            twoFactorSecret: secret,
        });
    }

    /**
     * Retry failed request with exponential backoff
     */
    async retryRequest<T>(
        fn: () => Promise<T>,
        maxRetries = 3,
        delay = 1000
    ): Promise<T> {
        let lastError: any;

        for (let i = 0; i < maxRetries; i++) {
            try {
                return await fn();
            } catch (error) {
                lastError = error;
                if (i < maxRetries - 1) {
                    await new Promise((resolve) => setTimeout(resolve, delay * Math.pow(2, i)));
                }
            }
        }

        throw lastError;
    }
}

// Singleton instance
export const settingsApi = new SettingsApi();
