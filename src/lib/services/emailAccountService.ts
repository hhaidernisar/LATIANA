import type {
    EmailAccount,
    AddAccountFormData,
    BulkActionData
} from '@/types/emailAccount';

// ============================================================================
// API Response Types
// ============================================================================

interface ApiResponse<T> {
    success: boolean;
    data?: T;
    error?: string;
}

interface TestConnectionResponse {
    success: boolean;
    error?: string;
    smtp?: { success: boolean; error?: string };
    imap?: { success: boolean; error?: string };
}

// ============================================================================
// Retry Logic with Exponential Backoff
// ============================================================================

async function fetchWithRetry<T>(
    fetchFn: () => Promise<Response>,
    maxRetries = 3,
    baseDelay = 1000
): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            const response = await fetchFn();

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            const data = await response.json();
            return data as T;
        } catch (error) {
            lastError = error as Error;

            // Don't retry on client errors (4xx) except 429 (rate limit)
            if (error instanceof Error && error.message.includes('HTTP 4') && !error.message.includes('429')) {
                throw error;
            }

            if (attempt < maxRetries) {
                const delay = baseDelay * Math.pow(2, attempt);
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
    }

    throw lastError || new Error('Request failed after retries');
}

// ============================================================================
// Email Account Service
// ============================================================================

class EmailAccountService {
    private baseUrl = '/api/email-accounts';

    /**
     * Create request headers
     */
    private async createHeaders(): Promise<HeadersInit> {
        return {
            'Content-Type': 'application/json',
        };
    }

    /**
     * Get all email accounts for a workspace
     */
    async getAccounts(workspaceId: string): Promise<EmailAccount[]> {
        return fetchWithRetry<EmailAccount[]>(async () => {
            const headers = await this.createHeaders();
            return fetch(`${this.baseUrl}?workspaceId=${workspaceId}`, { headers });
        });
    }

    /**
     * Get a single email account by ID
     */
    async getAccount(accountId: string): Promise<EmailAccount> {
        return fetchWithRetry<EmailAccount>(async () => {
            const headers = await this.createHeaders();
            return fetch(`${this.baseUrl}/${accountId}`, { headers });
        });
    }

    /**
     * Add a new email account
     */
    async addAccount(
        workspaceId: string,
        data: AddAccountFormData
    ): Promise<ApiResponse<EmailAccount>> {
        return fetchWithRetry<ApiResponse<EmailAccount>>(async () => {
            const headers = await this.createHeaders();
            return fetch(this.baseUrl, {
                method: 'POST',
                headers,
                body: JSON.stringify({ ...data, workspaceId }),
            });
        });
    }

    /**
     * Update an email account
     */
    async updateAccount(
        accountId: string,
        data: Partial<AddAccountFormData>
    ): Promise<ApiResponse<EmailAccount>> {
        return fetchWithRetry<ApiResponse<EmailAccount>>(async () => {
            const headers = await this.createHeaders();
            return fetch(`${this.baseUrl}/${accountId}`, {
                method: 'PATCH',
                headers,
                body: JSON.stringify(data),
            });
        });
    }

    /**
     * Delete an email account
     */
    async deleteAccount(accountId: string): Promise<ApiResponse<void>> {
        return fetchWithRetry<ApiResponse<void>>(async () => {
            const headers = await this.createHeaders();
            return fetch(`${this.baseUrl}/${accountId}`, {
                method: 'DELETE',
                headers,
            });
        });
    }

    /**
     * Test connection for an email account
     */
    async testConnection(accountId: string): Promise<TestConnectionResponse> {
        return fetchWithRetry<TestConnectionResponse>(async () => {
            const headers = await this.createHeaders();
            return fetch(`${this.baseUrl}/test`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ accountId }),
            });
        }, 1); // Only retry once for connection tests
    }

    /**
     * Perform bulk action on multiple accounts
     */
    async bulkAction(
        action: string,
        accountIds: string[],
        data?: BulkActionData
    ): Promise<ApiResponse<void>> {
        return fetchWithRetry<ApiResponse<void>>(async () => {
            const headers = await this.createHeaders();
            return fetch(`${this.baseUrl}/bulk`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ action, accountIds, data }),
            });
        });
    }

    /**
     * Initiate Gmail OAuth flow
     */
    async initiateGmailOAuth(): Promise<{ authUrl: string }> {
        return fetchWithRetry<{ authUrl: string }>(async () => {
            const headers = await this.createHeaders();
            return fetch(`${this.baseUrl}/google`, { headers });
        });
    }

    /**
     * Initiate Outlook OAuth flow
     */
    async initiateOutlookOAuth(): Promise<{ authUrl: string }> {
        return fetchWithRetry<{ authUrl: string }>(async () => {
            const headers = await this.createHeaders();
            return fetch(`${this.baseUrl}/outlook`, { headers });
        });
    }
}

// Export singleton instance
export const emailAccountService = new EmailAccountService();
