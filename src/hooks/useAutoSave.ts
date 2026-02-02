import { useEffect, useRef, useState, useCallback } from 'react';
import { AutoSaveStatus } from '@/lib/settings/types';

interface UseAutoSaveOptions<T> {
    data: T;
    onSave: (data: T) => Promise<void>;
    delay?: number;
    enabled?: boolean;
}

/**
 * Hook for debounced auto-save functionality
 */
export function useAutoSave<T>({
    data,
    onSave,
    delay = 2000,
    enabled = true,
}: UseAutoSaveOptions<T>) {
    const [status, setStatus] = useState<AutoSaveStatus>({
        status: 'idle',
    });

    const timeoutRef = useRef<NodeJS.Timeout>();
    const previousDataRef = useRef<T>(data);
    const isSavingRef = useRef(false);

    const save = useCallback(async () => {
        if (isSavingRef.current) return;

        try {
            isSavingRef.current = true;
            setStatus({ status: 'saving' });

            await onSave(data);

            setStatus({
                status: 'saved',
                lastSaved: new Date(),
            });

            previousDataRef.current = data;

            // Reset to idle after 2 seconds
            setTimeout(() => {
                setStatus((prev) =>
                    prev.status === 'saved' ? { status: 'idle' } : prev
                );
            }, 2000);
        } catch (error) {
            console.error('Auto-save error:', error);
            setStatus({
                status: 'error',
                error: error instanceof Error ? error.message : 'Failed to save',
            });
        } finally {
            isSavingRef.current = false;
        }
    }, [data, onSave]);

    const debouncedSave = useCallback(() => {
        if (!enabled) return;

        // Clear existing timeout
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
        }

        // Set new timeout
        timeoutRef.current = setTimeout(() => {
            save();
        }, delay);
    }, [save, delay, enabled]);

    // Trigger auto-save when data changes
    useEffect(() => {
        // Skip if data hasn't changed
        if (JSON.stringify(data) === JSON.stringify(previousDataRef.current)) {
            return;
        }

        debouncedSave();

        // Cleanup timeout on unmount
        return () => {
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
            }
        };
    }, [data, debouncedSave]);

    // Manual save function
    const saveNow = useCallback(async () => {
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
        }
        await save();
    }, [save]);

    // Retry after error
    const retry = useCallback(async () => {
        await save();
    }, [save]);

    return {
        status: status.status,
        lastSaved: status.lastSaved,
        error: status.error,
        saveNow,
        retry,
        isSaving: isSavingRef.current,
    };
}
