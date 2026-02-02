'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Clock, ChevronDown } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useSession } from 'next-auth/react';

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dayKeys = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

const timezones = [
    { value: 'America/New_York', label: '(GMT-05:00) Eastern Time (US & Canada)' },
    { value: 'America/Chicago', label: '(GMT-06:00) Central Time (US & Canada)' },
    { value: 'America/Denver', label: '(GMT-07:00) Mountain Time (US & Canada)' },
    { value: 'America/Los_Angeles', label: '(GMT-08:00) Pacific Time (US & Canada)' },
    { value: 'Europe/London', label: '(GMT+00:00) London' },
    { value: 'Europe/Paris', label: '(GMT+01:00) Paris' },
    { value: 'Asia/Dubai', label: '(GMT+04:00) Dubai' },
    { value: 'Asia/Singapore', label: '(GMT+08:00) Singapore' },
    { value: 'UTC', label: '(GMT+00:00) UTC' },
];

export default function SchedulePage() {
    const params = useParams();
    const router = useRouter();
    const { data: session } = useSession();
    const user = session?.user;
    const accountId = params.id as string;

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [email, setEmail] = useState('');

    // Schedule state
    const [startTime, setStartTime] = useState('08:00');
    const [endTime, setEndTime] = useState('18:00');
    const [activeDays, setActiveDays] = useState<string[]>(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']);
    const [timezone, setTimezone] = useState('America/New_York');
    const [dailyLimit, setDailyLimit] = useState(20);

    const fetchAccount = useCallback(async () => {
        if (!user || !accountId) return;

        try {
            const response = await fetch(`/api/email-accounts/${accountId}`);
            const data = await response.json();
            if (data.success) {
                const acc = data.data;
                setEmail(acc.email);
                setTimezone(acc.timezone || 'America/New_York');
                setDailyLimit(acc.dailyLimit || 20);

                // Parse schedule data
                if (acc.scheduleData) {
                    const schedule = acc.scheduleData as Record<string, { enabled: boolean; start: string; end: string }>;
                    // Get first enabled day's times
                    const entries = Object.values(schedule);
                    const firstEnabled = entries.find((d) => d.enabled);
                    if (firstEnabled) {
                        setStartTime(firstEnabled.start || '08:00');
                        setEndTime(firstEnabled.end || '18:00');
                    }
                    // Get active days
                    const active = Object.entries(schedule)
                        .filter(([, config]) => config.enabled)
                        .map(([day]) => day);
                    setActiveDays(active);
                }
            }
        } catch (error) {
            console.error('Error fetching account:', error);
        } finally {
            setLoading(false);
        }
    }, [user, accountId]);

    useEffect(() => {
        fetchAccount();
    }, [fetchAccount]);

    const toggleDay = (dayKey: string) => {
        setActiveDays(prev =>
            prev.includes(dayKey)
                ? prev.filter(d => d !== dayKey)
                : [...prev, dayKey]
        );
    };

    const handleSave = async () => {
        if (!user || !accountId) return;
        setSaving(true);

        try {
            // Build schedule data
            const scheduleData: Record<string, { enabled: boolean; start: string; end: string }> = {};
            dayKeys.forEach(day => {
                scheduleData[day] = {
                    enabled: activeDays.includes(day),
                    start: startTime,
                    end: endTime
                };
            });

            await fetch(`/api/email-accounts/${accountId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ scheduleData, timezone, dailyLimit }),
            });

            router.push(`/dashboard/email-accounts/${accountId}`);
        } catch (error) {
            console.error('Error saving schedule:', error);
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="max-w-3xl mx-auto space-y-6 animate-fadeIn pb-8">
                <div>
                    <Skeleton className="h-8 w-32 mb-4" />
                    <Skeleton className="h-8 w-64" />
                    <Skeleton className="h-4 w-96 mt-1" />
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-6 space-y-6">
                    <Skeleton className="h-6 w-32" />
                    <div className="grid grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <Skeleton className="h-4 w-24" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                        <div className="space-y-2">
                            <Skeleton className="h-4 w-24" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                    </div>
                    <div className="space-y-2">
                        <Skeleton className="h-4 w-24" />
                        <div className="flex gap-2">
                            {[1, 2, 3, 4, 5, 6, 7].map((i) => (
                                <Skeleton key={i} className="h-9 w-16" />
                            ))}
                        </div>
                    </div>
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-6">
                    <Skeleton className="h-6 w-32 mb-6" />
                    <div className="grid grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <Skeleton className="h-4 w-24" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                        <div className="space-y-2">
                            <Skeleton className="h-4 w-24" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-3xl mx-auto space-y-6 animate-fadeIn pb-8">
            {/* Header */}
            <div>
                <Button variant="ghost" size="sm" onClick={() => router.push(`/dashboard/email-accounts/${accountId}`)} className="mb-4">
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Back to Account
                </Button>
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Email Sending Schedule</h1>
                <p className="text-gray-500 mt-1">Configure when and how often emails are sent from this account</p>
            </div>

            {/* Sending Hours */}
            <Card>
                <CardHeader>
                    <CardTitle>Sending Hours</CardTitle>
                    <CardDescription>Set the time window when emails can be sent</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="grid grid-cols-2 gap-6">
                        <div>
                            <label className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 block">Start Time</label>
                            <div className="relative">
                                <Input
                                    type="time"
                                    value={startTime}
                                    onChange={e => setStartTime(e.target.value)}
                                    className="pr-10"
                                />
                                <Clock className="absolute right-3 top-1/2 -trangray-y-1/2 h-4 w-4 text-gray-400" />
                            </div>
                        </div>
                        <div>
                            <label className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 block">End Time</label>
                            <div className="relative">
                                <Input
                                    type="time"
                                    value={endTime}
                                    onChange={e => setEndTime(e.target.value)}
                                    className="pr-10"
                                />
                                <Clock className="absolute right-3 top-1/2 -trangray-y-1/2 h-4 w-4 text-gray-400" />
                            </div>
                        </div>
                    </div>

                    <div>
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-3 block">Active Days</label>
                        <div className="flex gap-2">
                            {days.map((day, i) => (
                                <button
                                    key={day}
                                    onClick={() => toggleDay(dayKeys[i])}
                                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-all border ${activeDays.includes(dayKeys[i])
                                        ? 'bg-indigo-600 text-white border-indigo-600'
                                        : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:border-gray-300'
                                        }`}
                                >
                                    {activeDays.includes(dayKeys[i]) && <span className="mr-1">✓</span>}
                                    {day}
                                </button>
                            ))}
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Settings */}
            <Card>
                <CardHeader>
                    <CardTitle>Settings</CardTitle>
                    <CardDescription>Configure timezone and daily sending limits</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-2 gap-6">
                        <div>
                            <label className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 block">Timezone</label>
                            <Select value={timezone} onValueChange={setTimezone}>
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {timezones.map(tz => (
                                        <SelectItem key={tz.value} value={tz.value}>{tz.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div>
                            <label className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2 block">Daily Email Limit</label>
                            <Input
                                type="number"
                                value={dailyLimit}
                                onChange={e => setDailyLimit(parseInt(e.target.value) || 20)}
                                min={1}
                                max={2000}
                            />
                            <p className="text-xs text-gray-500 mt-1">Maximum emails to send per day (up to 2,000 for paid Google Workspace)</p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Gmail Limits Info */}
            <Card>
                <CardHeader className="cursor-pointer">
                    <div className="flex items-center justify-between">
                        <CardTitle>Gmail & Google Workspace Limits</CardTitle>
                        <ChevronDown className="h-5 w-5 text-gray-400" />
                    </div>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div>
                        <p className="font-medium text-gray-900 dark:text-white">Standard Gmail: 500 emails/day</p>
                        <p className="text-sm text-gray-500">Rolling 24-hour period limit for personal Gmail accounts.</p>
                    </div>
                    <div>
                        <p className="font-medium text-gray-900 dark:text-white">Google Workspace: 500-2,000 emails/day</p>
                        <p className="text-sm text-gray-500">Free trials limited to 500/day. Paid accounts can reach 2,000/day after $100 spent and 60 days.</p>
                    </div>
                    <p className="text-sm text-gray-500">
                        Each recipient counts as one email. Need help?{' '}
                        <a href="https://support.google.com/mail/answer/22839" target="_blank" rel="noopener noreferrer" className="text-indigo-600 hover:underline">
                            View Gmail limits
                        </a>{' '}
                        or{' '}
                        <a href="mailto:support@example.com" className="text-indigo-600 hover:underline">
                            contact support
                        </a>.
                    </p>
                </CardContent>
            </Card>

            {/* Action Buttons */}
            <div className="flex justify-end gap-3">
                <Button variant="outline" onClick={() => router.push(`/dashboard/email-accounts/${accountId}`)}>
                    Cancel
                </Button>
                <Button onClick={handleSave} disabled={saving}>
                    {saving ? 'Saving...' : 'Save Schedule'}
                </Button>
            </div>
        </div>
    );
}
