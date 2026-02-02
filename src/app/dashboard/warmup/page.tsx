'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
    Flame,
    Mail,
    Settings,
    CheckCircle2,
    Shield,
    Zap,
    Calendar
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { useSession } from 'next-auth/react';
import { EmailAccount } from '@/types';
import { motion } from 'framer-motion';

import { WarmupStatsCard } from '@/components/warmup/WarmupStatsCard';
import dynamic from 'next/dynamic';

// Lazy load the chart component as it is heavy (recharts)
const WarmupChart = dynamic(() => import('@/components/warmup/WarmupChart').then(mod => mod.WarmupChart), {
    loading: () => <Skeleton className="h-[300px] w-full rounded-xl" />,
    ssr: false // Charts often needed only on client side
});
import { WarmupSettingsDialog } from '@/components/warmup/WarmupSettingsDialog';
import { WarmupAccountRow } from '@/components/warmup/WarmupAccountRow';

// Mock data for the chart - to be replaced with real history if available
const generateMockData = () => {
    const data = [];
    const today = new Date();
    for (let i = 30; i >= 0; i--) {
        const date = new Date(today);
        date.setDate(date.getDate() - i);
        data.push({
            date: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            volume: Math.floor(Math.random() * 20) + (30 - i) * 2 + 10,
            reputation: 85 + Math.floor(Math.random() * 15)
        });
    }
    return data;
};

