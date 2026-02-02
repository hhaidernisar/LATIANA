'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import {
    Mail,
    Eye,
    MousePointerClick,
    MessageSquare,
    AlertTriangle,
    Calendar,
    Download,
    Activity,
    TrendingUp,
    BarChart3,
    Sparkles
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAnalyticsData } from '@/components/dashboard/hooks/useAnalyticsData';
import { ChartWrapper } from '@/components/dashboard/shared/ChartWrapper';
import { cn } from '@/lib/utils';
import { utils, writeFile } from 'xlsx';

// Dynamic Imports for Charts
const EmailTrendChart = dynamic(() => import('@/components/analytics/EmailTrendChart'), {
    ssr: false,
    loading: () => <Skeleton className="w-full h-full rounded-lg" />
});
const CampaignComparisonChart = dynamic(() => import('@/components/analytics/CampaignComparisonChart'), {
    ssr: false,
    loading: () => <Skeleton className="w-full h-full rounded-lg" />
});

// Simple CSV Export helper
const exportToCSV = (data: any, filename: string) => {
    const headers = Object.keys(data[0] || {});
    const csvContent = [
        headers.join(','),
        ...data.map((row: any) => headers.map(header => JSON.stringify(row[header])).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    if (link.download !== undefined) {
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', filename);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
};

export default function AnalyticsPage() {
    const [timeRange, setTimeRange] = useState('7d');
    const { data: analyticsData, loading } = useAnalyticsData(timeRange);

    const handleExport = () => {
        if (!analyticsData) return;
        // Export logic - simplifying to export overview or specific dataset
        // Let's export the email trend data as it's time series
        if (analyticsData.emailTrend) {
            exportToCSV(analyticsData.emailTrend, `analytics_trend_${timeRange}.csv`);
        }
    };

    const stats = [
        {
            name: 'Emails Sent',
            value: analyticsData?.overview?.totalSent?.toString() || '0',
            change: '+0%', // Dynamic change calculation would need historical data
            icon: Mail,
            gradient: 'from-blue-500 to-cyan-400',
            accentColor: '#3b82f6',
        },
        {
            name: 'Open Rate',
            value: analyticsData?.overview?.openRate ? `${analyticsData.overview.openRate}%` : '0%',
            change: '+0%',
            icon: Eye,
            gradient: 'from-purple-500 to-violet-400',
            accentColor: '#8b5cf6',
        },
        {
            name: 'Click Rate',
            value: analyticsData?.overview?.clickRate ? `${analyticsData.overview.clickRate}%` : '0%',
            change: '+0%',
            icon: MousePointerClick,
            gradient: 'from-indigo-500 to-blue-400',
            accentColor: '#6366f1',
        },
        {
            name: 'Reply Rate',
            value: analyticsData?.overview?.replyRate ? `${analyticsData.overview.replyRate}%` : '0%',
            change: '+0%',
            icon: MessageSquare,
            gradient: 'from-emerald-500 to-teal-400',
            accentColor: '#10b981',
        },
        {
            name: 'Bounce Rate',
            value: analyticsData?.overview?.bounceRate ? `${analyticsData.overview.bounceRate}%` : '0%',
            change: '+0%',
            icon: AlertTriangle,
            gradient: 'from-amber-500 to-yellow-400',
            accentColor: '#f59e0b',
        },
    ];

    const insightCards = [
        {
            title: 'Total Campaigns',
            value: analyticsData?.overview?.totalCampaigns || 0,
            icon: Calendar,
            gradient: 'from-indigo-500 to-purple-500',
        },
        {
            title: 'Active Campaigns',
            value: analyticsData?.overview?.activeCampaigns || 0,
            icon: TrendingUp,
            gradient: 'from-emerald-500 to-teal-500',
        },
        {
            title: 'Total Replies',
            value: analyticsData?.overview?.totalReplies || 0,
            icon: MessageSquare,
            gradient: 'from-purple-500 to-pink-500',
        },
    ];

    if (loading) {
        return <AnalyticsSkeleton />;
    }

    return (
        <div className="space-y-6 sm:space-y-8 animate-fadeIn pb-10">
            {/* Header */}
            <div className="welcome-banner rounded-2xl p-4 sm:p-6 bg-white border border-gray-100 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <Activity className="h-5 w-5 text-orange-500" />
                            <span className="text-sm font-medium text-orange-600">Analytics</span>
                        </div>
                        <h1 className="text-xl sm:text-2xl font-bold text-gray-900">
                            Campaign Performance 📊
                        </h1>
                        <p className="text-gray-500 mt-1 text-sm sm:text-base">
                            Track your outreach performance and engagement metrics
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        <Select value={timeRange} onValueChange={setTimeRange}>
                            <SelectTrigger className="w-36 sm:w-40 bg-white">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="7d">Last 7 days</SelectItem>
                                <SelectItem value="30d">Last 30 days</SelectItem>
                                <SelectItem value="90d">Last 90 days</SelectItem>
                                <SelectItem value="all">All time</SelectItem>
                            </SelectContent>
                        </Select>
                        <Button variant="outline" className="bg-white hover:bg-gray-50" onClick={handleExport}>
                            <Download className="h-4 w-4 mr-2" />
                            <span className="hidden sm:inline">Export CSV</span>
                        </Button>
                    </div>
                </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 lg:gap-6">
                {stats.map((stat, index) => (
                    <Card key={stat.name} className="overflow-hidden hover:shadow-md transition-shadow duration-300 border-gray-100">
                        <CardContent className="p-4 sm:p-5">
                            <div className="flex items-center justify-between mb-2 sm:mb-3">
                                <div className={`h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-gradient-to-br ${stat.gradient} flex items-center justify-center shadow-sm`}>
                                    <stat.icon className="h-5 w-5 text-white" />
                                </div>
                            </div>
                            <p className="text-2xl sm:text-3xl font-bold text-gray-900">{stat.value}</p>
                            <p className="text-xs sm:text-sm text-gray-500 mt-1">{stat.name}</p>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {/* Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Email Trend Chart */}
                <Card className="border-gray-100 shadow-sm">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-lg">
                            <TrendingUp className="h-5 w-5 text-indigo-500" />
                            Email Activity Trend
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ChartWrapper height={300}>
                            <EmailTrendChart data={analyticsData?.emailTrend || []} />
                        </ChartWrapper>
                    </CardContent>
                </Card>

                {/* Campaign Comparison Chart */}
                <Card className="border-gray-100 shadow-sm">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-lg">
                            <BarChart3 className="h-5 w-5 text-purple-500" />
                            Campaign Comparison
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ChartWrapper height={300}>
                            <CampaignComparisonChart data={analyticsData?.campaignPerformance || []} />
                        </ChartWrapper>
                    </CardContent>
                </Card>
            </div>

            {/* Additional Insights */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
                {insightCards.map((card, index) => (
                    <Card key={card.title} className="border-gray-100 hover:shadow-md transition-all duration-300">
                        <CardContent className="p-5 flex items-center gap-4">
                            <div className={`h-12 w-12 rounded-xl bg-gradient-to-br ${card.gradient} flex items-center justify-center shadow-sm`}>
                                <card.icon className="h-6 w-6 text-white" />
                            </div>
                            <div>
                                <p className="text-sm text-gray-500">{card.title}</p>
                                <p className="text-2xl font-bold text-gray-900">{card.value}</p>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {/* Placeholder for future Reply Analysis */}
            <Card className="border-dashed border-2 border-gray-200 bg-gray-50/50 shadow-none">
                <CardContent className="flex flex-col items-center justify-center py-10 text-center">
                    <div className="h-16 w-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                        <Sparkles className="h-8 w-8 text-gray-400" />
                    </div>
                    <h3 className="font-semibold text-gray-900">AI Reply Analysis</h3>
                    <p className="text-gray-500 max-w-md mt-2 text-sm">
                        Advanced sentiment analysis and category breakdown for your replies is coming soon.
                    </p>
                </CardContent>
            </Card>
        </div>
    );
}

function AnalyticsSkeleton() {
    return (
        <div className="space-y-6 p-4">
            <div className="flex justify-between items-center mb-8">
                <div>
                    <Skeleton className="h-8 w-48 mb-2" />
                    <Skeleton className="h-4 w-64" />
                </div>
                <div className="flex gap-2">
                    <Skeleton className="h-10 w-32" />
                    <Skeleton className="h-10 w-24" />
                </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-32 rounded-xl" />)}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-auto">
                <Skeleton className="h-[300px] rounded-xl" />
                <Skeleton className="h-[300px] rounded-xl" />
            </div>
        </div>
    );
}
