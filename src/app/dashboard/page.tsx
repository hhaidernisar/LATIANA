'use client';

import React, { useState, useEffect } from 'react';
import { useDashboardData } from '@/components/dashboard/hooks/useDashboardData';
import { StatsWidget } from '@/components/dashboard/widgets/StatsWidget';
import { RecentCampaignsWidget } from '@/components/dashboard/widgets/RecentCampaignsWidget';
import { EmailAccountsWidget } from '@/components/dashboard/widgets/EmailAccountsWidget';
import { PerformanceWidget } from '@/components/dashboard/widgets/PerformanceWidget';
import { QuickActionsWidget } from '@/components/dashboard/widgets/QuickActionsWidget';
import { WidgetGrid } from '@/components/dashboard/shared/WidgetGrid';
import { Sparkles, Plus, TrendingUp, Zap, Calendar } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

// Get time-based greeting
const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
};

// Get current date formatted nicely
const getFormattedDate = () => {
    const date = new Date();
    return date.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
};

export default function DashboardPage() {
    const { data, loading, error } = useDashboardData();
    const [widgetOrder, setWidgetOrder] = useState([
        'performance',
        'email_accounts',
        'recent_campaigns',
        'quick_actions'
    ]);

    // Load saved order from local storage on mount
    useEffect(() => {
        const savedOrder = localStorage.getItem('dashboard_widget_order');
        if (savedOrder) {
            try {
                setWidgetOrder(JSON.parse(savedOrder));
            } catch (e) {
                console.error("Failed to parse widget order", e);
            }
        }
    }, []);

    // Save order when changed
    const handleOrderChange = (newOrder: string[]) => {
        setWidgetOrder(newOrder);
        localStorage.setItem('dashboard_widget_order', JSON.stringify(newOrder));
    };

    const renderWidget = (id: string) => {
        switch (id) {
            case 'performance':
                return <PerformanceWidget data={data?.performance} loading={loading} id={id} />;
            case 'recent_campaigns':
                return <RecentCampaignsWidget data={data?.recentCampaigns} loading={loading} id={id} />;
            case 'email_accounts':
                return <EmailAccountsWidget data={data?.warmupAccounts} loading={loading} id={id} />;
            case 'quick_actions':
                return <QuickActionsWidget id={id} />;
            default:
                return null;
        }
    };

    return (
        <div className="min-h-screen pb-12">
            {/* Hero Header Section with Gradient Background */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-500 shadow-2xl mb-8 animate-fadeIn">
                {/* Decorative Elements */}
                <div className="absolute top-0 right-0 -mt-20 -mr-20 w-96 h-96 bg-white/10 rounded-full blur-3xl"></div>
                <div className="absolute bottom-0 left-0 -mb-20 -ml-20 w-80 h-80 bg-indigo-500/20 rounded-full blur-3xl"></div>
                <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-purple-400/10 rounded-full blur-2xl"></div>

                {/* Content */}
                <div className="relative z-10 px-6 sm:px-8 lg:px-10 py-8 sm:py-10 lg:py-12">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                        {/* Left: Greeting & Date */}
                        <div className="flex-1">
                            <div className="flex items-center gap-2 mb-3">
                                <div className="h-8 w-8 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center">
                                    <Sparkles className="h-4 w-4 text-white" />
                                </div>
                                <span className="text-sm font-semibold text-white/90 uppercase tracking-wider">Dashboard Overview</span>
                            </div>
                            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-white mb-2 tracking-tight">
                                {getGreeting()}! 👋
                            </h1>
                            <p className="text-base sm:text-lg text-indigo-100 flex items-center gap-2 max-w-2xl">
                                <Calendar className="h-4 w-4" />
                                {getFormattedDate()}
                            </p>
                            <p className="text-sm text-indigo-200 mt-2">
                                Track your email campaigns, monitor performance, and grow your outreach.
                            </p>
                        </div>

                        {/* Right: Quick Actions */}
                        <div className="flex flex-col sm:flex-row gap-3">
                            <Link href="/dashboard/campaigns" className="w-full sm:w-auto">
                                <Button
                                    size="lg"
                                    className="w-full sm:w-auto bg-white text-indigo-600 hover:bg-indigo-50 shadow-xl shadow-black/10 font-semibold transition-all hover:scale-105 hover:shadow-2xl"
                                >
                                    <Plus className="h-5 w-5 mr-2" />
                                    Create Campaign
                                </Button>
                            </Link>
                            <Link href="/dashboard/analytics" className="w-full sm:w-auto">
                                <Button
                                    size="lg"
                                    variant="outline"
                                    className="w-full sm:w-auto bg-white/10 text-white border-white/20 hover:bg-white/20 backdrop-blur-md font-semibold transition-all hover:scale-105"
                                >
                                    <TrendingUp className="h-5 w-5 mr-2" />
                                    View Analytics
                                </Button>
                            </Link>
                        </div>
                    </div>
                </div>

                {/* Bottom Accent Line */}
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-white/30 to-transparent"></div>
            </div>

            {/* Stats Section - Elevated Cards */}
            <div className="mb-8 animate-fadeIn" style={{ animationDelay: '0.1s' }}>
                <StatsWidget data={data?.stats} loading={loading} />
            </div>

            {/* Widget Grid - Responsive & Clean */}
            <div className="animate-fadeIn" style={{ animationDelay: '0.2s' }}>
                <WidgetGrid
                    items={widgetOrder}
                    onOrderChange={handleOrderChange}
                    renderItem={renderWidget}
                    className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6 auto-rows-[minmax(320px,auto)]"
                />
            </div>

            {/* Error State */}
            {error && (
                <div className="mt-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                        <Zap className="h-5 w-5 text-red-600" />
                    </div>
                    <div>
                        <p className="font-semibold">Failed to load dashboard data</p>
                        <p className="text-sm text-red-600 mt-1">{error.message || 'Unknown error occurred'}</p>
                    </div>
                </div>
            )}
        </div>
    );
}
