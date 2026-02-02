import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { LucideIcon, ArrowUpRight } from 'lucide-react';

interface WarmupStatsCardProps {
    title: string;
    value: string | number;
    icon: LucideIcon;
    color: string;
    bg: string;
    border: string;
}

export function WarmupStatsCard({ title, value, icon: Icon, color, bg, border }: WarmupStatsCardProps) {
    return (
        <Card className={`border ${border} shadow-sm hover:shadow-lg transition-all duration-300 group`}>
            <CardContent className="p-6">
                <div className="flex items-center justify-between mb-4">
                    <div className={`h-12 w-12 rounded-2xl ${bg} flex items-center justify-center group-hover:scale-110 transition-transform duration-300`}>
                        <Icon className={`h-6 w-6 ${color}`} />
                    </div>
                    <ArrowUpRight className="h-4 w-4 text-gray-400 group-hover:text-gray-600" />
                </div>
                <div>
                    <h3 className="text-3xl font-bold text-gray-900">{value}</h3>
                    <p className="text-sm font-medium text-gray-500 mt-1">{title}</p>
                </div>
            </CardContent>
        </Card>
    );
}