export default function WarmupPage() {
    const { data: session } = useSession();
    const user = session?.user;
    const [accounts, setAccounts] = useState<EmailAccount[]>([]);
    const [loading, setLoading] = useState(true);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [selectedAccount, setSelectedAccount] = useState<EmailAccount | null>(null);
    const [warmupSettings, setWarmupSettings] = useState({
        targetVolume: 50,
        scheduleStart: '09:00',
        scheduleEnd: '17:00',
    });
    const [chartData, setChartData] = useState<any[]>([]);

    const fetchAccounts = useCallback(async () => {
        if (!user) return;

        try {
            const response = await fetch(`/api/email-accounts?workspaceId=${user.id}`);
            const data = await response.json();
            if (Array.isArray(data)) {
                setAccounts(data);
            } else if (data.success) {
                setAccounts(data.data);
            }
            // Initialize chart data
            setChartData(generateMockData());
        } catch (error) {
            console.error('Error fetching accounts:', error);
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        fetchAccounts();

        // Polling interaction for mock real-time
        const interval = setInterval(fetchAccounts, 30000);
        return () => clearInterval(interval);
    }, [fetchAccounts]);

    const toggleWarmup = async (account: EmailAccount) => {
        try {
            // Optimistic Update
            setAccounts(prev => prev.map(a => a.id === account.id ? { ...a, isWarming: !a.isWarming } : a));

            await fetch('/api/email-accounts', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    id: account.id,
                    isWarming: !account.isWarming,
                    warmupDayCount: account.isWarming ? account.warmupDayCount : 0, // Reset if stopping? Or pause?
                    // Old logic preserved: if stopping (isWarming=true -> false), keep day count?
                    // The inline ternary above was: account.isWarming ? account.warmupDayCount : 0
                    // if account.isWarming is TRUE (currently), we are turning it OFF.
                    // So account.isWarming starts as true -> we send false in body.
                    // The old code: isWarming: !account.isWarming
                    // The old code day count: account.isWarming ? account.warmupDayCount : 0
                    // This means if we are turning it OFF, we keep the count. If we are turning it ON (isWarming=false), we send 0.
                    // Wait, if isWarming is FALSE, we are turning it ON. "account.isWarming ? ... : 0" returns 0.
                    // So it resets to 0 when starting? That seems to be the logic.
                }),
            });
            fetchAccounts(); // Re-fetch to confirm
        } catch (error) {
            console.error('Error toggling warmup:', error);
            fetchAccounts(); // Revert on error
        }
    };

    const getWarmupVolume = (dayCount: number) => {
        const safeDayCount = dayCount || 0;
        return Math.min(50, 5 + safeDayCount * 3);
    };

    if (loading) {
        return (
            <div className="space-y-6 animate-fadeIn">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
                    <Skeleton className="h-20 w-64" />
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <Skeleton className="h-40 rounded-xl" />
                    <Skeleton className="h-40 rounded-xl" />
                    <Skeleton className="h-40 rounded-xl" />
                </div>
                <Skeleton className="h-96 rounded-xl" />
            </div>
        );
    }

    const warmingAccounts = accounts.filter((a) => a.isWarming);
    const readyCount = accounts.filter((a) => a.isWarming && (a.warmupDayCount || 0) >= 21).length;
    const totalVolume = warmingAccounts.reduce((sum, a) => sum + getWarmupVolume(a.warmupDayCount || 0), 0);

    return (
        <div className="space-y-8 animate-fadeIn p-2 sm:p-0">
            {/* Hero Section */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-orange-600 to-red-600 p-8 text-white shadow-xl">
                <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20"></div>
                <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div className="space-y-2">
                        <div className="flex items-center gap-2 text-orange-100">
                            <Flame className="h-5 w-5" />
                            <span className="font-medium tracking-wide text-sm uppercase">Deliverability Booster</span>
                        </div>
                        <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">Warmup & Reputation</h1>
                        <p className="text-orange-100 max-w-xl text-lg">
                            Automatically build sender reputation by gradually increasing sending volume and engaging with our peer network.
                        </p>
                    </div>
                    <div className="flex items-center gap-3 bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/20">
                        <div className="text-right">
                            <p className="text-xs text-orange-100 uppercase tracking-wider font-semibold">System Status</p>
                            <div className="flex items-center justify-end gap-2">
                                <span className="relative flex h-3 w-3">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                    <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                                </span>
                                <span className="font-bold">Active & Warming</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <WarmupStatsCard title="Warming Accounts" value={warmingAccounts.length} icon={Flame} color="text-orange-600" bg="bg-orange-50" border="border-orange-100" />
                <WarmupStatsCard title="Ready to Send" value={readyCount} icon={CheckCircle2} color="text-emerald-600" bg="bg-emerald-50" border="border-emerald-100" />
                <WarmupStatsCard title="Daily Volume" value={totalVolume} icon={Mail} color="text-blue-600" bg="bg-blue-50" border="border-blue-100" />
                <WarmupStatsCard title="Avg Reputation" value="98%" icon={Shield} color="text-purple-600" bg="bg-purple-50" border="border-purple-100" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Chart Section */}
                <WarmupChart data={chartData} />

                {/* How it works sidebar */}
                <Card className="bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-xl shadow-slate-900/20 border-0">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-white">
                            <Zap className="h-5 w-5 text-yellow-400" />
                            How It Works
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="space-y-4 relative">
                            <div className="absolute left-3.5 top-2 bottom-0 w-0.5 bg-slate-700"></div>
                            {[
                                { step: 1, title: 'Gradual Ramp-up', desc: 'Start slow (5 emails/day) and increase intelligently.' },
                                { step: 2, title: 'Smart Engagement', desc: 'Our network interacts to boost trust score.' },
                                { step: 3, title: 'Ready to Scale', desc: 'Hit ~50 daily volume to be campaign-ready.' }
                            ].map((item) => (
                                <div key={item.step} className="relative flex gap-4">
                                    <div className="h-8 w-8 rounded-full bg-slate-700 flex items-center justify-center shrink-0 z-10 border-2 border-slate-600">
                                        <span className="text-xs font-bold">{item.step}</span>
                                    </div>
                                    <div>
                                        <h4 className="font-semibold text-slate-100">{item.title}</h4>
                                        <p className="text-sm text-slate-400 mt-1">{item.desc}</p>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="pt-4 border-t border-slate-700">
                            <div className="rounded-xl bg-slate-800/50 p-4 border border-slate-700/50">
                                <div className="flex items-center gap-2 mb-2">
                                    <Calendar className="h-4 w-4 text-emerald-400" />
                                    <span className="font-medium text-sm text-emerald-400">Typical Timeline</span>
                                </div>
                                <div className="w-full bg-slate-700/50 h-2 rounded-full mb-2">
                                    <div className="bg-emerald-500 h-2 rounded-full w-2/3"></div>
                                </div>
                                <p className="text-xs text-slate-400 text-right">~14 Days to optimal</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Account List */}
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-gray-900">Connected Accounts</h2>
                    <Button variant="outline" className="gap-2" onClick={() => window.location.href = '/dashboard/email-accounts'}>
                        <Settings className="h-4 w-4" />
                        Manage Accounts
                    </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {accounts.map((account) => (
                        <WarmupAccountRow
                            key={account.id}
                            account={account}
                            onToggle={toggleWarmup}
                            onSettingsClick={(acc) => {
                                setSelectedAccount(acc);
                                setIsSettingsOpen(true);
                            }}
                        />
                    ))}

                    {accounts.length === 0 && (
                        <div className="col-span-full">
                            <Card className="border-dashed border-2 border-gray-200 bg-gray-50/50">
                                <CardContent className="flex flex-col items-center justify-center py-16">
                                    <div className="h-16 w-16 bg-white rounded-full flex items-center justify-center shadow-sm mb-4">
                                        <Mail className="h-8 w-8 text-gray-300" />
                                    </div>
                                    <h3 className="text-lg font-semibold text-gray-900 mb-2">No email accounts connected</h3>
                                    <p className="text-gray-500 text-center mb-6 max-w-md">
                                        Connect your email accounts to start the warmup process and improve your sender reputation.
                                    </p>
                                    <Button onClick={() => (window.location.href = '/dashboard/email-accounts')} className="bg-orange-600 hover:bg-orange-700">
                                        Connect Account
                                    </Button>
                                </CardContent>
                            </Card>
                        </div>
                    )}
                </div>
            </div>

            {/* Settings Dialog */}
            <WarmupSettingsDialog
                isOpen={isSettingsOpen}
                onClose={() => setIsSettingsOpen(false)}
                account={selectedAccount}
                settings={warmupSettings}
                onSettingsChange={setWarmupSettings}
                onSave={() => setIsSettingsOpen(false)}
            />
        </div>
    );
}
