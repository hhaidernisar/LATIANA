import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';

interface DashboardStats {
    totalContacts: number;
    activeCampaigns: number;
    totalCampaigns: number;
    emailAccounts: number;
    warmingAccounts: number;
    emailsSentToday: number;
}

interface RecentCampaign {
    id: string;
    name: string;
    status: string;
    totalContacts: number;
    sentCount: number;
    openedCount: number;
    repliedCount: number;
    createdAt: string;
}

interface WarmupAccount {
    email: string;
    progress: number;
    status: string;
}

export interface DashboardData {
    stats: DashboardStats;
    recentCampaigns: RecentCampaign[];
    warmupAccounts: WarmupAccount[];
    performance: {
        openRate: number;
        clickRate: number;
        replyRate: number;
    };
    activityTrend?: any[];
}

export function useDashboardData() {
    const { data: session } = useSession();
    const user = session?.user;
    const [data, setData] = useState<DashboardData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);

    const fetchData = async () => {
        if (!user) return;

        try {
            setLoading(true);
            const response = await fetch('/api/dashboard');

            if (!response.ok) {
                throw new Error('Failed to fetch dashboard data');
            }

            const result = await response.json();

            if (result.success) {
                setData(result.data);
                setError(null);
            } else {
                throw new Error(result.error || 'Failed to fetch dashboard data');
            }
        } catch (err: any) {
            console.error('Error fetching dashboard:', err);
            setError(new Error(err?.message || 'Failed to fetch dashboard data'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
        // Setup polling every 2 minutes
        const interval = setInterval(fetchData, 120000);
        return () => clearInterval(interval);
    }, [user]);

    return { data, loading, error, refetch: fetchData };
}
