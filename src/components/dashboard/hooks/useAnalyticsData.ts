import { useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';

interface AnalyticsOverview {
    totalSent: number;
    openRate: number;
    clickRate: number;
    replyRate: number;
    bounceRate: number;
    totalCampaigns: number;
    activeCampaigns: number;
    totalReplies: number;
}

interface CampaignPerformanceItem {
    name: string;
    openRate: number;
    replyRate: number;
    sentCount: number;
}

interface EmailTrendItem {
    date: string;
    sent: number;
    opened: number;
    replied: number;
}

export interface AnalyticsData {
    overview: AnalyticsOverview;
    campaignPerformance: CampaignPerformanceItem[];
    emailTrend: EmailTrendItem[];
}

export function useAnalyticsData(timeRange: string = '7d') {
    const { data: session } = useSession();
    const user = session?.user;
    const [data, setData] = useState<AnalyticsData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);

    const fetchData = async () => {
        if (!user) return;

        try {
            setLoading(true);
            const response = await fetch(`/api/analytics/dashboard?range=${timeRange}`);

            if (!response.ok) {
                throw new Error('Failed to fetch analytics data');
            }

            const result = await response.json();

            if (result.success) {
                setData(result.data);
                setError(null);
            } else {
                if (result.data) {
                    setData(result.data);
                } else {
                    setData(result.data || result);
                }
            }
        } catch (err: any) {
            console.error('Error fetching analytics:', err);
            setError(new Error(err?.message || 'Failed to fetch analytics data'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [user, timeRange]);

    return { data, loading, error, refetch: fetchData };
}
