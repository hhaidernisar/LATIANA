import { useContext, useCallback, useMemo } from 'react';
import { SettingsContext } from '@/contexts/SettingsContext';
import { Settings, SettingsSection } from '@/lib/settings/types';

/**
 * Primary hook for accessing and updating settings
 * Supports lazy loading and efficient re-renders
 */
export function useSettings<K extends SettingsSection>(section?: K) {
    const context = useContext(SettingsContext);

    if (!context) {
        throw new Error('useSettings must be used within SettingsProvider');
    }

    const {
        settings,
        updateSettings,
        resetSettings,
        isDirty,
        isSaving,
        lastSaved,
        errors,
        loadSection,
    } = context;

    // Lazy load specific section if needed
    const loadSectionData = useCallback(async () => {
        if (section) {
            await loadSection(section);
        }
    }, [section, loadSection]);

    // Get section-specific data with memoization
    const sectionData = useMemo(() => {
        return section ? settings[section] : settings;
    }, [section, settings]);

    // Get section-specific error
    const sectionError = useMemo(() => {
        return section ? errors[section] : undefined;
    }, [section, errors]);

    // Section-specific update function
    const updateSection = useCallback(
        async <T extends K>(data: Partial<Settings[T]>) => {
            if (!section) {
                throw new Error('Section must be specified for updateSection');
            }
            return updateSettings(section as any, data);
        },
        [section, updateSettings]
    );

    // Section-specific reset
    const resetSection = useCallback(() => {
        if (!section) {
            throw new Error('Section must be specified for resetSection');
        }
        return resetSettings(section);
    }, [section, resetSettings]);

    return {
        settings: sectionData as K extends SettingsSection ? Settings[K] : Settings,
        updateSettings: (section ? updateSection : updateSettings) as K extends SettingsSection
            ? (data: Partial<Settings[K]>) => Promise<void>
            : <S extends SettingsSection>(section: S, data: Partial<Settings[S]>) => Promise<void>,
        resetSettings: (section ? resetSection : resetSettings) as K extends SettingsSection
            ? () => Promise<void>
            : (section: SettingsSection) => Promise<void>,
        isDirty,
        isSaving,
        lastSaved,
        error: sectionError,
        loadSection: loadSectionData,
    };
}

/**
 * Hook for accessing all settings
 */
export function useAllSettings() {
    return useSettings();
}

/**
 * Hook for specific setting field
 */
export function useSettingField<
    K extends SettingsSection,
    F extends keyof Settings[K]
>(section: K, field: F) {
    const { settings, updateSettings } = useSettings(section);

    const value = useMemo(() => {
        return settings[field];
    }, [settings, field]);

    const setValue = useCallback(
        (newValue: Settings[K][F]) => {
            updateSettings({ [field]: newValue } as any);
        },
        [field, updateSettings]
    );

    return [value, setValue] as const;
}
