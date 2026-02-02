'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Link2, CheckCircle2, AlertCircle, Loader2, ExternalLink, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useSession } from 'next-auth/react';

export default function TrackingDomainsPage() {
    const params = useParams();
    const router = useRouter();
    const { data: session } = useSession();
    const user = session?.user;
    const accountId = params.id as string;

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [email, setEmail] = useState('');
    const [currentDomain, setCurrentDomain] = useState<string | null>(null);
    const [newDomain, setNewDomain] = useState('');
    const [verifying, setVerifying] = useState(false);
    const [copied, setCopied] = useState<string | null>(null);

    const fetchAccount = useCallback(async () => {
        if (!user || !accountId) return;

        try {
            const response = await fetch(`/api/email-accounts/${accountId}`);
            const data = await response.json();
            if (data.success) {
                setEmail(data.data.email);
                setCurrentDomain(data.data.trackingDomain);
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

    const copyToClipboard = (text: string, field: string) => {
        navigator.clipboard.writeText(text);
        setCopied(field);
        setTimeout(() => setCopied(null), 2000);
    };

    const handleAddDomain = async () => {
        if (!user || !accountId || !newDomain) return;
        setSaving(true);
        setVerifying(true);

        try {
            await fetch(`/api/email-accounts/${accountId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ trackingDomain: newDomain }),
            });

            // Simulate verification
            await new Promise(resolve => setTimeout(resolve, 3000));

            setCurrentDomain(newDomain);
            setNewDomain('');
        } catch (error) {
            console.error('Error adding domain:', error);
        } finally {
            setSaving(false);
            setVerifying(false);
        }
    };

    const handleRemoveDomain = async () => {
        if (!user || !accountId) return;

        try {
            await fetch(`/api/email-accounts/${accountId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ trackingDomain: null }),
            });
            setCurrentDomain(null);
        } catch (error) {
            console.error('Error removing domain:', error);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="animate-spin h-8 w-8 border-4 border-indigo-500 border-t-transparent rounded-full" />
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
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Custom Tracking Domains</h1>
                        <p className="text-gray-500 mt-1">Add and manage custom tracking domains</p>
                    </div>
                    <p className="text-sm text-gray-500">
                        Need help or feature request?{' '}
                        <a href="mailto:support@example.com" className="text-indigo-600 hover:underline">click here</a>
                    </p>
                </div>
            </div>

            {/* Current Domain Status */}
            {currentDomain && (
                <Card className="border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/10">
                    <CardContent className="py-4">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                                <div>
                                    <p className="font-medium text-gray-900 dark:text-white">Active Tracking Domain</p>
                                    <p className="text-sm text-gray-600 dark:text-gray-400">{currentDomain}</p>
                                </div>
                            </div>
                            <Button variant="outline" size="sm" onClick={handleRemoveDomain}>
                                Remove
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* How to add instructions */}
            <Card>
                <CardHeader>
                    <CardTitle>How to add a custom tracking domain</CardTitle>
                    <CardDescription>
                        <a href="#" className="text-indigo-600 hover:underline">
                            Watch our video tutorial on setting up custom tracking domains
                        </a>
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <ol className="space-y-2 text-sm text-gray-600 dark:text-gray-400">
                        <li>1. Login to your domain provider account.</li>
                        <li>2. Find the domain to create a custom tracking domain for.</li>
                        <li>3. Go to Manage/Edit DNS records.</li>
                        <li>4. Add a new CNAME record using the following host name and value:</li>
                    </ol>

                    <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 space-y-3">
                        <div className="flex items-center gap-4">
                            <span className="text-gray-500 w-24">Record Type:</span>
                            <Badge className="bg-indigo-100 text-indigo-700">CNAME</Badge>
                        </div>
                        <div className="flex items-center gap-4">
                            <span className="text-gray-500 w-24">Host:</span>
                            <code className="bg-white dark:bg-gray-900 px-2 py-1 rounded border border-gray-200 dark:border-gray-700 text-sm">
                                ghost
                            </code>
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => copyToClipboard('ghost', 'host')}
                            >
                                {copied === 'host' ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                            </Button>
                        </div>
                        <div className="flex items-center gap-4">
                            <span className="text-gray-500 w-24">Value:</span>
                            <code className="bg-white dark:bg-gray-900 px-2 py-1 rounded border border-gray-200 dark:border-gray-700 text-sm">
                                proxy.bbrandify.io
                            </code>
                            <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => copyToClipboard('proxy.bbrandify.io', 'value')}
                            >
                                {copied === 'value' ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                            </Button>
                        </div>
                    </div>

                    <ol className="space-y-2 text-sm text-gray-600 dark:text-gray-400" start={5}>
                        <li>5. Click Save to record.</li>
                        <li>6. Add your CNAME record below as{' '}
                            <code className="bg-gray-100 dark:bg-gray-800 px-1 py-0.5 rounded text-xs">ghost.yourdomain.com</code>
                            {' '}(replace <strong>yourdomain.com</strong> with your actual domain).
                        </li>
                        <li>7. Click Add Domain.</li>
                        <li>8. Once you click &quot;Add Domain&quot;, we will:</li>
                    </ol>

                    <ul className="ml-6 space-y-1 text-sm text-gray-600 dark:text-gray-400 list-disc">
                        <li>First, check that the CNAME record is set up correctly.</li>
                        <li className="text-emerald-600 dark:text-emerald-400">If the CNAME is verified, we will then check the SSL certificate.</li>
                        <li className="text-amber-600 dark:text-amber-400">This SSL check will take about 10 seconds.</li>
                        <li className="text-emerald-600 dark:text-emerald-400">If the SSL certificate is valid, the page will refresh automatically in 3 seconds to reflect the verified status.</li>
                        <li className="text-red-600 dark:text-red-400">If the SSL verification fails, we will still add the domain, and you can try verifying the SSL manually.</li>
                        <li>If SSL verification continues to fail, please contact support at{' '}
                            <a href="mailto:support@bbrandify.io" className="text-indigo-600 hover:underline">support@bbrandify.io</a>
                            {' '}for further assistance.
                        </li>
                    </ul>
                </CardContent>
            </Card>

            {/* Add Tracking Domain */}
            <Card>
                <CardContent className="py-6">
                    <div className="flex items-center gap-4">
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">
                            Add Tracking Domain
                        </label>
                        <div className="flex-1 flex gap-3">
                            <Input
                                value={newDomain}
                                onChange={e => setNewDomain(e.target.value)}
                                placeholder="ghost.yourdomain.com"
                                className="flex-1"
                            />
                            <Button
                                onClick={handleAddDomain}
                                disabled={saving || !newDomain}
                            >
                                {verifying ? (
                                    <>
                                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                        Verifying...
                                    </>
                                ) : (
                                    'Add Domain'
                                )}
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
