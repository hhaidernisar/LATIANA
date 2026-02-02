import React from 'react';
import { Eye, MousePointerClick, MessageSquare, TrendingUp, ArrowUpRight, Sparkles } from 'lucide-react';
import { DashboardWidget } from '../shared/DashboardWidget';
import { DashboardData } from '../hooks/useDashboardData';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

interface PerformanceWidgetProps {
    data: DashboardData['performance'] | undefined;
    loading: boolean;
    id?: string;
}

export const PerformanceWidget = ({ data, loading, id = "performance" }: PerformanceWidgetProps) => {
    const metrics = [
        {
            name: 'Open Rate',
            value: data?.openRate || 0,
            icon: Eye,
            gradient: 'from-blue-500 to-cyan-400',
            bgColor: 'bg-blue-50',
            textColor: 'text-blue-600',
            description: 'Recipients opened'
        },
        {
            name: 'Click Rate',
            value: data?.clickRate || 0,
            icon: MousePointerClick,
            gradient: 'from-purple-500 to-pink-500',
            bgColor: 'bg-purple-50',
            textColor: 'text-purple-600',
            description: 'Links clicked'
        },
        {
            name: 'Reply Rate',
            value: data?.replyRate || 0,
            icon: MessageSquare,
            gradient: 'from-emerald-500 to-teal-400',
            bgColor: 'bg-emerald-50',
            textColor: 'text-emerald-600',
            description: 'Got responses'
        },
    ];

    const action = (
        <Link href="/dashboard/analytics">
            <Button variant="ghost" size="sm" className="h-8 gap-1 text-gray-600 hover:text-indigo-600 hover:bg-indigo-50">
                <span className="text-xs font-medium">View All</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
        </Link>
    );

    return (
        <DashboardWidget
            id={id}
            title={
                <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center">
                        <TrendingUp className="h-4 w-4 text-white" />
                    </div>
                    <div>
                        <span className="font-bold text-gray-900">Campaign Performance</span>
                        <p className="text-xs text-gray-500 font-normal">Last 30 days overview</p>
                    </div>
                </div>
            }
            loading={loading}
            action={action}
            className="lg:col-span-2 xl:col-span-2"
        >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {metrics.map((metric, index) => (
                    <div
                        key={metric.name}
                        className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-gray-50 to-gray-100/50 border border-gray-200/50 hover:border-gray-300 p-6 hover:shadow-lg transition-all duration-300 hover:-translate-y-0.5"
                        style={{ animationDelay: `${index * 0.1}s` }}
                    >
                        {/* Background Blur Effect */}
                        <div className={`absolute inset-0 ${metric.bgColor} opacity-0 group-hover:opacity-40 blur-2xl transition-opacity duration-500`}></div>

                        {/* Content */}
                        <div className="relative z-10 text-center">
                            {/* Icon */}
                            <div className={`inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br ${metric.gradient} mb-4 shadow-md group-hover:scale-110 group-hover:rotate-3 transition-all duration-300`}>
                                <metric.icon className="h-6 w-6 text-white" strokeWidth={2.5} />
                            </div>

                            {/* Value */}
                            <div className="mb-2">
                                <p className="text-4xl font-bold text-gray-900 mb-1">
                                    {loading ? (
                                        <span className="inline-block w-16 h-10 bg-gray-200 rounded animate-pulse"></span>
                                    ) : (
                                        `${metric.value}%`
                                    )}
                                </p>
                                <p className="text-sm font-semibold text-gray-700">{metric.name}</p>
                            </div>

                            {/* Description */}
                            <p className="text-xs text-gray-500">{metric.description}</p>

                            {/* Bottom Accent */}
                            <div className={`mt-4 h-1 w-full bg-gradient-to-r ${metric.gradient} rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-300`}></div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Achievement Badge */}
            {!loading && (data?.openRate || 0) > 20 && (
                <div className="mt-4 flex items-center justify-center gap-2 text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-xl py-2 px-4">
                    <Sparkles className="h-4 w-4" />
                    <span className="font-semibold">Great performance! Keep it up!</span>
                </div>
            )}
        </DashboardWidget>
    );
};
