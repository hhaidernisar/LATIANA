'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CheckCircle2, MinusCircle, AlertCircle } from 'lucide-react';

interface ABTestVariant {
    variant: string;
    sent: number;
    opens: number;
    clicks: number;
    replies: number;
    openRate: number;
    clickRate: number;
    replyRate: number;
    significance?: 'better' | 'worse' | 'neutral' | null;
}

interface ABTestResultsProps {
    variants: ABTestVariant[];
}

export function ABTestResults({ variants }: ABTestResultsProps) {
    return (
        <Card className="border-gray-100 shadow-sm">
            <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900">A/B Test Results</CardTitle>
            </CardHeader>
            <CardContent>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Variant</TableHead>
                            <TableHead className="text-right">Sent</TableHead>
                            <TableHead className="text-right">Open Rate</TableHead>
                            <TableHead className="text-right">Click Rate</TableHead>
                            <TableHead className="text-right">Reply Rate</TableHead>
                            <TableHead className="text-center">Status</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {variants.map((variant) => (
                            <TableRow key={variant.variant}>
                                <TableCell className="font-medium">
                                    <Badge variant="outline" className="bg-gray-50">{variant.variant}</Badge>
                                </TableCell>
                                <TableCell className="text-right">{variant.sent}</TableCell>
                                <TableCell className="text-right">{(variant.openRate * 100).toFixed(1)}%</TableCell>
                                <TableCell className="text-right">{(variant.clickRate * 100).toFixed(1)}%</TableCell>
                                <TableCell className="text-right">{(variant.replyRate * 100).toFixed(1)}%</TableCell>
                                <TableCell className="text-center">
                                    {variant.significance === 'better' && (
                                        <Badge className="bg-green-100 text-green-700 hover:bg-green-200 border-none">
                                            <CheckCircle2 className="w-3 h-3 mr-1" /> Winner
                                        </Badge>
                                    )}
                                    {variant.significance === 'worse' && (
                                        <Badge className="bg-red-100 text-red-700 hover:bg-red-200 border-none">
                                            <AlertCircle className="w-3 h-3 mr-1" /> Poor
                                        </Badge>
                                    )}
                                    {(!variant.significance || variant.significance === 'neutral') && (
                                        <Badge variant="secondary" className="bg-gray-100 text-gray-500 border-none">
                                            <MinusCircle className="w-3 h-3 mr-1" /> Neutral
                                        </Badge>
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
    );
}
