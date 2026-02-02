import React from 'react';
import { Users, Megaphone, Mail, TrendingUp, Sparkles } from 'lucide-react';
import { DashboardWidget } from '../shared/DashboardWidget';
import Link from 'next/link';

interface QuickActionsWidgetProps {
    id?: string;
}

export const QuickActionsWidget = ({ id = "quick_actions" }: QuickActionsWidgetProps) => {
    const quickActions = [
        { name: 'Import Contacts', description: 'Upload CSV file', href: '/dashboard/contacts/import', icon: Users, colors: ['#6366f1', '#a855f7'] },
        { name: 'New Campaign', description: 'Start outreach', href: '/dashboard/campaigns', icon: Megaphone, colors: ['#a855f7', '#ec4899'] },
        { name: 'Add Mailbox', description: 'Connect email', href: '/dashboard/email-accounts', icon: Mail, colors: ['#3b82f6', '#06b6d4'] },
        { name: 'View Reports', description: 'Analytics dashboard', href: '/dashboard/analytics', icon: TrendingUp, colors: ['#10b981', '#14b8a6'] },
    ];

    return (
        <DashboardWidget
            id={id}
            title={
                <div className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-purple-500" />
                    <span>Quick Actions</span>
                </div>
            }
            className="col-span-full"
        >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 h-full">
                {quickActions.map((action) => (
                    <Link key={action.name} href={action.href} className="flex-1">
                        <div
                            className="h-full p-4 rounded-xl bg-gray-50/50 hover:bg-white border border-gray-100 cursor-pointer group hover:shadow-md transition-all duration-200 flex flex-col items-center text-center justify-center"
                        >
                            <div
                                className="h-10 w-10 rounded-lg flex items-center justify-center mb-3 transition-transform duration-300 group-hover:scale-110 group-hover:shadow-lg"
                                style={{
                                    background: `linear-gradient(135deg, ${action.colors[0]}20 0%, ${action.colors[1]}20 100%)`,
                                }}
                            >
                                <action.icon
                                    className="h-5 w-5"
                                    style={{ color: action.colors[0] }}
                                />
                            </div>
                            <p className="font-semibold text-gray-900 text-sm group-hover:text-gray-700">{action.name}</p>
                            <p className="text-xs text-gray-500 mt-0.5 hidden sm:block">{action.description}</p>
                        </div>
                    </Link>
                ))}
            </div>
        </DashboardWidget>
    );
};
