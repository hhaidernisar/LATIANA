'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
    Mail,
    Plus,
    Search,
    CheckCircle2,
    XCircle,
    AlertCircle,
    Flame,
    Trash2,
    RefreshCcw,
    History,
    ChevronDown,
    Shield,
    Info, // Added Info icon
    Globe
} from 'lucide-react';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import { useToast } from "@/components/ui/use-toast";
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
    warmupMaxDaily: number;
    healthScore: string;
    connectionStatus: string;
    lastConnectionTest?: string;
    createdAt: string;
}

const providerPresets = {
    gmail: { smtp: { host: 'smtp.gmail.com', port: 587, secure: false }, imap: { host: 'imap.gmail.com', port: 993, secure: true } },
    outlook: { smtp: { host: 'smtp.office365.com', port: 587, secure: false }, imap: { host: 'outlook.office365.com', port: 993, secure: true } },
    custom: { smtp: { host: '', port: 587, secure: false }, imap: { host: '', port: 993, secure: true } },
};

export default function EmailAccountsPage() {
    const router = useRouter();
    const { toast } = useToast();

    const { data: session, status } = useSession();
    const user = session?.user;
    const authLoading = status === 'loading';
    const [accounts, setAccounts] = useState<EmailAccount[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [bulkWarmingValue, setBulkWarmingValue] = useState(20);
    const [formLoading, setFormLoading] = useState(false);
    const [checkingAccounts, setCheckingAccounts] = useState(false);

    // Form state for adding new account
    const [formData, setFormData] = useState({
        email: '',
        displayName: '',
        provider: 'gmail' as 'gmail' | 'outlook' | 'custom',
        smtp: { host: '', port: 587, secure: false, username: '', password: '' },
        imap: { host: '', port: 993, secure: true, username: '', password: '' },
        dailyLimit: 50,
    });

    const fetchAccounts = useCallback(async () => {
        if (!user) return;

        try {
            const response = await fetch(`/api/email-accounts?workspaceId=${user.id}`);
            const data = await response.json();
            if (Array.isArray(data)) {
                setAccounts(data);
            } else if (data.success && Array.isArray(data.data)) {
                setAccounts(data.data);
            }
        } catch (error) {
            console.error('Error fetching accounts:', error);
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        fetchAccounts();
    }, [fetchAccounts]);

    // Auto-refresh every 15 seconds for real-time stats updates
    useEffect(() => {
        const interval = setInterval(() => {
            fetchAccounts();
        }, 15000); // 15 seconds

        return () => clearInterval(interval);
    }, [fetchAccounts]);


    const handleProviderChange = (provider: 'gmail' | 'outlook' | 'custom') => {
        const preset = providerPresets[provider];
        setFormData({
            ...formData,
            provider,
            smtp: { ...formData.smtp, ...preset.smtp },
            imap: { ...formData.imap, ...preset.imap },
        });
    };

    const handleAddAccount = async () => {
        if (!user) return;
        setFormLoading(true);

        try {
            const response = await fetch('/api/email-accounts', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...formData, workspaceId: user.id }),
            });
            const data = await response.json();
            if (data.success) {
                setIsAddDialogOpen(false);
                fetchAccounts();
                setFormData({
                    email: '', displayName: '', provider: 'gmail',
                    smtp: { host: 'smtp.gmail.com', port: 587, secure: false, username: '', password: '' },
                    imap: { host: 'imap.gmail.com', port: 993, secure: true, username: '', password: '' },
                    dailyLimit: 50,
                });
            }
        } catch (error) {
            console.error('Error adding account:', error);
        } finally {
            setFormLoading(false);
        }
    };

    const handleBulkAction = async (action: string, data?: Record<string, unknown>) => {
        if (!user || selectedIds.length === 0) return;

        try {
            const response = await fetch('/api/email-accounts/bulk', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action, accountIds: selectedIds, data }),
            });
            const result = await response.json();
            if (result.success) {
                setSelectedIds([]);
                fetchAccounts();
                if (action === 'delete') setIsDeleteDialogOpen(false);
            }
        } catch (error) {
            console.error('Bulk action error:', error);
        }
    };

    const handleCheckAllAccounts = async () => {
        if (!user) return;
        setCheckingAccounts(true);
        let successCount = 0;
        let failCount = 0;
        const errors: string[] = [];

        console.log('Starting health check. Total accounts:', accounts.length);

        try {
            for (const account of accounts) {
                console.log(`Checking account: ${account.email} (${account.id})`);
                try {
                    const response = await fetch('/api/email-accounts/test', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ accountId: account.id }),
                    });
                    const result = await response.json();
                    console.log(`Result for ${account.email}:`, result);

                    if (result.success) {
                        successCount++;
                    } else {
                        failCount++;
                        if (result.error) errors.push(`${account.email}: ${result.error}`);
                    }
                } catch (e) {
                    console.error(`Exception checking ${account.email}:`, e);
                    failCount++;
                    errors.push(`${account.email}: Network/Server Error`);
                }
            }
            fetchAccounts();

            console.log('Health check complete:', { successCount, failCount, errors });

            if (failCount === 0 && successCount === 0) {
                toast({
                    title: "No Accounts Tested",
                    description: "No accounts were found to test.",
                    variant: "default",
                });
            } else {
                toast({
                    title: `Test Connection Complete`,
                    description: (
                        <div className="flex flex-col gap-1">
                            <p>Connected: {successCount} | Failed: {failCount}</p>
                            {errors.length > 0 && (
                                <div className="text-xs opacity-90 mt-1 max-h-24 overflow-y-auto">
                                    {errors.slice(0, 3).map((err, i) => (
                                        <p key={i}>• {err}</p>
                                    ))}
                                    {errors.length > 3 && <p>• +{errors.length - 3} more errors</p>}
                                </div>
                            )}
                        </div>
                    ),
                    variant: failCount > 0 ? "destructive" : "default",
                });
            }

        } catch (error) {
            console.error('Error checking accounts:', error);
            toast({
                title: "Test Failed",
                description: "An error occurred while testing account connections.",
                variant: "destructive",
            });
        } finally {
            setCheckingAccounts(false);
        }
    };

    const connectGmail = async () => {
        if (!user) return;
        try {
            const response = await fetch('/api/email-accounts/google', {
            });
            const data = await response.json();
            if (data.authUrl) {
                window.location.href = data.authUrl;
            }
        } catch (error) {
            console.error('Error initiating OAuth:', error);
        }
    };

    const connectOutlook = async () => {
        if (!user) return;
        try {
            const response = await fetch('/api/email-accounts/outlook', {
            });
            const data = await response.json();
            if (data.authUrl) {
                window.location.href = data.authUrl;
            } else if (data.error) {
                toast({ title: "Error", description: data.error, variant: "destructive" });
            }
        } catch (error) {
            console.error('Error initiating Outlook OAuth:', error);
            toast({ title: "Error", description: "Failed to initiate connection", variant: "destructive" });
        }
    };

    const handleReconnect = async (account: EmailAccount) => {
        if (account.authType === 'oauth' && account.provider === 'gmail') {
            await connectGmail();
        } else if (account.authType === 'oauth' && account.provider === 'outlook') {
            await connectOutlook();
        } else if (account.provider === 'gmail' || account.provider === 'outlook' && account.authType === 'oauth') {
            if (account.provider === 'gmail') await connectGmail();
            if (account.provider === 'outlook') await connectOutlook();
        } else {
            // For SMTP, redirect to detail page to edit settings
            router.push(`/dashboard/email-accounts/${account.id}`);
            toast({
                title: "Update Credentials",
                description: "Please update your SMTP settings to reconnect.",
            });
        }
    };

    const toggleSelectAll = () => {
        if (selectedIds.length === filteredAccounts.length) {
            setSelectedIds([]);
        } else {
            setSelectedIds(filteredAccounts.map(a => a.id));
        }
    };

    const toggleSelect = (id: string) => {
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        );
    };

    const filteredAccounts = accounts.filter(a =>
        a.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.displayName.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const activeAccounts = filteredAccounts.filter(a => a.isActive);
    const inactiveAccounts = filteredAccounts.filter(a => !a.isActive);

    const getProviderLabel = (account: EmailAccount) => {
        if (account.authType === 'oauth') return 'Gmail OAuth';
        if (account.provider === 'gmail') return 'Gmail SMTP';
        if (account.provider === 'outlook') return 'Microsoft';
        return 'Custom SMTP';
    };

    const getHealthBadge = (account: EmailAccount) => {
        const sent = account.warmingEmailsSent || 0;
        if (sent >= 200) {
            return <Badge className="bg-emerald-100 text-emerald-700 ">Good</Badge>;
        }
        if (sent >= 51) {
            return <Badge className="bg-amber-100 text-amber-700 ">Average</Badge>;
        }
        return <Badge className="bg-gray-100 text-gray-600 ">New</Badge>;
    };

    const getStatusIcon = (account: EmailAccount) => {
        if (account.connectionStatus === 'connected') {
            return (
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger>
                            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>Connected</p>
                            {account.lastConnectionTest && <p className="text-xs text-gray-400">Last checked: {new Date(account.lastConnectionTest).toLocaleString()}</p>}
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            );
        }
        if (account.connectionStatus === 'error') {
            return (
                <TooltipProvider>
                    <Tooltip>
                        <TooltipTrigger>
                            <XCircle className="h-4 w-4 text-red-500" />
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>Connection Error. Please reconnect account.</p>
                            {account.lastConnectionTest && <p className="text-xs text-gray-400">checked: {new Date(account.lastConnectionTest).toLocaleString()}</p>}
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            );
        }
        return <AlertCircle className="h-4 w-4 text-amber-500" />;
    };

    const renderAccountRow = (account: EmailAccount) => (
        <tr
            key={account.id}
            className="border-b border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer"
            onClick={() => router.push(`/dashboard/email-accounts/${account.id}`)}
        >
            <td className="p-4" onClick={e => e.stopPropagation()}>
                <input
                    type="checkbox"
                    checked={selectedIds.includes(account.id)}
                    onChange={() => toggleSelect(account.id)}
                    className="rounded border-gray-300 "
                />
            </td>
            <td className="p-4">
                <div className="flex items-center gap-3">
                    {getStatusIcon(account)}
                    <div>
                        <p className="font-medium text-gray-900 ">{account.email}</p>
                        <p className="text-sm text-gray-500">{account.displayName}</p>
                    </div>
                </div>
            </td>
            <td className="p-4">
                <Badge variant="outline">{getProviderLabel(account)}</Badge>
            </td>
            <td className="p-4">
                <span className="text-gray-900 font-medium">{account.sentToday}</span>
                <span className="text-gray-500"> of {account.dailyLimit}</span>
            </td>
            <td className="p-4">
                {account.isWarming ? (
                    <Badge className="bg-orange-100 text-orange-700 ">
                        <Flame className="h-3 w-3 mr-1" />
                        Enabled ({account.warmupMaxDaily || 30}/day)
                    </Badge>
                ) : (
                    <Badge variant="secondary">Disabled</Badge>
                )}
            </td>
            <td className="p-4 text-center">
                {account.warmingEmailsSent || 0}
            </td>
            <td className="p-4">
                <div className="flex items-center gap-2">
                    {getHealthBadge(account)}
                    {account.connectionStatus === 'error' && (
                        <Button
                            size="sm"
                            variant="destructive"
                            className="h-7 px-2 text-xs"
                            onClick={(e) => {
                                e.stopPropagation();
                                handleReconnect(account);
                            }}
                        >
                            Reconnect
                        </Button>
                    )}
                </div>
            </td>
        </tr>
    );

    if (loading || authLoading) {
        return (
            <div className="space-y-6 animate-fadeIn">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
                    <div>
                        <Skeleton className="h-8 w-48 mb-2" />
                        <Skeleton className="h-4 w-64" />
                    </div>
                    <div className="flex gap-2">
                        <Skeleton className="h-10 w-32" />
                        <Skeleton className="h-10 w-24" />
                        <Skeleton className="h-10 w-32" />
                    </div>
                </div>

                <div className="relative max-w-md">
                    <Skeleton className="h-10 w-full" />
                </div>

                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <div className="p-6 border-b border-gray-200">
                        <Skeleton className="h-6 w-48" />
                    </div>
                    <div className="p-4 space-y-4">
                        {[1, 2, 3].map((i) => (
                            <Skeleton key={i} className="h-16 w-full" />
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fadeIn">
            {/* Header */}
            {/* Premium Header */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-violet-600 via-indigo-600 to-purple-600 p-8 text-white shadow-2xl">
                <div className="absolute top-0 right-0 -mt-16 -mr-16 h-64 w-64 rounded-full bg-white/10 blur-3xl opacity-50 pointer-events-none"></div>
                <div className="absolute bottom-0 left-0 -mb-16 -ml-16 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl opacity-50 pointer-events-none"></div>

                <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div className="space-y-2">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 bg-white/20 backdrop-blur-md rounded-xl ring-1 ring-white/30 shadow-lg">
                                <Mail className="h-6 w-6 text-white" />
                            </div>
                            <h1 className="text-3xl font-bold tracking-tight text-white drop-shadow-sm">Email Accounts</h1>
                        </div>
                        <p className="text-indigo-100 text-lg max-w-xl font-medium leading-relaxed">
                            Manage your sending accounts, monitor reputation, and configure warming settings.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <Button
                            variant="secondary"
                            className="bg-white/10 text-white hover:bg-white/20 border-white/20 backdrop-blur-md transition-all duration-300 hover:scale-105 active:scale-95 shadow-lg"
                            onClick={handleCheckAllAccounts}
                            disabled={checkingAccounts}
                        >
                            <RefreshCcw className={`h-4 w-4 mr-2 ${checkingAccounts ? 'animate-spin' : ''}`} />
                            Test Connection
                        </Button>
                        <Button
                            onClick={() => setIsAddDialogOpen(true)}
                            className="bg-white text-indigo-600 hover:bg-indigo-50 border-0 shadow-xl transition-all duration-300 hover:scale-105 active:scale-95 font-semibold"
                        >
                            <Plus className="h-4 w-4 mr-2" />
                            Connect Account
                        </Button>
                    </div>
                </div>
            </div>

            {/* Search */}
            {/* Search and Filters */}
            <div className="flex flex-col sm:flex-row gap-4 items-center justify-between bg-white/50 backdrop-blur-sm p-4 rounded-2xl border border-gray-100 shadow-sm">
                <div className="relative w-full sm:w-96 group">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <Search className="h-4 w-4 text-gray-400 group-focus-within:text-indigo-500 transition-colors" />
                    </div>
                    <Input
                        placeholder="Search by email or name..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        className="pl-10 h-10 bg-white border-gray-200 focus:border-indigo-500 focus:ring-indigo-500/20 rounded-xl transition-all shadow-sm group-hover:border-indigo-300 pointer-events-auto"
                    />
                </div>
                {/* Add filters here if needed later */}
            </div>

            {/* Bulk Actions Toolbar */}
            {selectedIds.length > 0 && (
                <div className="flex flex-col sm:flex-row items-center gap-4 p-4 bg-gradient-to-r from-indigo-50 to-purple-50 rounded-2xl border border-indigo-100 shadow-sm animate-in fade-in slide-in-from-top-2">
                    <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                            {selectedIds.length}
                        </span>
                        <span className="font-medium text-indigo-900">
                            Selected
                        </span>
                    </div>
                    <div className="h-8 w-px bg-indigo-200 hidden sm:block" />
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-indigo-100 shadow-sm">
                            <span className="text-sm font-medium text-gray-600 flex items-center gap-1">
                                Warming:
                            </span>
                            <Input
                                type="number"
                                value={bulkWarmingValue}
                                onChange={e => setBulkWarmingValue(parseInt(e.target.value) || 0)}
                                className="w-16 h-7 text-center border-gray-200 focus:ring-0 focus:border-indigo-500"
                                min={1}
                                max={50}
                            />
                            <span className="text-xs text-gray-400">/day</span>
                        </div>
                        <Button
                            size="sm"
                            className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
                            onClick={() => handleBulkAction('update_warming', { warmupMaxDaily: bulkWarmingValue })}
                        >
                            <Flame className="h-3.5 w-3.5 mr-1.5" />
                            Enable Warming
                        </Button>
                    </div>
                    <div className="flex-1" />
                    <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => setIsDeleteDialogOpen(true)}
                        className="shadow-sm hover:bg-red-600"
                    >
                        <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                        Delete
                    </Button>
                </div>
            )}

            {/* Active Accounts Grid */}
            {activeAccounts.length > 0 && (
                <div className="space-y-4">
                    <div className="flex items-center gap-2 px-1">
                        <div className="h-8 w-8 rounded-lg bg-emerald-100 flex items-center justify-center">
                            <Shield className="h-4 w-4 text-emerald-600" />
                        </div>
                        <h2 className="font-bold text-gray-900 text-lg">Active Accounts</h2>
                        <Badge variant="secondary" className="ml-2 bg-gray-100 text-gray-600 border-0">{activeAccounts.length}</Badge>
                    </div>

                    <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-white/20 shadow-xl ring-1 ring-black/5 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead className="bg-gray-50/50 border-b border-gray-100">
                                    <tr>
                                        <th className="p-4 w-12 text-center">
                                            <input
                                                type="checkbox"
                                                checked={selectedIds.length === filteredAccounts.length && filteredAccounts.length > 0}
                                                onChange={toggleSelectAll}
                                                className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 transition-all cursor-pointer"
                                            />
                                        </th>
                                        <th className="p-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Account</th>
                                        <th className="p-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Provider</th>
                                        <th className="p-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Daily Usage</th>
                                        <th className="p-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Warming</th>
                                        <th className="p-4 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">Sent</th>
                                        <th className="p-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Health / Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-50">
                                    {activeAccounts.map(renderAccountRow)}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Inactive Accounts Grid */}
            {inactiveAccounts.length > 0 && (
                <div className="space-y-4 pt-4">
                    <div className="flex items-center gap-2 px-1">
                        <div className="h-8 w-8 rounded-lg bg-red-100 flex items-center justify-center">
                            <XCircle className="h-4 w-4 text-red-600" />
                        </div>
                        <h2 className="font-bold text-gray-900 text-lg">Inactive Accounts</h2>
                        <Badge variant="secondary" className="ml-2 bg-gray-100 text-gray-600 border-0">{inactiveAccounts.length}</Badge>
                    </div>

                    <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-white/20 shadow-xl ring-1 ring-black/5 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead className="bg-gray-50/50 border-b border-gray-100">
                                    <tr>
                                        <th className="p-4 w-12 text-center">
                                            <input type="checkbox" className="rounded border-gray-300 text-gray-400" disabled />
                                        </th>
                                        <th className="p-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Account</th>
                                        <th className="p-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Provider</th>
                                        <th className="p-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                                        <th className="p-4 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">Health</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-50">
                                    {inactiveAccounts.map(account => (
                                        <tr
                                            key={account.id}
                                            className="hover:bg-gray-50/50 transition-colors cursor-pointer group"
                                            onClick={() => router.push(`/dashboard/email-accounts/${account.id}`)}
                                        >
                                            <td className="p-4 text-center" onClick={e => e.stopPropagation()}>
                                                <input
                                                    type="checkbox"
                                                    checked={selectedIds.includes(account.id)}
                                                    onChange={() => toggleSelect(account.id)}
                                                    className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 transition-all cursor-pointer opacity-50 group-hover:opacity-100"
                                                />
                                            </td>
                                            <td className="p-4">
                                                <div className="flex items-center gap-3 opacity-60 group-hover:opacity-100 transition-opacity">
                                                    <div>
                                                        <p className="font-medium text-gray-900">{account.email}</p>
                                                        <p className="text-xs text-gray-500">{account.displayName}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="p-4">
                                                <Badge variant="outline" className="opacity-60">{getProviderLabel(account)}</Badge>
                                            </td>
                                            <td className="p-4">
                                                <div className="flex items-center gap-2">
                                                    <Badge variant="destructive" className="bg-red-50 text-red-600 border-red-100 hover:bg-red-100">Inactive</Badge>
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-7 px-2 text-xs border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleReconnect(account);
                                                        }}
                                                    >
                                                        Reconnect
                                                    </Button>
                                                </div>
                                            </td>
                                            <td className="p-4 text-center">
                                                {getHealthBadge(account)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Empty State */}
            {accounts.length === 0 && (
                <div className="text-center py-12 bg-white rounded-xl border border-gray-200 ">
                    <Mail className="h-12 w-12 text-gray-300 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">No email accounts</h3>
                    <p className="text-gray-500 mb-4">Add your first email account to start sending campaigns</p>
                    <div className="flex justify-center gap-3">
                        <Button variant="outline" onClick={connectGmail}>
                            <Mail className="h-4 w-4 mr-2" />
                            Connect Gmail
                        </Button>
                        <Button onClick={() => setIsAddDialogOpen(true)}>
                            <Plus className="h-4 w-4 mr-2" />
                            Add Account
                        </Button>
                    </div>
                </div>
            )}

            {/* Add Account Dialog */}
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                <DialogContent className="max-w-lg max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden rounded-2xl border-0 shadow-2xl">
                    <DialogHeader className="p-8 bg-gradient-to-r from-violet-600 to-indigo-600 text-white">
                        <div className="flex items-center gap-3 mb-2">
                            <div className="p-2 bg-white/20 backdrop-blur-sm rounded-lg">
                                <Plus className="h-5 w-5 text-white" />
                            </div>
                            <DialogTitle className="text-2xl font-bold text-white">Add Email Account</DialogTitle>
                        </div>
                        <DialogDescription className="text-indigo-100/80 text-base">Connect a new email account using Gmail OAuth or SMTP to start sending campaigns.</DialogDescription>
                    </DialogHeader>

                    <div className="p-8 space-y-6 bg-white overflow-y-auto flex-1">
                        <div className="flex gap-4 flex-col sm:flex-row">
                            <Button
                                variant="outline"
                                className="flex-1 py-6 border-indigo-100 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-600 transition-all group"
                                onClick={connectGmail}
                            >
                                <div className="flex items-center gap-3">
                                    <div className="bg-red-50 p-2 rounded-full group-hover:bg-red-100 transition-colors">
                                        <Mail className="h-5 w-5 text-red-600" />
                                    </div>
                                    <div className="text-left">
                                        <span className="block font-semibold text-gray-900 group-hover:text-indigo-700">Connect Gmail</span>
                                        <span className="block text-xs text-gray-500">Recommended (OAuth)</span>
                                    </div>
                                </div>
                            </Button>
                            <Button
                                variant="outline"
                                className="flex-1 py-6 border-blue-100 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-600 transition-all group"
                                onClick={connectOutlook}
                            >
                                <div className="flex items-center gap-3">
                                    <div className="bg-blue-50 p-2 rounded-full group-hover:bg-blue-100 transition-colors">
                                        <Mail className="h-5 w-5 text-blue-600" />
                                    </div>
                                    <div className="text-left">
                                        <span className="block font-semibold text-gray-900 group-hover:text-blue-700">Connect Outlook</span>
                                        <span className="block text-xs text-gray-500">Microsoft 365 (OAuth)</span>
                                    </div>
                                </div>
                            </Button>
                        </div>

                        <div className="relative py-2">
                            <div className="absolute inset-0 flex items-center">
                                <span className="w-full border-t border-gray-100 " />
                            </div>
                            <div className="relative flex justify-center text-xs uppercase">
                                <span className="bg-white px-3 text-gray-400 font-medium tracking-wider">Or Manual Connection</span>
                            </div>
                        </div>

                        <div className="space-y-5">
                            <div className="space-y-2">
                                <label className="text-sm font-semibold text-gray-700">Provider Type</label>
                                <Select value={formData.provider} onValueChange={(v) => handleProviderChange(v as 'gmail' | 'outlook' | 'custom')}>
                                    <SelectTrigger className="h-11 border-gray-200 focus:ring-indigo-500 focus:border-indigo-500 bg-gray-50/50">
                                        <div className="flex items-center gap-2">
                                            {formData.provider === 'gmail' && <Mail className="h-4 w-4 text-red-500" />}
                                            {formData.provider === 'outlook' && <Mail className="h-4 w-4 text-blue-500" />}
                                            {formData.provider === 'custom' && <Globe className="h-4 w-4 text-gray-500" />}
                                            <SelectValue />
                                        </div>
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="gmail">Gmail</SelectItem>
                                        <SelectItem value="outlook">Outlook/Microsoft 365</SelectItem>
                                        <SelectItem value="custom">Custom SMTP</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-sm font-medium text-gray-600">Email Address</label>
                                    <Input
                                        placeholder="name@company.com"
                                        type="email"
                                        value={formData.email}
                                        onChange={e => setFormData({ ...formData, email: e.target.value })}
                                        className="h-10"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm font-medium text-gray-600">Display Name</label>
                                    <Input
                                        placeholder="John Doe"
                                        value={formData.displayName}
                                        onChange={e => setFormData({ ...formData, displayName: e.target.value })}
                                        className="h-10"
                                    />
                                </div>
                            </div>

                            {/* SMTP Settings */}
                            <div className="space-y-3 p-4 bg-gray-50 rounded-xl border border-gray-100">
                                <div className="flex items-center gap-2 mb-1">
                                    <Flame className="h-4 w-4 text-amber-500" />
                                    <h4 className="text-sm font-semibold text-gray-900">SMTP Configuration</h4>
                                </div>
                                <div className="grid grid-cols-3 gap-3">
                                    <div className="col-span-2">
                                        <Input
                                            placeholder="smtp.example.com"
                                            value={formData.smtp.host}
                                            onChange={e => setFormData({ ...formData, smtp: { ...formData.smtp, host: e.target.value } })}
                                            className="bg-white"
                                        />
                                    </div>
                                    <div className="col-span-1">
                                        <Input
                                            placeholder="587"
                                            type="number"
                                            value={formData.smtp.port}
                                            onChange={e => setFormData({ ...formData, smtp: { ...formData.smtp, port: parseInt(e.target.value) || 587 } })}
                                            className="bg-white"
                                        />
                                    </div>
                                </div>
                                <Input
                                    placeholder="SMTP Password"
                                    type="password"
                                    value={formData.smtp.password}
                                    onChange={e => setFormData({ ...formData, smtp: { ...formData.smtp, password: e.target.value } })}
                                    className="bg-white"
                                />
                            </div>

                            {/* IMAP Settings */}
                            <div className="space-y-3 p-4 bg-gray-50 rounded-xl border border-gray-100">
                                <div className="flex items-center gap-2 mb-1">
                                    <Mail className="h-4 w-4 text-indigo-500" />
                                    <h4 className="text-sm font-semibold text-gray-900">IMAP Configuration</h4>
                                </div>
                                <div className="grid grid-cols-3 gap-3">
                                    <div className="col-span-2">
                                        <Input
                                            placeholder="imap.example.com"
                                            value={formData.imap.host}
                                            onChange={e => setFormData({ ...formData, imap: { ...formData.imap, host: e.target.value } })}
                                            className="bg-white"
                                        />
                                    </div>
                                    <div className="col-span-1">
                                        <Input
                                            placeholder="993"
                                            type="number"
                                            value={formData.imap.port}
                                            onChange={e => setFormData({ ...formData, imap: { ...formData.imap, port: parseInt(e.target.value) || 993 } })}
                                            className="bg-white"
                                        />
                                    </div>
                                </div>
                                <Input
                                    placeholder="IMAP Password"
                                    type="password"
                                    value={formData.imap.password}
                                    onChange={e => setFormData({ ...formData, imap: { ...formData.imap, password: e.target.value } })}
                                    className="bg-white"
                                />
                                <p className="text-xs text-gray-500 pt-1">Required for Unibox reply tracking.</p>
                            </div>

                            <div className="flex items-center gap-3 p-3 bg-blue-50/50 rounded-lg border border-blue-100">
                                <Info className="h-4 w-4 text-blue-500" />
                                <div className="flex-1">
                                    <label className="text-xs font-semibold text-gray-700 block mb-1">Daily Sending Limit</label>
                                    <Input
                                        type="number"
                                        value={formData.dailyLimit}
                                        onChange={e => setFormData({ ...formData, dailyLimit: parseInt(e.target.value) || 50 })}
                                        className="h-8 max-w-[100px] bg-white border-blue-200"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                    <DialogFooter className="p-6 bg-gray-50 border-t border-gray-100">
                        <Button variant="outline" onClick={() => setIsAddDialogOpen(false)} className="border-gray-200 hover:bg-white hover:text-gray-900">Cancel</Button>
                        <Button onClick={handleAddAccount} disabled={formLoading || !formData.email} className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-200">
                            {formLoading ? 'Connecting...' : 'Add Account'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation Dialog */}
            <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Email Accounts</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete {selectedIds.length} account(s)? Accounts with active campaigns will be deactivated instead.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsDeleteDialogOpen(false)}>Cancel</Button>
                        <Button variant="destructive" onClick={() => handleBulkAction('delete')}>
                            Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
