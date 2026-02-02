// import { db } from '@/lib/db'; // Switch to Prisma in future, for now just types

export interface FinderStats {
    totalEmails: number;
    executivesFound: number;
    domainsSearched: number;
    activeKeys: number;
    successRate: number; // stored as 0-100 integer
    totalRequests: number; // to calc success rate
    successfulRequests: number;
}

export interface ActivityLog {
    id: string;
    message: string;
    type: 'info' | 'success' | 'error' | 'warning';
    timestamp: any;
    userId: string;
}

export const EmailFinderService = {
    // Initialize stats if not exists
    async initStats(workspaceId: string) {
        // No-op or TODO: Implement in Postgres
        console.log('EmailFinderService.initStats mocked for workspace:', workspaceId);
    },

    // Listen to stats in real-time
    subscribeToStats(workspaceId: string, callback: (stats: FinderStats) => void) {
        // Mock initial data
        callback({
            totalEmails: 0,
            executivesFound: 0,
            domainsSearched: 0,
            activeKeys: 0,
            successRate: 0,
            totalRequests: 0,
            successfulRequests: 0
        });
        // Return dummy unsubscribe function
        return () => { };
    },

    // Listen to recent activity logs
    subscribeToLogs(workspaceId: string, callback: (logs: ActivityLog[]) => void) {
        callback([]);
        return () => { };
    },

    // Add a log entry
    async logActivity(workspaceId: string, message: string, type: 'info' | 'success' | 'error' | 'warning' = 'info', userId: string) {
        console.log('[EmailFinderActivity]', type, message);
    },

    // Update stats transactionally (fire-and-forget mostly)
    async updateStats(workspaceId: string, updates: Partial<FinderStats>) {
        console.log('[EmailFinderStats] Update:', updates);
    }
};
