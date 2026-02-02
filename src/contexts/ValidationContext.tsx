'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { toast } from '@/lib/toast';
import { useSession } from 'next-auth/react';

interface ValidationStats {
    total: number;
    processed: number;
    valid: number;
    invalid: number;
    unknown: number;
}

interface ValidationItem {
    id: string; // Contact ID
    email: string;
}

interface ValidationContextType {
    isValidating: boolean;
    isPaused: boolean;
    isMinimized: boolean;
    listId: string | null;
    stats: ValidationStats;
    queue: ValidationItem[];
    currentBatch: string[]; // IDs currently being processed

    startValidation: (contacts: ValidationItem[], targetListId?: string) => void;
    pauseValidation: () => void;
    resumeValidation: () => void;
    stopValidation: () => void;
    minimize: () => void;
    maximize: () => void;
}

const ValidationContext = createContext<ValidationContextType | undefined>(undefined);

export function ValidationProvider({ children }: { children: React.ReactNode }) {
    const { data: session } = useSession();
    const user = session?.user; // Get auth user
    const [queue, setQueue] = useState<ValidationItem[]>([]);
    const [stats, setStats] = useState<ValidationStats>({ total: 0, processed: 0, valid: 0, invalid: 0, unknown: 0 });
    const [isValidating, setIsValidating] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const [isMinimized, setIsMinimized] = useState(false);
    const [currentBatch, setCurrentBatch] = useState<string[]>([]);
    const abortControllerRef = useRef<AbortController | null>(null);

    const [listId, setListId] = useState<string | null>(null);

    // reset stats helper
    const reset = () => {
        setStats({ total: 0, processed: 0, valid: 0, invalid: 0, unknown: 0 });
        setQueue([]);
        setCurrentBatch([]);
        setIsValidating(false);
        setIsPaused(false);
        setListId(null);
        localStorage.removeItem('validationState');
    };

    // Save state to localStorage whenever key parts change
    useEffect(() => {
        if (stats.total > 0) {
            const stateToSave = {
                queue,
                stats,
                isValidating,
                isPaused,
                isMinimized,
                listId
            };
            localStorage.setItem('validationState', JSON.stringify(stateToSave));
        }
    }, [queue, stats, isValidating, isPaused, isMinimized, listId]);

    // Restore state on mount
    useEffect(() => {
        const saved = localStorage.getItem('validationState');
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                // Don't auto-resume 'isValidating' immediately to avoid instant batching issues or if token stale?
                // Actually, let's restore exact state.
                setQueue(parsed.queue || []);
                setStats(parsed.stats || { total: 0, processed: 0, valid: 0, invalid: 0, unknown: 0 });
                setIsValidating(parsed.isValidating || false);
                setIsPaused(parsed.isPaused || false);
                setIsMinimized(parsed.isMinimized || false);
                setListId(parsed.listId || null);
            } catch (e) {
                console.error('Failed to restore validation state', e);
            }
        }
    }, []);

    const startValidation = useCallback((contacts: ValidationItem[], targetListId?: string) => {
        if (isValidating) {
            toast.error('Validation already in progress', 'Please wait for the current method to finish or stop it.');
            return;
        }
        reset();
        setQueue(contacts);
        setStats(prev => ({ ...prev, total: contacts.length }));
        setIsValidating(true);
        setIsMinimized(false); // Open widget
        if (targetListId) setListId(targetListId);

        if (abortControllerRef.current) abortControllerRef.current.abort();
        abortControllerRef.current = new AbortController();
    }, [isValidating, listId]);

    const stopValidation = useCallback(() => {
        if (abortControllerRef.current) abortControllerRef.current.abort();
        reset(); // This clears state and localStorage
        toast.success('Validation stopped');
    }, []);

    const pauseValidation = useCallback(() => setIsPaused(true), []);
    const resumeValidation = useCallback(() => setIsPaused(false), []);
    const minimize = useCallback(() => setIsMinimized(true), []);
    const maximize = useCallback(() => setIsMinimized(false), []);

    // Processor Effect
    useEffect(() => {
        // If validating is complete or paused or empty
        if (!isValidating || isPaused || queue.length === 0) {
            if (isValidating && queue.length === 0 && stats.processed === stats.total && stats.total > 0) {
                // Done - trigger update
                window.dispatchEvent(new Event('contacts-updated'));
                // Use a separate mechanism to ensure we don't spam toasts or events? 
                // Since this runs on every render, we need to be careful.
                // But the guard clause `stats.processed === stats.total` handles it.
                toast.success('Validation Complete', `Checked ${stats.total} emails.`);
            }
            return;
        }

        // PREVENT INFINITE LOOP: If a batch is already processing, do not start another one.
        // The effect will re-run when currentBatch becomes empty (via finally block).
        if (currentBatch.length > 0) return;

        const processBatch = async () => {
            const BATCH_SIZE = 2; // Reduced batch size to respect rate limits
            const DELAY_BETWEEN_BATCHES_MS = 500; // Delay between batches
            const batch = queue.slice(0, BATCH_SIZE);
            if (batch.length === 0) return;

            // Update state: Remove items from queue and mark as processing
            // Determining these synchronously prevents double-processing
            setCurrentBatch(batch.map(b => b.id));
            setQueue(prev => prev.slice(batch.length));

            const signal = abortControllerRef.current?.signal;

            // Helper function to fetch with retry on rate limit
            const fetchWithRetry = async (url: string, options: RequestInit, retries = 3): Promise<Response> => {
                for (let attempt = 0; attempt < retries; attempt++) {
                    const response = await fetch(url, options);

                    if (response.status === 429) {
                        const data = await response.json().catch(() => ({}));
                        const retryAfter = data.retryAfter || Math.pow(2, attempt + 1);
                        console.warn(`Rate limited, retrying after ${retryAfter}s (attempt ${attempt + 1}/${retries})`);
                        await new Promise(resolve => setTimeout(resolve, retryAfter * 1000));
                        continue;
                    }

                    return response;
                }
                throw new Error('Max retries exceeded for rate limit');
            };

            try {
                // Check if user is authenticated
                if (!user) {
                    console.error('No auth available for validation');
                    setStats(prev => ({
                        ...prev,
                        processed: prev.processed + batch.length,
                        unknown: prev.unknown + batch.length
                    }));
                    return;
                }

                // Process items sequentially to avoid overwhelming the API
                const results: ('valid' | 'invalid' | 'unknown')[] = [];

                for (const item of batch) {
                    if (signal?.aborted) break;

                    try {
                        const response = await fetchWithRetry('/api/validate-email', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                            },
                            body: JSON.stringify({ email: item.email }),
                            signal
                        });

                        if (!response.ok) {
                            throw new Error(`Validation failed: ${response.status}`);
                        }

                        const result = await response.json();

                        const updateResponse = await fetchWithRetry('/api/contacts', {
                            method: 'PUT',
                            headers: {
                                'Content-Type': 'application/json',
                            },
                            body: JSON.stringify({
                                id: item.id,
                                customFields: {
                                    validation: result.isValid ? 'valid' : 'invalid',
                                    validationDetails: JSON.stringify(result.details),
                                    validationScore: result.score
                                }
                            }),
                            signal
                        });

                        if (!updateResponse.ok) {
                            const errorText = await updateResponse.text();
                            console.error('Failed to update contact status:', errorText);
                        }

                        results.push(result.isValid ? 'valid' : 'invalid');
                    } catch (err) {
                        console.error('Validation item error:', err);
                        results.push('unknown');
                    }

                    // Small delay between individual requests
                    await new Promise(resolve => setTimeout(resolve, 100));
                }

                if (signal?.aborted) return;

                setStats(prev => {
                    let newStats = { ...prev };
                    newStats.processed += results.length;
                    results.forEach(r => {
                        if (r === 'valid') newStats.valid++;
                        else if (r === 'invalid') newStats.invalid++;
                        else newStats.unknown++;
                    });

                    // Dispatch event for partial updates
                    window.dispatchEvent(new Event('contacts-updated'));

                    return newStats;
                });

            } catch (error) {
                console.error('Batch error', error);
            } finally {
                // Add delay before processing next batch to respect rate limits
                await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_BATCHES_MS));
                // Release the lock, effectively triggering the next batch via effect
                setCurrentBatch([]);
            }
        };

        processBatch();

    }, [queue, isValidating, isPaused, stats.total, stats.processed, user, currentBatch.length]);

    return (
        <ValidationContext.Provider value={{
            isValidating,
            isPaused,
            isMinimized,
            listId,
            stats,
            queue,
            currentBatch,
            startValidation,
            pauseValidation,
            resumeValidation,
            stopValidation,
            minimize,
            maximize
        }}>
            {children}
        </ValidationContext.Provider>
    );
}

export function useValidation() {
    const context = useContext(ValidationContext);
    if (context === undefined) {
        throw new Error('useValidation must be used within a ValidationProvider');
    }
    return context;
}
