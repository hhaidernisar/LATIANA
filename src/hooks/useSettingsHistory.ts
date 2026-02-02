import { useState, useCallback, useRef } from 'react';
import { Settings } from '@/lib/settings/types';

interface HistoryState<T> {
    data: T;
    timestamp: Date;
}

interface UseSettingsHistoryOptions {
    maxHistory?: number;
}

/**
 * Hook for settings history and undo/redo functionality
 */
export function useSettingsHistory<T = Settings>({
    maxHistory = 50,
}: UseSettingsHistoryOptions = {}) {
    const [history, setHistory] = useState<HistoryState<T>[]>([]);
    const [currentIndex, setCurrentIndex] = useState(-1);
    const isUpdatingRef = useRef(false);

    // Add state to history
    const addToHistory = useCallback(
        (data: T) => {
            if (isUpdatingRef.current) return;

            setHistory((prev) => {
                // Remove any future history if we're not at the end
                const newHistory = prev.slice(0, currentIndex + 1);

                // Add new state
                const newState: HistoryState<T> = {
                    data,
                    timestamp: new Date(),
                };

                newHistory.push(newState);

                // Limit history size
                if (newHistory.length > maxHistory) {
                    newHistory.shift();
                    setCurrentIndex((idx) => idx - 1);
                }

                return newHistory;
            });

            setCurrentIndex((idx) => Math.min(idx + 1, maxHistory - 1));
        },
        [currentIndex, maxHistory]
    );

    // Undo to previous state
    const undo = useCallback((): T | null => {
        if (currentIndex <= 0) return null;

        const newIndex = currentIndex - 1;
        setCurrentIndex(newIndex);
        isUpdatingRef.current = true;

        const previousState = history[newIndex];

        setTimeout(() => {
            isUpdatingRef.current = false;
        }, 100);

        return previousState.data;
    }, [currentIndex, history]);

    // Redo to next state
    const redo = useCallback((): T | null => {
        if (currentIndex >= history.length - 1) return null;

        const newIndex = currentIndex + 1;
        setCurrentIndex(newIndex);
        isUpdatingRef.current = true;

        const nextState = history[newIndex];

        setTimeout(() => {
            isUpdatingRef.current = false;
        }, 100);

        return nextState.data;
    }, [currentIndex, history]);

    // Clear history
    const clearHistory = useCallback(() => {
        setHistory([]);
        setCurrentIndex(-1);
    }, []);

    // Get current state
    const getCurrentState = useCallback((): T | null => {
        if (currentIndex < 0 || currentIndex >= history.length) return null;
        return history[currentIndex].data;
    }, [currentIndex, history]);

    // Check if can undo
    const canUndo = currentIndex > 0;

    // Check if can redo
    const canRedo = currentIndex < history.length - 1;

    // Get history summary
    const getHistorySummary = useCallback(() => {
        return history.map((state, index) => ({
            timestamp: state.timestamp,
            isCurrent: index === currentIndex,
        }));
    }, [history, currentIndex]);

    return {
        addToHistory,
        undo,
        redo,
        clearHistory,
        getCurrentState,
        canUndo,
        canRedo,
        historyLength: history.length,
        currentIndex,
        getHistorySummary,
    };
}
