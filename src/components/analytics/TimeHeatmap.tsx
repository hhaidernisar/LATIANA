'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';

interface TimeHeatmapProps {
    data: Record<string, number>; // "day-hour": count
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS = Array.from({ length: 24 }, (_, i) => i);

export function TimeHeatmap({ data }: TimeHeatmapProps) {
    // Transform data for grid
    const getIntensity = (count: number, max: number) => {
        if (max === 0) return 'bg-gray-50';
        const ratio = count / max;
        if (ratio > 0.8) return 'bg-indigo-600';
        if (ratio > 0.6) return 'bg-indigo-500';
        if (ratio > 0.4) return 'bg-indigo-400';
        if (ratio > 0.2) return 'bg-indigo-300';
        if (ratio > 0) return 'bg-indigo-200';
        return 'bg-gray-50';
    };

    const maxCount = Math.max(...Object.values(data), 1);

    return (
        <Card className="border-gray-100 shadow-sm">
            <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900">Best Send Times</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="overflow-x-auto">
                    <div className="min-w-[600px]">
                        <div className="grid grid-cols-[auto_repeat(24,1fr)] gap-1">
                            {/* Header Row (Hours) */}
                            <div className="h-8"></div>
                            {HOURS.map(h => (
                                <div key={h} className="h-8 flex items-center justify-center text-xs text-gray-400">
                                    {h}
                                </div>
                            ))}

                            {/* Data Rows */}
                            {DAYS.map((day, dIndex) => (
                                <React.Fragment key={day}>
                                    <div className="h-8 flex items-center text-xs font-medium text-gray-500 pr-2">
                                        {day}
                                    </div>
                                    {HOURS.map(h => {
                                        const key = `${dIndex}-${h}`;
                                        const count = data[key] || 0;
                                        return (
                                            <div
                                                key={key}
                                                className={`h-8 w-full rounded-sm ${getIntensity(count, maxCount)} transition-colors hover:opacity-80`}
                                                title={`${day} ${h}:00 - ${count} opens`}
                                            />
                                        );
                                    })}
                                </React.Fragment>
                            ))}
                        </div>
                    </div>
                </div>
                <div className="mt-4 flex items-center justify-end gap-2 text-xs text-gray-500">
                    <span>Less</span>
                    <div className="h-3 w-3 bg-gray-50 rounded-sm"></div>
                    <div className="h-3 w-3 bg-indigo-200 rounded-sm"></div>
                    <div className="h-3 w-3 bg-indigo-400 rounded-sm"></div>
                    <div className="h-3 w-3 bg-indigo-600 rounded-sm"></div>
                    <span>More</span>
                </div>
            </CardContent>
        </Card>
    );
}
