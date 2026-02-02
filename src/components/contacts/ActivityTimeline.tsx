'use client';

import React from 'react';
import { Mail, Calendar, Edit, MessageSquare, Clock } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';

// Types for activity - extend as needed
export interface ActivityItem {
    id: string;
    type: 'email_sent' | 'email_opened' | 'email_clicked' | 'note_added' | 'field_updated';
    description: string;
    timestamp: Date;
    metadata?: any;
}

interface ActivityTimelineProps {
    activities: ActivityItem[];
    loading?: boolean;
}

export default function ActivityTimeline({ activities, loading }: ActivityTimelineProps) {
    if (loading) {
        return <div className="p-4 text-center text-gray-400">Loading history...</div>;
    }

    if (activities.length === 0) {
        return (
            <div className="text-center py-10 px-4 bg-gray-50/50 rounded-xl border border-dashed border-gray-200">
                <Clock className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                <p className="text-sm text-gray-500">No activity recorded for this contact yet.</p>
            </div>
        );
    }

    return (
        <div className="relative pl-6 space-y-8 before:absolute before:inset-0 before:ml-2.5 before:h-full before:w-0.5 before:-translate-x-1/2 before:bg-gradient-to-b before:from-gray-200 before:to-transparent">
            {activities.map((activity, index) => (
                <div key={activity.id} className="relative group animate-in slide-in-from-left-2 duration-300" style={{ animationDelay: `${index * 50}ms` }}>
                    {/* Icon Bubble */}
                    <div className="absolute left-0 -ml-6 -mt-1 h-6 w-6 rounded-full border-2 border-white shadow-sm flex items-center justify-center bg-white z-10 transition-transform group-hover:scale-110 duration-200">
                        {getActivityIcon(activity.type)}
                    </div>

                    {/* Content */}
                    <div className="flex flex-col gap-1 rounded-lg p-3 hover:bg-gray-50 transition-colors -mt-2">
                        <div className="flex items-center justify-between">
                            <p className="text-sm font-medium text-gray-900">
                                {getActivityTitle(activity.type)}
                            </p>
                            <span className="text-xs text-gray-400 whitespace-nowrap">
                                {formatTimeAgo(activity.timestamp)}
                            </span>
                        </div>
                        <p className="text-sm text-gray-600 leading-relaxed">
                            {activity.description}
                        </p>
                    </div>
                </div>
            ))}
        </div>
    );
}

function getActivityIcon(type: ActivityItem['type']) {
    switch (type) {
        case 'email_sent': return <Mail className="h-3 w-3 text-blue-500" />;
        case 'email_opened': return <Mail className="h-3 w-3 text-purple-500" />;
        case 'note_added': return <MessageSquare className="h-3 w-3 text-amber-500" />;
        case 'field_updated': return <Edit className="h-3 w-3 text-emerald-500" />;
        default: return <Clock className="h-3 w-3 text-gray-400" />;
    }
}

function getActivityTitle(type: ActivityItem['type']) {
    switch (type) {
        case 'email_sent': return 'Email Sent';
        case 'email_opened': return 'Email Opened';
        case 'note_added': return 'Note Added';
        case 'field_updated': return 'Contact Updated';
        default: return 'Activity';
    }
}

function formatTimeAgo(date: Date) {
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - new Date(date).getTime()) / 1000);

    if (diffInSeconds < 60) return 'Just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    return new Date(date).toLocaleDateString();
}
