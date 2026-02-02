
import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useSession } from 'next-auth/react';
import { toast } from 'sonner';
import { Loader2, Trophy, BarChart2, CheckCircle2, AlertTriangle } from 'lucide-react';

interface AbStepStats {
    variant: string;
    isWinner: boolean;
    sent: number;
    opens: number;
    openRate: number;
    clicks: number;
    clickRate: number;
    replies: number;
    replyRate: number;
}

interface AbTestConfig {
    enabled: boolean;
    metric: string;
    confidence: number;
    selection: 'manual' | 'auto';
}

interface AbTestData {
    config: AbTestConfig;
    steps: Record<string, AbStepStats[]>;
}

export function AbTestTab({ campaignId }: { campaignId: string }) {
    const { data: session } = useSession();
    const user = session?.user;
    const [data, setData] = useState<AbTestData | null>(null);
    const [loading, setLoading] = useState(true);
    const [declaring, setDeclaring] = useState<string | null>(null);

    const fetchData = useCallback(async () => {
        if (!user || !campaignId) return;
        try {
            const res = await fetch(`/api/campaigns/${campaignId}/ab-test`);
            if (res.ok) {
                const json = await res.json();
                setData(json);
            }
        } catch (error) {
            console.error('Error fetching A/B stats:', error);
            toast.error('Failed to load A/B stats');
        } finally {
            setLoading(false);
        }
    }, [user, campaignId]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleDeclareWinner = async (stepNumber: string, variant: string) => {
        if (!user) return;
        setDeclaring(`${stepNumber}-${variant}`);
        try {
            const res = await fetch(`/api/campaigns/${campaignId}/ab-test`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    action: 'declare_winner',
                    stepNumber: parseInt(stepNumber),
                    winnerVariant: variant
                })
            });

            if (res.ok) {
                toast.success(`Variant ${variant} declared as winner!`);
                fetchData();
            } else {
                toast.error('Failed to declare winner');
            }
        } catch (error) {
            console.error('Error declaring winner:', error);
            toast.error('Failed to declare winner');
        } finally {
            setDeclaring(null);
        }
    };

    if (loading) {
        return <div className="flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-gray-400" /></div>;
    }

    if (!data || !data.config.enabled) {
        return (
            <div className="flex flex-col items-center justify-center p-12 text-center">
                <div className="bg-gray-100 p-4 rounded-full mb-4">
                    <BarChart2 className="h-8 w-8 text-gray-400" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900">A/B Testing Not Enabled</h3>
                <p className="text-gray-500 max-w-md mt-2">
                    Enable A/B testing in your campaign settings to start comparing variants.
                </p>
            </div>
        );
    }

    const steps = Object.entries(data.steps).sort((a, b) => parseInt(a[0]) - parseInt(b[0]));

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h3 className="text-lg font-semibold">A/B Test Results</h3>
                    <p className="text-sm text-gray-500">
                        Winner selection: <span className="font-medium capitalize">{data.config.selection}</span> •
                        Metric: <span className="font-medium capitalize">{data.config.metric.replace('_', ' ')}</span>
                    </p>
                </div>
                <Button variant="outline" size="sm" onClick={fetchData}>
                    Refresh
                </Button>
            </div>

            {steps.map(([stepNum, variants]) => (
                <Card key={stepNum}>
                    <CardHeader>
                        <CardTitle className="text-base font-medium">Step {stepNum}</CardTitle>
                        <CardDescription>Comparing {variants.length} variants based on {data.config.metric.replace('_', ' ')}</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            {variants.map((v) => {
                                const isWinner = v.isWinner;
                                const isBest = false; // Logic for highlighting best stat?
                                return (
                                    <div key={v.variant} className={`flex items-center justify-between p-4 rounded-lg border ${isWinner ? 'border-primary/50 bg-primary/5' : 'border-gray-100'}`}>
                                        <div className="flex items-center gap-4">
                                            <div className="flex items-center justify-center w-10 h-10 rounded-full bg-gray-100 font-bold text-gray-600">
                                                {v.variant}
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="font-medium">Variant {v.variant}</span>
                                                    {isWinner && <Badge className="bg-primary text-primary-foreground"><Trophy className="h-3 w-3 mr-1" /> Winner</Badge>}
                                                </div>
                                                <div className="text-sm text-gray-500 mt-1">
                                                    {v.sent} sent
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-8">
                                            <div className="text-center">
                                                <div className="text-sm font-medium">{v.openRate.toFixed(1)}%</div>
                                                <div className="text-xs text-gray-500">Open Rate</div>
                                            </div>
                                            <div className="text-center">
                                                <div className="text-sm font-medium">{v.replyRate.toFixed(1)}%</div>
                                                <div className="text-xs text-gray-500">Reply Rate</div>
                                            </div>
                                            <div className="text-center">
                                                <div className="text-sm font-medium">{v.clickRate.toFixed(1)}%</div>
                                                <div className="text-xs text-gray-500">Click Rate</div>
                                            </div>

                                            {data.config.selection === 'manual' && !isWinner && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => handleDeclareWinner(stepNum, v.variant)}
                                                    disabled={declaring === `${stepNum}-${v.variant}`}
                                                >
                                                    {declaring === `${stepNum}-${v.variant}` ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Select Winner'}
                                                </Button>
                                            )}
                                            {isWinner && (
                                                <div className="text-primary font-medium flex items-center gap-1 text-sm">
                                                    <CheckCircle2 className="h-4 w-4" /> Selected
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </CardContent>
                </Card>
            ))}
        </div>
    );
}
