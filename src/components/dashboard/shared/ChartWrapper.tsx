import React, { Suspense } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { ResponsiveContainer } from 'recharts';

interface ChartWrapperProps {
    children: React.ReactElement;
    height?: number | string;
    className?: string;
    aspect?: number;
}

export const ChartWrapper = ({ children, height = 300, className = "", aspect }: ChartWrapperProps) => {
    return (
        <div className={`w-full ${className}`} style={{ height: typeof height === 'number' ? `${height}px` : height }}>
            <Suspense fallback={<ChartLoadingSkeleton />}>
                <ResponsiveContainer width="100%" height="100%" aspect={aspect}>
                    {children}
                </ResponsiveContainer>
            </Suspense>
        </div>
    );
};

const ChartLoadingSkeleton = () => (
    <div className="w-full h-full flex flex-col items-end justify-end space-y-2 p-4">
        <div className="flex items-end justify-between w-full h-full gap-2">
            {[...Array(12)].map((_, i) => (
                <Skeleton
                    key={i}
                    className="w-full rounded-t-lg"
                    style={{
                        height: `${Math.random() * 80 + 20}%`,
                        opacity: 0.1 + (i / 12) * 0.4
                    }}
                />
            ))}
        </div>
    </div>
);
