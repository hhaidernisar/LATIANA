'use client';

import React, { useState } from 'react';
import { useValidation } from '@/contexts/ValidationContext';
import { useSession } from 'next-auth/react';
import { toast } from '@/lib/toast';
import {
    Loader2,
    X,
    Minimize2,
    Maximize2,
    Pause,
    Play,
    CheckCircle2,
    Trash2,
    Minus
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';

export default function ValidationProgressWidget() {
    const {
        stats,
        isMinimized,
        minimize,
        maximize,
        pauseValidation,
        resumeValidation,
        stopValidation,
        isPaused,
        isValidating,
        listId
    } = useValidation();
    const { data: session } = useSession();
    const user = session?.user;
    const [deleting, setDeleting] = useState(false);

    // Only show if we have stats to show (validating or finished)
    if (stats.total === 0) return null;

    const progress = Math.round((stats.processed / stats.total) * 100) || 0;
    const isComplete = stats.processed === stats.total && stats.total > 0;

    const handleDeleteInvalid = async () => {
        if (!listId || !user) return;

        setDeleting(true);
        try {
            const response = await fetch('/api/contacts/delete-invalid', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ listId }),
            });
            const data = await response.json();
            if (data.success) {
                toast.success('Cleaned up!', `Deleted ${data.deletedCount} invalid contacts.`);
                window.location.reload(); // Hard refresh to show clean list
            } else {
                toast.error('Failed to delete', data.error);
            }
        } catch (e) {
            console.error(e);
            toast.error('Failed to delete');
        } finally {
            setDeleting(false);
        }
    };

    if (isMinimized) {
        return (
            <div className="fixed bottom-4 right-4 z-50 animate-in slide-in-from-bottom duration-300">
                <Button
                    onClick={maximize}
                    className="rounded-full shadow-lg gap-2 bg-gray-900 text-white hover:bg-gray-800"
                >
                    {isComplete ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                        <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    <span>{stats.processed} / {stats.total}</span>
                    {progress < 100 && <span className="text-xs opacity-70">({progress}%)</span>}
                </Button>
            </div>
        );
    }

    return (
        <div className="fixed bottom-4 right-4 z-50 w-80 bg-white rounded-xl shadow-2xl border border-gray-200 overflow-hidden animate-in slide-in-from-bottom duration-300">
            {/* Header */}
            <div className="bg-gray-50 px-4 py-3 border-b border-gray-100 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    {isComplete ? (
                        <div className="bg-emerald-100 p-1 rounded-full">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        </div>
                    ) : (
                        <div className="bg-blue-100 p-1 rounded-full">
                            <Loader2 className="h-4 w-4 text-blue-600 animate-spin" />
                        </div>
                    )}
                    <span className="font-medium text-sm text-gray-900">
                        {isComplete ? 'Validation Complete' : 'Validating Emails...'}
                    </span>
                </div>
                <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={minimize}>
                        <Minus className="h-3 w-3" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={stopValidation}>
                        <X className="h-3 w-3" />
                    </Button>
                </div>
            </div>

            {/* Content */}
            <div className="p-4 space-y-4">
                {/* Stats Grid */}
                <div className="grid grid-cols-2 gap-3">
                    <div className="bg-emerald-50 rounded-lg p-3 border border-emerald-100">
                        <div className="text-emerald-600 text-xs font-medium mb-1">Valid</div>
                        <div className="text-2xl font-bold text-emerald-700">{stats.valid}</div>
                    </div>
                    <div className="bg-red-50 rounded-lg p-3 border border-red-100">
                        <div className="text-red-600 text-xs font-medium mb-1">Invalid</div>
                        <div className="text-2xl font-bold text-red-700">{stats.invalid}</div>
                    </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-2">
                    <div className="flex justify-between text-xs text-gray-500">
                        <span>Progress</span>
                        <span>{progress}% ({stats.processed}/{stats.total})</span>
                    </div>
                    <Progress value={progress} className="h-2" />
                </div>

                {/* Actions */}
                <div className="flex gap-2 pt-2">
                    {!isComplete && (
                        <Button
                            variant="outline"
                            size="sm"
                            className="flex-1"
                            onClick={isPaused ? resumeValidation : pauseValidation}
                        >
                            {isPaused ? <Play className="h-3 w-3 mr-1" /> : <Pause className="h-3 w-3 mr-1" />}
                            {isPaused ? 'Resume' : 'Pause'}
                        </Button>
                    )}

                    {isComplete && listId && stats.invalid > 0 && (
                        <Button
                            variant="default" // Primary color
                            size="sm"
                            className="w-full bg-red-600 hover:bg-red-700 text-white"
                            onClick={handleDeleteInvalid}
                            disabled={deleting}
                        >
                            {deleting ? <Loader2 className="h-3 w-3 animate-spin mr-2" /> : <Trash2 className="h-3 w-3 mr-2" />}
                            Delete {stats.invalid} Invalid Emails
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}
