import React from 'react';
import { Megaphone, ArrowUpRight, Activity, Users, Clock } from 'lucide-react';
import { DashboardWidget } from '../shared/DashboardWidget';
import { DashboardData } from '../hooks/useDashboardData';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

interface RecentCampaignsWidgetProps {
    data: DashboardData['recentCampaigns'] | undefined;
    loading: boolean;
    id?: string;
}

export const RecentCampaignsWidget = ({ data, loading, id = "recent_campaigns" }: RecentCampaignsWidgetProps) => {
    const getStatusColor = (status: string) => {
        switch (status) {
            case 'active':
                return {
                    badge: 'bg-emerald-100 text-emerald-700 border-emerald-200',
                    dot: 'bg-emerald-500',
                    ring: 'ring-emerald-500/20'
                };
            case 'paused':
                return {
                    badge: 'bg-amber-100 text-amber-700 border-amber-200',
                    dot: 'bg-amber-500',
                    ring: 'ring-amber-500/20'
                };
            case 'completed':
                return {
                    badge: 'bg-blue-100 text-blue-700 border-blue-200',
                    dot: 'bg-blue-500',
                    ring: 'ring-blue-500/20'
                };
            default:
                return {
                    badge: 'bg-gray-100 text-gray-700 border-gray-200',
                    dot: 'bg-gray-500',
                    ring: 'ring-gray-500/20'
                };
        }
    };

    return (
        <DashboardWidget
            id={id}
            title={
                <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                        <Megaphone className="h-4 w-4 text-white" />
                    </div>
                    <div>
                        <span className="font-bold text-gray-900">Recent Campaigns</span>
                        <p className="text-xs text-gray-500 font-normal">Your latest outreach</p>
                    </div>
                </div>
            }
            loading={loading}
            action={
                <Link href="/dashboard/campaigns">
                    <Button variant="ghost" size="sm" className="h-8 gap-1 text-gray-600 hover:text-purple-600 hover:bg-purple-50">
                        <span className="text-xs font-medium">View All</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                    </Button>
                </Link>
            }
            className="lg:col-span-1 xl:col-span-1"
        >
            <div className="space-y-3 overflow-y-auto max-h-[380px] pr-2 custom-scrollbar">
                {(!data || data.length === 0) ? (
                    <div className="text-center py-12 rounded-2xl bg-gradient-to-br from-gray-50 to-gray-100/50 border-2 border-dashed border-gray-200">
                        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-100 to-pink-100 mb-4">
                            <Megaphone className="h-8 w-8 text-purple-500" />
                        </div>
                        <p className="text-sm font-semibold text-gray-700 mb-1">No campaigns yet</p>
                        <p className="text-xs text-gray-500 mb-4">Start your first outreach campaign</p>
                        <Link href="/dashboard/campaigns/new">
                            <Button size="sm" className="bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white shadow-lg">
                                <Megaphone className="h-4 w-4 mr-2" />
                                Create Campaign
                            </Button>
                        </Link>
                    </div>
                ) : (
                    data.map((campaign, index) => {
                        const colors = getStatusColor(campaign.status);
                        const progress = campaign.totalContacts > 0
                            ? Math.round((campaign.sentCount / campaign.totalContacts) * 100)
                            : 0;

                        return (
                            <div
                                key={campaign.id}
                                className="group relative overflow-hidden rounded-xl bg-white border border-gray-200 hover:border-purple-200 hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5"
                                style={{ animationDelay: `${index * 0.05}s` }}
                            >
                                {/* Progress Bar Background */}
                                <div
                                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-purple-50 to-pink-50 opacity-50 transition-all duration-500"
                                    style={{ width: `${progress}%` }}
                                ></div>

                                {/* Content */}
                                <div className="relative z-10 p-4">
                                    <div className="flex items-start justify-between gap-3 mb-3">
                                        <div className="flex items-start gap-3 flex-1 min-w-0">
                                            {/* Status Indicator */}
                                            <div className={`relative flex-shrink-0 mt-1`}>
                                                <div className={`h-3 w-3 rounded-full ${colors.dot} ${campaign.status === 'active' ? 'animate-pulse' : ''}`}></div>
                                                <div className={`absolute inset-0 rounded-full ${colors.dot} opacity-30 animate-ping ${campaign.status === 'active' ? '' : 'hidden'}`}></div>
                                            </div>

                                            {/* Campaign Info */}
                                            <div className="flex-1 min-w-0">
                                                <h4 className="font-semibold text-gray-900 group-hover:text-purple-700 transition-colors truncate mb-1">
                                                    {campaign.name}
                                                </h4>
                                                <div className="flex items-center gap-3 text-xs text-gray-500">
                                                    <span className="flex items-center gap-1">
                                                        <Users className="h-3 w-3" />
                                                        {campaign.totalContacts.toLocaleString()}
                                                    </span>
                                                    <span className="flex items-center gap-1">
                                                        <Activity className="h-3 w-3" />
                                                        {campaign.sentCount.toLocaleString()} sent
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Status Badge */}
                                        <Badge className={`${colors.badge} capitalize flex-shrink-0 font-semibold text-xs px-2.5 py-0.5`}>
                                            {campaign.status}
                                        </Badge>
                                    </div>

                                    {/* Progress Bar */}
                                    <div className="mt-3">
                                        <div className="flex items-center justify-between text-xs mb-1.5">
                                            <span className="text-gray-600 font-medium">Progress</span>
                                            <span className="text-gray-900 font-bold">{progress}%</span>
                                        </div>
                                        <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full transition-all duration-500 ease-out"
                                                style={{ width: `${progress}%` }}
                                            ></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </DashboardWidget>
    );
};
