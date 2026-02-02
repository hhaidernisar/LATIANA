import React from 'react';
import { Users, Megaphone, Mail, Flame, TrendingUp, ArrowUp } from 'lucide-react';
import { CardContent } from '@/components/ui/card';
import { DashboardWidget } from '../shared/DashboardWidget';
import { DashboardData } from '../hooks/useDashboardData';

interface StatsWidgetProps {
    data: DashboardData['stats'] | undefined;
    loading: boolean;
}

export const StatsWidget = ({ data, loading }: StatsWidgetProps) => {
    const stats = [
        {
            name: 'Total Contacts',
            value: data?.totalContacts?.toLocaleString() || '0',
            icon: Users,
            gradient: 'from-blue-500 via-blue-600 to-cyan-500',
            bgGradient: 'from-blue-50 to-cyan-50',
            shadowColor: 'shadow-blue-500/20',
            change: '+12%',
            changePositive: true,
        },
        {
            name: 'Active Campaigns',
            value: data?.activeCampaigns?.toString() || '0',
            icon: Megaphone,
            gradient: 'from-purple-500 via-purple-600 to-pink-500',
            bgGradient: 'from-purple-50 to-pink-50',
            shadowColor: 'shadow-purple-500/20',
            change: '+3',
            changePositive: true,
        },
        {
            name: 'Emails Sent Today',
            value: data?.emailsSentToday?.toLocaleString() || '0',
            icon: Mail,
            gradient: 'from-indigo-500 via-indigo-600 to-violet-500',
            bgGradient: 'from-indigo-50 to-violet-50',
            shadowColor: 'shadow-indigo-500/20',
            change: '+24%',
            changePositive: true,
        },
        {
            name: 'Email Accounts',
            value: data?.emailAccounts?.toString() || '0',
            icon: Flame,
            gradient: 'from-orange-500 via-orange-600 to-amber-500',
            bgGradient: 'from-orange-50 to-amber-50',
            shadowColor: 'shadow-orange-500/20',
            change: '+2',
            changePositive: true,
        },
    ];

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
            {stats.map((stat, index) => (
                <div
                    key={stat.name}
                    className="group animate-fadeIn"
                    style={{ animationDelay: `${index * 0.1}s` }}
                >
                    <div className={`relative overflow-hidden rounded-2xl bg-white border border-gray-100 shadow-lg ${stat.shadowColor} hover:shadow-xl transition-all duration-300 hover:-translate-y-1`}>
                        {/* Background Gradient Accent */}
                        <div className={`absolute top-0 right-0 w-32 h-32 bg-gradient-to-br ${stat.bgGradient} rounded-full blur-3xl opacity-30 group-hover:opacity-50 transition-opacity duration-300 -mr-16 -mt-16`}></div>

                        {/* Content */}
                        <div className="relative z-10 p-6">
                            {/* Header with Icon */}
                            <div className="flex items-start justify-between mb-4">
                                <div className="flex-1">
                                    <p className="text-sm font-semibold text-gray-600 uppercase tracking-wider mb-1">
                                        {stat.name}
                                    </p>

                                    {/* Main Value */}
                                    <div className="flex items-baseline gap-2">
                                        <h3 className="text-4xl font-bold text-gray-900 tracking-tight">
                                            {loading ? (
                                                <span className="inline-block w-16 h-10 bg-gray-200 rounded animate-pulse"></span>
                                            ) : (
                                                stat.value
                                            )}
                                        </h3>

                                        {/* Change Indicator */}
                                        {!loading && stat.change && (
                                            <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-1 rounded-full ${stat.changePositive
                                                    ? 'text-emerald-700 bg-emerald-100'
                                                    : 'text-red-700 bg-red-100'
                                                }`}>
                                                <TrendingUp className={`h-3 w-3 ${!stat.changePositive && 'rotate-180'}`} />
                                                {stat.change}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Gradient Icon Badge */}
                                <div className={`h-14 w-14 rounded-2xl bg-gradient-to-br ${stat.gradient} flex items-center justify-center shadow-lg group-hover:scale-110 group-hover:rotate-3 transition-all duration-300`}>
                                    <stat.icon className="h-7 w-7 text-white" strokeWidth={2.5} />
                                </div>
                            </div>

                            {/* Bottom Accent Line */}
                            <div className={`h-1 w-full bg-gradient-to-r ${stat.gradient} rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-300`}></div>
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
};
