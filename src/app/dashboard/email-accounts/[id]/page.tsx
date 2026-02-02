'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
    ArrowLeft,
    Save,
    Mail,
    Clock,
    Flame,
    Globe,
    Trash2,
    AlertTriangle,
    CheckCircle2,
    Settings,
    BarChart3,
    Link2,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog';
import { useSession } from 'next-auth/react';

interface EmailAccount {
    id: string;
    email: string;
    displayName: string;
    provider: string;
    authType: string;
    dailyLimit: number;
    sentToday: number;
    isActive: boolean;
    isWarming: boolean;
    warmupDayCount: number;
    warmingEmailsSent: number;
    warmupTargetReply: number;
    warmupGradualIncrease: number;
    warmupMaxDaily: number;
    fromName: string | null;
    signature: string | null;
    sendRate: number;

    healthScore: string;
    language: string;
    dateFormat: string;
    timezone: string;
    trackingDomain: string | null;
    connectionStatus: string;
    createdAt: string;
}

// Schedule data removed

const timezones = [
    { value: 'America/New_York', label: 'Eastern Time (US & Canada)' },
    { value: 'America/Chicago', label: 'Central Time (US & Canada)' },
    { value: 'America/Denver', label: 'Mountain Time (US & Canada)' },
    { value: 'America/Los_Angeles', label: 'Pacific Time (US & Canada)' },
    { value: 'Europe/London', label: 'London' },
    { value: 'Europe/Paris', label: 'Paris' },
    { value: 'Asia/Dubai', label: 'Dubai' },
    { value: 'Asia/Singapore', label: 'Singapore' },
    { value: 'UTC', label: 'UTC' },
];

const languages = [
    { value: 'en', label: 'English' },
    { value: 'es', label: 'Spanish' },
    { value: 'fr', label: 'French' },
    { value: 'de', label: 'German' },
    { value: 'pt', label: 'Portuguese' },
];

