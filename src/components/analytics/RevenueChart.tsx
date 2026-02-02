'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DollarSign, TrendingUp } from 'lucide-react';
import { ChartWrapper } from '@/components/dashboard/shared/ChartWrapper';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer
} from 'recharts';

interface RevenueChartProps {
    totalRevenue: number;
    count: number;
    currency: string;
    // For now, we might not have time-series revenue data in the simple API response, 
    // but if we did, we'd pass it here. 
    // We'll visualize a simple metric summary or a placeholder bar if no time series.
}

export function RevenueChart({ totalRevenue, count, currency }: RevenueChartProps) {
    return (
        <Card className="border-gray-100 shadow-sm">
            <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-gray-500 flex items-center gap-2">
                    <DollarSign className="h-4 w-4" />
                    Total Revenue
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="flex items-baseline space-x-2">
                    <span className="text-3xl font-bold text-gray-900">
                        {new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(totalRevenue)}
                    </span>
                    <span className="text-sm text-gray-500">
                        from {count} conversions
                    </span>
                </div>
                <div className="mt-4 h-[100px] w-full bg-gray-50 rounded-lg flex items-center justify-center text-sm text-gray-400">
                    <TrendingUp className="h-4 w-4 mr-2" />
                    Revenue trend data coming soon
                </div>
            </CardContent>
        </Card>
    );
}
