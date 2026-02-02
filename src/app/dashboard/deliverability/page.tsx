
'use client';

import { useState } from 'react';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AlertCircle, CheckCircle, Shield, XCircle, AlertTriangle } from 'lucide-react';


export default function DeliverabilityPage() {
    // DNS Check State
    const [domain, setDomain] = useState('');
    const [dnsResults, setDnsResults] = useState<any[] | null>(null);
    const [dnsLoading, setDnsLoading] = useState(false);

    // Spam Check State
    const [subject, setSubject] = useState('');
    const [body, setBody] = useState('');
    const [spamResult, setSpamResult] = useState<any | null>(null);
    const [spamLoading, setSpamLoading] = useState(false);

    const handleDnsCheck = async () => {
        if (!domain) return;
        setDnsLoading(true);
        try {
            const res = await fetch('/api/deliverability/dns', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ domain })
            });
            const data = await res.json();
            setDnsResults(data.results);
        } catch (e) {
            console.error(e);
        } finally {
            setDnsLoading(false);
        }
    };

    const handleSpamCheck = async () => {
        if (!subject || !body) return;
        setSpamLoading(true);
        try {
            const res = await fetch('/api/deliverability/spam-score', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ subject, body })
            });
            const data = await res.json();
            setSpamResult(data);
        } catch (e) {
            console.error(e);
        } finally {
            setSpamLoading(false);
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'pass': return <CheckCircle className="h-5 w-5 text-green-500" />;
            case 'fail': return <XCircle className="h-5 w-5 text-red-500" />;
            case 'warning': return <AlertTriangle className="h-5 w-5 text-yellow-500" />;
            default: return <AlertCircle className="h-5 w-5 text-gray-500" />;
        }
    };

    return (
        <div className="p-8 space-y-8">
            <h1 className="text-3xl font-bold tracking-tight">Deliverability Intelligence</h1>
            <p className="text-muted-foreground">Monitor domain health and optimize email content for maximum inbox placement.</p>

            <Tabs defaultValue="dns" className="w-full">
                <TabsList>
                    <TabsTrigger value="dns">DNS & Domain Health</TabsTrigger>
                    <TabsTrigger value="spam">Spam Score Tester</TabsTrigger>
                    <TabsTrigger value="warmup">Warm-up Status</TabsTrigger>
                </TabsList>

                {/* DNS TAB */}
                <TabsContent value="dns" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>DNS Record Checker</CardTitle>
                            <CardDescription>Verify SPF, DKIM, and DMARC records for your sending domains.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex gap-4">
                                <Input
                                    placeholder="Enter domain (e.g. google.com)"
                                    value={domain}
                                    onChange={(e) => setDomain(e.target.value)}
                                />
                                <Button onClick={handleDnsCheck} disabled={dnsLoading}>
                                    {dnsLoading ? 'Checking...' : 'Check Records'}
                                </Button>
                            </div>

                            {dnsResults && (
                                <div className="grid gap-4 mt-6">
                                    {dnsResults.map((result: any, i: number) => (
                                        <div key={i} className={`flex items-start gap-2 p-4 rounded-lg border ${result.status === 'fail' ? 'bg-red-50 border-red-200 text-red-900' : 'bg-background border-border'}`}>
                                            {getStatusIcon(result.status)}
                                            <div className="flex-1">
                                                <div className="font-semibold flex items-center gap-2">
                                                    {result.type}
                                                    {result.status === 'pass' && <span className="text-xs bg-green-100 text-green-800 px-2 py-0.5 rounded-full">PASS</span>}
                                                    {result.status === 'fail' && <span className="text-xs bg-red-100 text-red-800 px-2 py-0.5 rounded-full">FAIL</span>}
                                                </div>
                                                <div className="mt-1 text-sm">
                                                    <p>{result.details}</p>
                                                    {result.record && (
                                                        <code className="block mt-2 bg-muted p-2 rounded text-xs break-all">
                                                            {result.record}
                                                        </code>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                        </CardContent>
                    </Card>
                </TabsContent>

                {/* SPAM TAB */}
                <TabsContent value="spam" className="space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle>Content Spam Analysis</CardTitle>
                            <CardDescription>Analyze your email copy for spam trigger words, formatting issues, and risky attributes.</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Subject Line</label>
                                <Input
                                    placeholder="e.g. Quick Question"
                                    value={subject}
                                    onChange={(e) => setSubject(e.target.value)}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Email Body</label>
                                <Textarea
                                    placeholder="Paste your email content here..."
                                    className="min-h-[200px]"
                                    value={body}
                                    onChange={(e) => setBody(e.target.value)}
                                />
                            </div>
                            <div className="flex justify-end">
                                <Button onClick={handleSpamCheck} disabled={spamLoading}>
                                    {spamLoading ? 'Analyzing...' : 'Calculate Score'}
                                </Button>
                            </div>

                            {spamResult && (
                                <div className="bg-muted/50 p-6 rounded-lg mt-6">
                                    <div className="flex items-center justify-between mb-4">
                                        <div>
                                            <h3 className="text-lg font-semibold">Spam Score</h3>
                                            <p className="text-sm text-muted-foreground">{spamResult.likelihood} Risk</p>
                                        </div>
                                        <div className={`text-4xl font-bold ${spamResult.score < 4 ? 'text-green-500' :
                                            spamResult.score < 7 ? 'text-yellow-500' : 'text-red-500'
                                            }`}>
                                            {spamResult.score}/10
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <h4 className="font-medium text-sm">Key Issues Found:</h4>
                                        {spamResult.issues.length === 0 ? (
                                            <p className="text-sm text-green-600 flex items-center gap-2"><CheckCircle size={14} /> No issues found. Good job!</p>
                                        ) : (
                                            <ul className="space-y-1">
                                                {spamResult.issues.map((issue: string, i: number) => (
                                                    <li key={i} className="text-sm flex items-start gap-2 text-red-600">
                                                        <AlertCircle size={14} className="mt-0.5" />
                                                        {issue}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* WARMUP TAB PLACEHOLDER */}
                <TabsContent value="warmup">
                    <Card>
                        <CardHeader>
                            <CardTitle>Warm-up Overview</CardTitle>
                            <CardDescription>View active warm-up conversations and reputation trends.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="flex items-center justify-center p-12 text-muted-foreground border-2 border-dashed rounded-lg">
                                Stats coming soon...
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
}