const dateFormats = [
    { value: 'MM-DD-YYYY', label: 'MM-DD-YYYY' },
    { value: 'DD-MM-YYYY', label: 'DD-MM-YYYY' },
    { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
];

export default function EmailAccountDetailPage() {
    const params = useParams();
    const router = useRouter();
    const { data: session, status } = useSession();
    const user = session?.user;
    const authLoading = status === 'loading';
    const accountId = params.id as string;

    const [account, setAccount] = useState<EmailAccount | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);



    // Form states
    const [fromName, setFromName] = useState('');
    const [signature, setSignature] = useState('');
    const [dailyLimit, setDailyLimit] = useState(50);
    const [sendRate, setSendRate] = useState(1);
    const [isWarming, setIsWarming] = useState(false);
    const [warmupMaxDaily, setWarmupMaxDaily] = useState(30);
    const [warmupTargetReply, setWarmupTargetReply] = useState(30);
    const [warmupGradualIncrease, setWarmupGradualIncrease] = useState(1);
    const [language, setLanguage] = useState('en');
    const [dateFormat, setDateFormat] = useState('MM-DD-YYYY');
    const [timezone, setTimezone] = useState('America/New_York');
    const [imapPassword, setImapPassword] = useState('');



    const fetchAccount = useCallback(async () => {
        if (!user || !accountId) return;

        try {
            const response = await fetch(`/api/email-accounts/${accountId}`);
            const data = await response.json();
            if (data.success) {
                const acc = data.data;
                setAccount(acc);
                setFromName(acc.fromName || acc.displayName || '');
                setSignature(acc.signature || '');
                setDailyLimit(acc.dailyLimit);
                setSendRate(acc.sendRate || 1);
                setIsWarming(acc.isWarming);
                setWarmupMaxDaily(acc.warmupMaxDaily || 30);
                setWarmupTargetReply(acc.warmupTargetReply || 30);
                setWarmupGradualIncrease(acc.warmupGradualIncrease || 1);
                setLanguage(acc.language || 'en');
                setDateFormat(acc.dateFormat || 'MM-DD-YYYY');
                setTimezone(acc.timezone || 'America/New_York');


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

    const saveSettings = async (updates: Record<string, unknown>) => {
        if (!user || !accountId) return;
        setSaving(true);

        try {
            const response = await fetch(`/api/email-accounts/${accountId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updates),
            });
            const data = await response.json();
            if (data.success) {
                setAccount(data.data);
            }
        } catch (error) {
            console.error('Error saving settings:', error);
        } finally {
            setSaving(false);
        }
    };

    const saveImapPassword = async () => {
        if (!imapPassword.trim()) return;

        await saveSettings({
            imapPassword,
            imapHost: 'imap.gmail.com',
            imapPort: 993,
            imapUsername: account?.email,
            smtpPassword: imapPassword,  // Use same password for SMTP
            smtpHost: 'smtp.gmail.com',
            smtpPort: 587,
            smtpUsername: account?.email
        });

        setImapPassword('');  // Clear field after save
        alert('IMAP password saved and encrypted successfully!');
    };

    const handleDeactivate = async () => {
        await saveSettings({ isActive: !account?.isActive });
    };

    const handleDelete = async () => {
        if (!user || !accountId) return;

        try {
            await fetch(`/api/email-accounts/${accountId}`, {
                method: 'DELETE',
            });
            router.push('/dashboard/email-accounts');
        } catch (error) {
            console.error('Error deleting account:', error);
        }
    };

    if (loading || authLoading) {
        return (
            <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn pb-8">
                {/* Header Skeleton */}
                <div className="flex items-center gap-4">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <div className="flex-1 space-y-2">
                        <Skeleton className="h-8 w-64" />
                        <Skeleton className="h-4 w-48" />
                    </div>
                </div>

                {/* Account Information Skeleton */}
                <div className="rounded-xl border border-gray-200 bg-white">
                    <div className="p-6 border-b border-gray-200 flex justify-between">
                        <div className="space-y-2">
                            <Skeleton className="h-6 w-48" />
                            <Skeleton className="h-4 w-64" />
                        </div>
                        <div className="flex gap-2">
                            <Skeleton className="h-9 w-24" />
                            <Skeleton className="h-9 w-24" />
                        </div>
                    </div>
                    <div className="p-6 space-y-6">
                        <Skeleton className="h-5 w-48" />
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Skeleton className="h-4 w-32" />
                                <Skeleton className="h-6 w-full" />
                            </div>
                            <div className="space-y-2">
                                <Skeleton className="h-4 w-32" />
                                <Skeleton className="h-6 w-full" />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Skeleton className="h-4 w-32" />
                            <Skeleton className="h-10 w-full" />
                        </div>
                        <div className="space-y-2">
                            <Skeleton className="h-4 w-32" />
                            <Skeleton className="h-32 w-full" />
                        </div>
                    </div>
                </div>

                {/* Sending Schedule Skeleton */}
                <div className="rounded-xl border border-gray-200 bg-white p-6 space-y-6">
                    <div className="flex justify-between items-center">
                        <div className="space-y-2">
                            <Skeleton className="h-6 w-48" />
                            <Skeleton className="h-4 w-64" />
                        </div>
                        <Skeleton className="h-9 w-32" />
                    </div>
                    <div className="space-y-4">
                        {[1, 2, 3].map((i) => (
                            <Skeleton key={i} className="h-10 w-full" />
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    if (!account) {
        return (
            <div className="text-center py-12">
                <p className="text-gray-500">Account not found</p>
                <Button variant="outline" className="mt-4" onClick={() => router.push('/dashboard/email-accounts')}>
                    <ArrowLeft className="h-4 w-4 mr-2" />
                    Back to Accounts
                </Button>
            </div>
        );
    }

    const getProviderLabel = () => {
        if (account.authType === 'oauth') return 'Gmail (OAuth)';
        if (account.provider === 'gmail') return 'Gmail (App Password)';
        if (account.provider === 'outlook') return 'Outlook / Office 365';
        return 'Custom SMTP';
    };

    return (
        <div className="max-w-4xl mx-auto space-y-6 animate-fadeIn pb-8">
            {/* Header */}
            {/* Premium Header */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-gray-900 via-slate-800 to-gray-900 p-8 text-white shadow-2xl">
                <div className="absolute top-0 right-0 -mt-16 -mr-16 h-64 w-64 rounded-full bg-white/5 blur-3xl opacity-50 pointer-events-none"></div>
                <div className="absolute bottom-0 left-0 -mb-16 -ml-16 h-64 w-64 rounded-full bg-indigo-500/10 blur-3xl opacity-50 pointer-events-none"></div>

                <div className="relative z-10 space-y-6">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => router.push('/dashboard/email-accounts')}
                        className="text-gray-300 hover:text-white hover:bg-white/10 -ml-2 transition-colors"
                    >
                        <ArrowLeft className="h-4 w-4 mr-2" />
                        Back to Accounts
                    </Button>

                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                        <div className="flex items-center gap-4">
                            <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center shadow-lg ring-4 ring-white/10">
                                <span className="text-2xl font-bold text-white uppercase">
                                    {account.email.charAt(0)}
                                </span>
                            </div>
                            <div>
                                <h1 className="text-3xl font-bold text-white tracking-tight">{account.email}</h1>
                                <div className="flex items-center gap-2 mt-1 text-gray-300">
                                    <span className="flex items-center text-sm font-medium bg-white/10 px-2 py-0.5 rounded text-white border border-white/10">
                                        {getProviderLabel()}
                                    </span>
                                    <span className="text-gray-500">•</span>
                                    <span className="text-sm">{account.fromName || account.displayName}</span>
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-3">
                            {account.isActive ? (
                                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-200">
                                    <span className="relative flex h-2 w-2">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                                    </span>
                                    <span className="text-sm font-medium">Active</span>
                                </div>
                            ) : (
                                <Badge variant="destructive" className="px-3 py-1.5">Inactive</Badge>
                            )}
                            <Button
                                variant="outline"
                                onClick={handleDeactivate}
                                className="bg-white/10 border-white/20 text-white hover:bg-white/20 hover:text-white transition-all"
                            >
                                {account.isActive ? 'Deactivate' : 'Activate'}
                            </Button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Account Information */}
            <Card className="border-gray-200 shadow-sm overflow-hidden group hover:shadow-md transition-all duration-300">
                <CardHeader className="flex flex-row items-start justify-between bg-gray-50/50 border-b border-gray-100">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-gray-900">
                            <div className="p-2 bg-indigo-100 rounded-lg text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition-colors duration-300">
                                <Mail className="h-5 w-5" />
                            </div>
                            Account Information
                        </CardTitle>
                        <CardDescription>Basic account details and status</CardDescription>
                    </div>
                    <div className="flex items-center gap-3">
                        {/* Status controls moved to main header */}
                    </div>
                </CardHeader>
                <CardContent className="space-y-4">
                    <p className="text-sm text-gray-500">
                        {account.isActive ? 'Ready to send emails' : 'Account is deactivated'}
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="p-4 bg-gray-50 rounded-lg border border-gray-100">
                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Email Provider</label>
                            <div className="mt-1 flex items-center gap-2">
                                <Globe className="h-4 w-4 text-gray-400" />
                                <p className="font-medium text-gray-900">{getProviderLabel()}</p>
                            </div>
                        </div>
                        <div className="p-4 bg-gray-50 rounded-lg border border-gray-100">
                            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Email Address</label>
                            <div className="mt-1 flex items-center gap-2">
                                <Mail className="h-4 w-4 text-gray-400" />
                                <p className="font-medium text-gray-900">{account.email}</p>
                            </div>
                        </div>
                    </div>
                    <div>
                        <label className="text-sm font-medium text-gray-700">From Name</label>
                        <Input
                            value={fromName}
                            onChange={e => setFromName(e.target.value)}
                            onBlur={() => saveSettings({ fromName, displayName: fromName })}
                            placeholder="Display name for sent emails"
                            className="mt-1 w-full"
                        />
                        <p className="text-xs text-gray-500 mt-1">This name will appear in email recipients' inbox and in account lists</p>
                    </div>
                    <div>
                        <label className="text-sm font-medium text-gray-700">Email Signature</label>
                        <Textarea
                            value={signature}
                            onChange={e => setSignature(e.target.value)}
                            onBlur={() => saveSettings({ signature })}
                            placeholder="No email signature"
                            rows={4}
                            className="mt-1 w-full resize-none"
                        />
                    </div>
                </CardContent>
            </Card>

            {/* IMAP Configuration for OAuth Accounts */}
            {account.authType === 'oauth' && account.provider === 'gmail' && (
                <Card className="border-blue-200 shadow-sm overflow-hidden group hover:shadow-md transition-all duration-300">
                    <CardHeader className="bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-blue-100">
                        <CardTitle className="flex items-center gap-2 text-gray-900">
                            <div className="p-2 bg-white rounded-lg text-blue-600 shadow-sm">
                                <Settings className="h-5 w-5" />
                            </div>
                            IMAP Configuration (Optional)
                        </CardTitle>
                        <CardDescription className="text-blue-900/60">Add Gmail App Password for email syncing in Unibox</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="p-4 bg-blue-50/50 rounded-lg border border-blue-100">
                            <p className="text-sm text-gray-700 mb-3">
                                <strong>Why needed:</strong> OAuth allows campaign sending, but IMAP is needed to sync emails to Unibox for reply tracking.
                            </p>
                            <p className="text-xs text-gray-600 mb-2">1. Generate App Password: <a href="https://myaccount.google.com/apppasswords" target="_blank" className="text-blue-600 underline">myaccount.google.com/apppasswords</a></p>
                            <p className="text-xs text-gray-600">2. Paste it below and it will be encrypted and saved automatically</p>
                        </div>
                        <div>
                            <label className="text-sm font-medium text-gray-700">Gmail App Password</label>
                            <div className="flex gap-2 mt-1">
                                <Input
                                    type="password"
                                    value={imapPassword}
                                    onChange={e => setImapPassword(e.target.value)}
                                    placeholder="Enter 16-character app password"
                                    className="flex-1"
                                />
                                <Button
                                    onClick={saveImapPassword}
                                    disabled={!imapPassword.trim() || saving}
                                    className="bg-blue-600 hover:bg-blue-700"
                                >
                                    <Save className="h-4 w-4 mr-1" />
                                    {saving ? 'Saving...' : 'Save'}
                                </Button>
                            </div>
                            <p className="text-xs text-gray-500 mt-1">Password will be encrypted before saving to database</p>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Sending Configuration */}
            <Card className="border-gray-200 shadow-sm overflow-hidden group hover:shadow-md transition-all duration-300">
                <CardHeader className="bg-gray-50/50 border-b border-gray-100">
                    <CardTitle className="flex items-center gap-2 text-gray-900">
                        <div className="p-2 bg-slate-100 rounded-lg text-slate-600 group-hover:bg-slate-800 group-hover:text-white transition-colors duration-300">
                            <Settings className="h-5 w-5" />
                        </div>
                        Sending Configuration
                    </CardTitle>
                    <CardDescription>Configure daily limits and sending rates</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div>
                            <label className="text-sm font-medium text-gray-700">Daily Limit</label>
                            <Input
                                type="number"
                                value={dailyLimit}
                                onChange={e => setDailyLimit(parseInt(e.target.value) || 50)}
                                onBlur={() => saveSettings({ dailyLimit })}
                                className="mt-1 w-full"
                            />
                            <p className="text-xs text-gray-500 mt-1">Maximum emails to send per day from this account</p>
                        </div>
                        <div>
                            <label className="text-sm font-medium text-gray-700">Send Rate</label>
                            <Select value={sendRate.toString()} onValueChange={v => { setSendRate(parseInt(v)); saveSettings({ sendRate: parseInt(v) }); }}>
                                <SelectTrigger className="mt-1 w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="1">1 email at a time</SelectItem>
                                    <SelectItem value="2">2 emails at a time</SelectItem>
                                    <SelectItem value="3">3 emails at a time</SelectItem>
                                </SelectContent>
                            </Select>
                            <p className="text-xs text-gray-500 mt-1">Number of emails to send in each batch</p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Email Warming */}
            <Card className="border-orange-100 shadow-sm overflow-hidden group hover:shadow-md transition-all duration-300">
                <CardHeader className="bg-gradient-to-r from-orange-50 to-amber-50 border-b border-orange-100">
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle className="flex items-center gap-2 text-gray-900">
                                <div className="p-2 bg-white rounded-lg text-orange-500 shadow-sm group-hover:scale-110 transition-transform duration-300">
                                    <Flame className="h-5 w-5 fill-orange-500" />
                                </div>
                                Email Warming
                            </CardTitle>
                            <CardDescription className="text-orange-900/60 mt-1">Build sender reputation through AI-generated engagement</CardDescription>
                        </div>
                        <Switch
                            checked={isWarming}
                            onCheckedChange={v => { setIsWarming(v); saveSettings({ isWarming: v }); }}
                            className="data-[state=checked]:bg-orange-500"
                        />
                    </div>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="flex items-center justify-between p-4 bg-white rounded-xl border border-orange-100 shadow-sm mb-6">
                        <div className="flex items-center gap-3">
                            <span className="font-medium text-gray-900">Warming Status</span>
                            {isWarming ? (
                                <Badge className="bg-orange-100 text-orange-700 border-orange-200">
                                    <Flame className="h-3 w-3 mr-1" />
                                    Active Warming
                                </Badge>
                            ) : (
                                <Badge variant="secondary">Disabled</Badge>
                            )}
                        </div>
                    </div>
                    <p className="text-sm text-gray-500">
                        {isWarming ? `Actively building reputation (Day ${account.warmupDayCount})` : 'Enable to start building sender reputation'}
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div>
                            <label className="text-sm font-medium text-gray-700">Daily Warming Emails</label>
                            <Input
                                type="number"
                                value={warmupMaxDaily}
                                onChange={e => setWarmupMaxDaily(parseInt(e.target.value) || 30)}
                                onBlur={() => saveSettings({ warmupMaxDaily })}
                                className="mt-1 w-full"
                            />
                        </div>
                        <div>
                            <label className="text-sm font-medium text-gray-700">Target Reply Rate</label>
                            <Input
                                type="number"
                                value={warmupTargetReply}
                                onChange={e => setWarmupTargetReply(parseInt(e.target.value) || 30)}
                                onBlur={() => saveSettings({ warmupTargetReply })}
                                className="mt-1 w-full"
                            />
                        </div>
                        <div>
                            <label className="text-sm font-medium text-gray-700">Gradual Increase</label>
                            <Input
                                type="number"
                                value={warmupGradualIncrease}
                                onChange={e => setWarmupGradualIncrease(parseInt(e.target.value) || 1)}
                                onBlur={() => saveSettings({ warmupGradualIncrease })}
                                className="mt-1 w-full"
                            />
                        </div>
                    </div>
                    <Button variant="outline">
                        <BarChart3 className="h-4 w-4 mr-2" />
                        View Warming Stats
                    </Button>
                </CardContent>
            </Card>

            {/* Tracking Domain */}
            <Card className="border-gray-200 shadow-sm overflow-hidden group hover:shadow-md transition-all duration-300">
                <CardHeader className="flex flex-row items-center justify-between bg-gray-50/50 border-b border-gray-100">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-gray-900">
                            <div className="p-2 bg-blue-100 rounded-lg text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors duration-300">
                                <Link2 className="h-5 w-5" />
                            </div>
                            Tracking Domain
                        </CardTitle>
                        <CardDescription>Custom domain for email tracking links</CardDescription>
                    </div>
                    <Button variant="outline" className="shadow-sm border-gray-200" onClick={() => router.push(`/dashboard/email-accounts/${accountId}/tracking`)}>Manage Domains</Button>
                </CardHeader>
                <CardContent>
                    <p className="text-gray-500">
                        {account.trackingDomain || 'Using default tracking domain'}
                    </p>
                </CardContent>
            </Card>

            {/* Localization */}
            <Card className="border-gray-200 shadow-sm overflow-hidden group hover:shadow-md transition-all duration-300">
                <CardHeader className="bg-gray-50/50 border-b border-gray-100">
                    <CardTitle className="flex items-center gap-2 text-gray-900">
                        <div className="p-2 bg-violet-100 rounded-lg text-violet-600 group-hover:bg-violet-600 group-hover:text-white transition-colors duration-300">
                            <Globe className="h-5 w-5" />
                        </div>
                        Localization
                    </CardTitle>
                    <CardDescription>Language and format preferences</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div>
                            <label className="text-sm font-medium text-gray-700">Language</label>
                            <Select value={language} onValueChange={v => { setLanguage(v); saveSettings({ language: v }); }}>
                                <SelectTrigger className="mt-1 w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {languages.map(lang => (
                                        <SelectItem key={lang.value} value={lang.value}>{lang.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div>
                            <label className="text-sm font-medium text-gray-700">Date Format</label>
                            <Select value={dateFormat} onValueChange={v => { setDateFormat(v); saveSettings({ dateFormat: v }); }}>
                                <SelectTrigger className="mt-1 w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {dateFormats.map(fmt => (
                                        <SelectItem key={fmt.value} value={fmt.value}>{fmt.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div>
                            <label className="text-sm font-medium text-gray-700">Timezone</label>
                            <Select value={timezone} onValueChange={v => { setTimezone(v); saveSettings({ timezone: v }); }}>
                                <SelectTrigger className="mt-1 w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {timezones.map(tz => (
                                        <SelectItem key={tz.value} value={tz.value}>{tz.label}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Danger Zone */}
            <Card className="border-red-200">
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-red-600">
                        <AlertTriangle className="h-5 w-5" />
                        Danger Zone
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center justify-between p-4 bg-red-50 rounded-lg border border-red-200">
                        <div>
                            <p className="font-medium text-red-700">Delete Email Account</p>
                            <p className="text-sm text-red-600/70">
                                Accounts with campaigns will be deactivated to preserve data. Unused accounts will be permanently deleted.
                            </p>
                        </div>
                        <Button variant="destructive" onClick={() => setIsDeleteDialogOpen(true)}>
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete Account
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {/* Delete Confirmation Dialog */}


            <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Email Account</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete <strong>{account.email}</strong>? This action cannot be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>Cancel</Button>
                        <Button variant="destructive" onClick={handleDelete}>
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete Account
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
