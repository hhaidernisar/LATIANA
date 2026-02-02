'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ExternalLink, MousePointerClick } from 'lucide-react';

interface LinkData {
    url: string;
    count: number;
}

interface LinkHeatmapProps {
    data: LinkData[];
}

export function LinkHeatmap({ data }: LinkHeatmapProps) {
    const totalClicks = data.reduce((sum, item) => sum + item.count, 0);

    return (
        <Card className="border-gray-100 shadow-sm h-full">
            <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                    <MousePointerClick className="h-5 w-5 text-indigo-500" />
                    Top Clicked Links
                </CardTitle>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    {data.map((item, index) => {
                        const percentage = totalClicks > 0 ? (item.count / totalClicks) * 100 : 0;
                        return (
                            <div key={index} className="space-y-1">
                                <div className="flex items-center justify-between text-sm">
                                    <a
                                        href={item.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-gray-700 truncate max-w-[70%] hover:text-indigo-600 flex items-center gap-1 group"
                                    >
                                        <span className="truncate">{item.url}</span>
                                        <ExternalLink className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                    </a>
                                    <span className="font-medium text-gray-900">{item.count} clicks</span>
                                </div>
                                <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-indigo-500 rounded-full"
                                        style={{ width: `${percentage}%` }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                    {data.length === 0 && (
                        <div className="text-center py-8 text-gray-500 text-sm">
                            No link clicks recorded yet.
                        </div>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}
