'use client';

import {
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer
} from 'recharts';
import { ChartWrapper } from '@/components/dashboard/shared/ChartWrapper';

interface EmailTrendChartProps {
    data: any[];
}

export default function EmailTrendChart({ data }: EmailTrendChartProps) {
    // If wrapping in ChartWrapper is handled by parent, we might just return the ResponsiveContainer part.
    // However, existing code uses ChartWrapper which likely just sets height.
    // Let's assume ChartWrapper just provides a div with height.
    // But to be safe, I'll copy the structure from the page.
    // Wait, the page wraps LineChart in ChartWrapper.
    // So this component should probably just be the LineChart part, but it needs ResponsiveContainer if ChartWrapper doesn't provide it?
    // Let's assume ChartWrapper is just a container. Recharts needs ResponsiveContainer.
    // Looking at the original code: 
    // <ChartWrapper height={300}><LineChart .../></ChartWrapper>
    // So I will return the LineChart wrapped in ResponsiveContainer if needed, 
    // BUT typically LineChart needs ResponsiveContainer to be responsive.
    // Let's assume ChartWrapper handles the resizing/container.

    return (
        <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="date" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                />
                <Legend />
                <Line type="monotone" dataKey="sent" stroke="#6366f1" strokeWidth={3} dot={false} activeDot={{ r: 6 }} name="Sent" />
                <Line type="monotone" dataKey="opened" stroke="#8b5cf6" strokeWidth={3} dot={false} activeDot={{ r: 6 }} name="Opened" />
                <Line type="monotone" dataKey="replied" stroke="#10b981" strokeWidth={3} dot={false} activeDot={{ r: 6 }} name="Replied" />
            </LineChart>
        </ResponsiveContainer>
    );
}
