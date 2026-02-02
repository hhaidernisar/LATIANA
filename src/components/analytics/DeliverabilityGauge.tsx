'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';

interface DeliverabilityProps {
    totalBounces: number;
    bounceRate: number; // passed as percentage e.g. 5.5
    breakdown: { reason: string; count: number }[];
}

const COLORS = ['#ef4444', '#f97316', '#f59e0b', '#84cc16'];

export function DeliverabilityGauge({ totalBounces, bounceRate, breakdown }: DeliverabilityProps) {
    const data = breakdown.map(b => ({ name: b.reason || 'Unknown', value: b.count }));

    return (
        <Card className="border-gray-100 shadow-sm h-full">
            <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900">Deliverability Health</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="flex flex-col items-center">
                    <div className="relative h-40 w-full">
                        {data.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={data}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={40}
                                        outerRadius={70}
                                        paddingAngle={5}
                                        dataKey="value"
                                    >
                                        {data.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length] || COLORS[0]} />
                                        ))}
                                    </Pie>
                                    <Tooltip />
                                    <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="flex items-center justify-center h-full text-gray-400">
                                No bounce data
                            </div>
                        )}
                        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none">
                            <p className="text-xs text-gray-500">Bounce Rate</p>
                            <p className={`text-xl font-bold ${bounceRate > 5 ? 'text-red-500' : 'text-green-500'}`}>
                                {bounceRate.toFixed(1)}%
                            </p>
                        </div>
                    </div>
                </div>
            </CardContent>
        </Card>
    );
}
