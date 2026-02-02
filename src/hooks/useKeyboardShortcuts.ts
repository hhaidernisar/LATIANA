import { useEffect, useCallback, useRef } from 'react';

interface KeyboardShortcut {
    key: string;
    ctrl?: boolean;
    shift?: boolean;
    alt?: boolean;
    meta?: boolean;
    handler: () => void;
    description: string;
}

interface UseKeyboardShortcutsOptions {
    shortcuts: KeyboardShortcut[];
    enabled?: boolean;
}

/**
 * Hook for managing keyboard shortcuts
 */
export function useKeyboardShortcuts({
    shortcuts,
    enabled = true,
}: UseKeyboardShortcutsOptions) {
    const shortcutsRef = useRef(shortcuts);

    // Update ref when shortcuts change
    useEffect(() => {
        shortcutsRef.current = shortcuts;
    }, [shortcuts]);

    const handleKeyDown = useCallback(
        (event: KeyboardEvent) => {
            if (!enabled) return;

            const matchingShortcut = shortcutsRef.current.find((shortcut) => {
                const keyMatches = event.key.toLowerCase() === shortcut.key.toLowerCase();
                const ctrlMatches = shortcut.ctrl ? event.ctrlKey || event.metaKey : !event.ctrlKey && !event.metaKey;
                const shiftMatches = shortcut.shift ? event.shiftKey : !event.shiftKey;
                const altMatches = shortcut.alt ? event.altKey : !event.altKey;
                const metaMatches = shortcut.meta ? event.metaKey : !event.metaKey;

                return keyMatches && ctrlMatches && shiftMatches && altMatches && (shortcut.meta === undefined || metaMatches);
            });

            if (matchingShortcut) {
                event.preventDefault();
                event.stopPropagation();
                matchingShortcut.handler();
            }
        },
        [enabled]
    );

    useEffect(() => {
        if (!enabled) return;

        window.addEventListener('keydown', handleKeyDown);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [enabled, handleKeyDown]);

    // Get formatted shortcut string
    const getShortcutString = useCallback((shortcut: KeyboardShortcut): string => {
        const parts: string[] = [];

        if (shortcut.ctrl || shortcut.meta) {
            parts.push(navigator.platform.includes('Mac') ? '⌘' : 'Ctrl');
        }
        if (shortcut.shift) parts.push('Shift');
        if (shortcut.alt) parts.push('Alt');
        parts.push(shortcut.key.toUpperCase());

        return parts.join(' + ');
    }, []);

    return {
        shortcuts,
        getShortcutString,
    };
}

// Predefined shortcuts for settings
export const settingsShortcuts = {
    save: (handler: () => void): KeyboardShortcut => ({
        key: 's',
        ctrl: true,
        handler,
        description: 'Save settings',
    }),
    undo: (handler: () => void): KeyboardShortcut => ({
        key: 'z',
        ctrl: true,
        handler,
        description: 'Undo changes',
    }),
    redo: (handler: () => void): KeyboardShortcut => ({
        key: 'y',
        ctrl: true,
        handler,
        description: 'Redo changes',
    }),
    search: (handler: () => void): KeyboardShortcut => ({
        key: 'k',
        ctrl: true,
        handler,
        description: 'Search settings',
    }),
    help: (handler: () => void): KeyboardShortcut => ({
        key: '?',
        shift: true,
        handler,
        description: 'Show keyboard shortcuts',
    }),
};
