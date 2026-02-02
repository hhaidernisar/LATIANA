'use client';

import React, { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react';
import { Settings, SettingsSection, SettingsState } from '@/lib/settings/types';
import { settingsStore } from '@/lib/settings/settingsStore';
import { settingsApi } from '@/lib/settings/settingsApi';
import { useSession } from 'next-auth/react';

interface SettingsContextType extends SettingsState {
    updateSettings: <K extends SettingsSection>(
        section: K,
        data: Partial<Settings[K]>
    ) => Promise<void>;
    resetSettings: (section?: SettingsSection) => Promise<void>;
    saveNow: () => Promise<void>;
    loadSection: (section: SettingsSection) => Promise<void>;
    undo: () => void;
    redo: () => void;
    canUndo: boolean;
    canRedo: boolean;
}

export const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

const defaultSettings: Settings = {
    profile: {
        name: '',
        email: '',
        timezone: 'America/New_York',
    },
    notifications: {
        emailReplies: true,
        emailBounces: true,
        campaignComplete: true,
        warmupReady: true,
        weeklyReport: true,
        productUpdates: false,
    },
    email: {
        defaultSignature: '',
        trackingDomain: '',
        unsubscribeText: 'Unsubscribe from this list',
    },
    workspace: {
        workspaceName: 'My Workspace',
        teamCollaborationEnabled: false,
    },
    security: {
        twoFactorEnabled: false,
    },
};

export function SettingsProvider({ children }: { children: ReactNode }) {
    const { data: session } = useSession();
    const user = session?.user;

    const [state, setState] = useState<SettingsState>({
        settings: defaultSettings,
        originalSettings: defaultSettings,
        isDirty: false,
        isSaving: false,
        errors: {},
    });

    const [history, setHistory] = useState<Settings[]>([]);
    const [historyIndex, setHistoryIndex] = useState(-1);

    // Initialize settings from storage and API
    useEffect(() => {
        const loadSettings = async () => {
            try {
                // Try loading from localStorage first
                const stored = await settingsStore.load();

                if (stored) {
                    setState((prev) => ({
                        ...prev,
                        settings: stored,
                        originalSettings: stored,
                    }));
                }

                // Then fetch from server
                try {
                    const serverSettings = await settingsApi.fetchSettings();

                    // Update with server data
                    setState((prev) => ({
                        ...prev,
                        settings: serverSettings,
                        originalSettings: serverSettings,
                    }));

                    // Save to localStorage
                    await settingsStore.save(serverSettings);
                } catch (error) {
                    console.error('Failed to fetch settings from server:', error);
                }
            } catch (error) {
                console.error('Failed to load settings:', error);
            }
        };

        // Merge user data into default settings
        const userSettings = {
            ...defaultSettings,
            profile: {
                ...defaultSettings.profile,
                name: user?.name || '',
                email: user?.email || '',
            },
        };

        setState((prev) => ({
            ...prev,
            settings: userSettings,
            originalSettings: userSettings,
        }));

        loadSettings();
    }, [user]);

    // Update settings
    const updateSettings = useCallback(
        async <K extends SettingsSection>(
            section: K,
            data: Partial<Settings[K]>
        ) => {
            setState((prev) => {
                const newSettings = {
                    ...prev.settings,
                    [section]: {
                        ...prev.settings[section],
                        ...data,
                    },
                };

                // Add to history
                setHistory((h) => [...h.slice(0, historyIndex + 1), newSettings]);
                setHistoryIndex((i) => i + 1);

                return {
                    ...prev,
                    settings: newSettings,
                    isDirty: true,
                };
            });

            // Auto-save to localStorage
            try {
                const currentSettings = state.settings;
                const updatedSettings = {
                    ...currentSettings,
                    [section]: {
                        ...currentSettings[section],
                        ...data,
                    },
                };
                await settingsStore.save(updatedSettings);
            } catch (error) {
                console.error('Failed to save to localStorage:', error);
            }

            // Batch update to server
            try {
                await settingsApi.updateSection(section, data, { batch: true });
            } catch (error) {
                console.error('Failed to update settings on server:', error);
                setState((prev) => ({
                    ...prev,
                    errors: {
                        ...prev.errors,
                        [section]: 'Failed to save settings',
                    },
                }));
            }
        },
        [state.settings, historyIndex]
    );

    // Reset settings
    const resetSettings = useCallback(
        async (section?: SettingsSection) => {
            if (section) {
                setState((prev) => ({
                    ...prev,
                    settings: {
                        ...prev.settings,
                        [section]: prev.originalSettings[section],
                    },
                    isDirty: false,
                }));
            } else {
                setState((prev) => ({
                    ...prev,
                    settings: prev.originalSettings,
                    isDirty: false,
                }));
            }
        },
        []
    );

    // Save now (force immediate save)
    const saveNow = useCallback(async () => {
        setState((prev) => ({ ...prev, isSaving: true }));

        try {
            const saved = await settingsApi.saveAll(state.settings);

            setState((prev) => ({
                ...prev,
                settings: saved,
                originalSettings: saved,
                isDirty: false,
                isSaving: false,
                lastSaved: new Date(),
                errors: {},
            }));

            await settingsStore.save(saved);
        } catch (error) {
            console.error('Failed to save settings:', error);
            setState((prev) => ({
                ...prev,
                isSaving: false,
                errors: {
                    ...prev.errors,
                    general: 'Failed to save settings',
                },
            }));
        }
    }, [state.settings]);

    // Load specific section
    const loadSection = useCallback(async (section: SettingsSection) => {
        try {
            const sectionData = await settingsStore.loadSection(section);

            if (sectionData) {
                setState((prev) => ({
                    ...prev,
                    settings: {
                        ...prev.settings,
                        [section]: sectionData,
                    },
                }));
            }
        } catch (error) {
            console.error('Failed to load section:', error);
        }
    }, []);

    // Undo
    const undo = useCallback(() => {
        if (historyIndex > 0) {
            const newIndex = historyIndex - 1;
            setHistoryIndex(newIndex);
            setState((prev) => ({
                ...prev,
                settings: history[newIndex],
                isDirty: true,
            }));
        }
    }, [historyIndex, history]);

    // Redo
    const redo = useCallback(() => {
        if (historyIndex < history.length - 1) {
            const newIndex = historyIndex + 1;
            setHistoryIndex(newIndex);
            setState((prev) => ({
                ...prev,
                settings: history[newIndex],
                isDirty: true,
            }));
        }
    }, [historyIndex, history]);

    const value: SettingsContextType = {
        ...state,
        updateSettings,
        resetSettings,
        saveNow,
        loadSection,
        undo,
        redo,
        canUndo: historyIndex > 0,
        canRedo: historyIndex < history.length - 1,
    };

    return (
        <SettingsContext.Provider value={value}>
            {children}
        </SettingsContext.Provider>
    );
}
