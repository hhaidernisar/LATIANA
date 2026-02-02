'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface StepStats {
    step: number;
    sent: number;
    opens: number;
    clicks: number;
    replies: number;
    openRate: number;
    replyRate: number;
}

interface StepAnalyticsTableProps {
    steps: StepStats[];
}

export function StepAnalyticsTable({ steps }: StepAnalyticsTableProps) {
    return (
        <Card className="border-gray-100 shadow-sm">
            <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900">Sequence Performance</CardTitle>
            </CardHeader>
            <CardContent>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Step</TableHead>
                            <TableHead className="text-right">Sent</TableHead>
                            <TableHead className="text-right">Open Rate</TableHead>
                            <TableHead className="text-right">Click Rate</TableHead>
                            <TableHead className="text-right">Reply Rate</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {steps.length > 0 ? (
                            steps.map((step) => (
                                <TableRow key={step.step}>
                                    <TableCell className="font-medium">
                                        <div className="flex items-center gap-2">
                                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-xs font-medium text-indigo-700">
                                                {step.step}
                                            </span>
                                            <span className="text-gray-600">
                                                {step.step === 1 ? 'Initial Email' : `Follow-up ${step.step - 1}`}
                                            </span>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right text-gray-600">{step.sent}</TableCell>
                                    <TableCell className="text-right">
                                        <Badge variant="secondary" className="bg-blue-50 text-blue-700 border-blue-100">
                                            {step.openRate}%
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-right text-gray-600">
                                        {(step.clicks / (step.sent || 1) * 100).toFixed(1)}%
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 border-emerald-100">
                                            {step.replyRate}%
                                        </Badge>
                                    </TableCell>
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell colSpan={5} className="text-center py-8 text-gray-500">
                                    No data available yet
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </CardContent>
        </Card>
    );
}
