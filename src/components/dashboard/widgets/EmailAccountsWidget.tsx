import React from 'react';
import { Flame, Mail } from 'lucide-react';
import { DashboardWidget } from '../shared/DashboardWidget';
import { DashboardData } from '../hooks/useDashboardData';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

interface EmailAccountsWidgetProps {
    data: DashboardData['warmupAccounts'] | undefined;
    loading: boolean;
    id?: string;
}

export const EmailAccountsWidget = ({ data, loading, id = "email_accounts" }: EmailAccountsWidgetProps) => {
    return (
        <DashboardWidget
            id={id}
            title={
                <div className="flex items-center gap-2">
                    <Flame className="h-5 w-5 text-orange-500" />
                    <span>Email Warmup</span>
                </div>
            }
            loading={loading}
        >
            <div className="flex flex-col h-full justify-between">
                <div className="space-y-4 overflow-y-auto max-h-[250px] pr-2 custom-scrollbar">
                    {(!data || data.length === 0) ? (
                        <div className="text-center py-6 text-gray-500 bg-gray-50/50 rounded-xl border border-dashed border-gray-200">
                            <Mail className="h-8 w-8 mx-auto mb-2 text-gray-300" />
                            <p className="text-sm">No email accounts yet</p>
                        </div>
                    ) : (
                        data.map((account) => (
                            <div key={account.email} className="p-3 rounded-xl bg-gray-50/50 border border-gray-100 hover:border-orange-100 transition-all duration-200 space-y-2">
                                <div className="flex items-center justify-between text-sm">
                                    <span className="text-gray-700 font-medium truncate max-w-[70%]">
                                        {account.email}
                                    </span>
                                    <Badge
                                        variant={account.status === 'ready' ? 'success' : 'secondary'}
                                        className={`${account.status !== 'ready' ? 'bg-orange-100 text-orange-700 border-orange-200' : ''}`}
                                    >
                                        {account.status === 'ready' ? 'Ready' : `${account.progress}%`}
                                    </Badge>
                                </div>
                                <div className="relative">
                                    <Progress
                                        value={account.progress}
                                        className="h-1.5"
                                        indicatorClassName={
                                            account.status === 'ready'
                                                ? 'from-emerald-500 to-green-400'
                                                : 'from-orange-500 to-amber-400'
                                        }
                                    />
                                </div>
                            </div>
                        ))
                    )}
                </div>
                <Link href="/dashboard/email-accounts" className="block mt-4 pt-2 border-t border-gray-100">
                    <Button variant="outline" size="sm" className="w-full text-xs hover:bg-orange-50 hover:text-orange-600 hover:border-orange-200 transition-colors">
                        Manage Accounts
                    </Button>
                </Link>
            </div>
        </DashboardWidget>
    );
};
