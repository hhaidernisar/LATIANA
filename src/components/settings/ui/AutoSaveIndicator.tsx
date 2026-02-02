'use client';

import React from 'react';
import { Check, X, Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface AutoSaveIndicatorProps {
    status: 'idle' | 'saving' | 'saved' | 'error';
    lastSaved?: Date;
    error?: string;
    onRetry?: () => void;
}

export function AutoSaveIndicator({
    status,
    lastSaved,
    error,
    onRetry,
}: AutoSaveIndicatorProps) {
    if (status === 'idle') return null;

    return (
        <div className="flex items-center gap-2 text-sm">
            {status === 'saving' && (
                <>
                    <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                    <span className="text-gray-600">Saving...</span>
                </>
            )}

            {status === 'saved' && (
                <>
                    <Check className="h-4 w-4 text-green-500" />
                    <span className="text-gray-600">
                        Saved {lastSaved && formatTimeAgo(lastSaved)}
                    </span>
                </>
            )}

            {status === 'error' && (
                <>
                    <AlertCircle className="h-4 w-4 text-red-500" />
                    <span className="text-red-600">{error || 'Failed to save'}</span>
                    {onRetry && (
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={onRetry}
                            className="h-6 px-2 text-xs"
                        >
                            Retry
                        </Button>
                    )}
                </>
            )}
        </div>
    );
}

function formatTimeAgo(date: Date): string {
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

    if (seconds < 10) return 'just now';
    if (seconds < 60) return `${seconds}s ago`;

    const minutes = Math.floor(seconds / 60);
    if (minutes === 1) return '1 min ago';
    if (minutes < 60) return `${minutes} mins ago`;

    const hours = Math.floor(minutes / 60);
    if (hours === 1) return '1 hour ago';
    return `${hours} hours ago`;
}
