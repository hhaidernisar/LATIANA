import { useState, useCallback, useEffect } from 'react';
import type { AddAccountFormData, ProviderType } from '@/types/emailAccount';
import { PROVIDER_PRESETS, DEFAULT_DAILY_LIMIT } from '@/types/emailAccount';
import { validateAddAccountForm } from '@/lib/validators/emailAccountValidator';

// ============================================================================
// Form State Hook
// ============================================================================

const getInitialFormData = (): AddAccountFormData => ({
    email: '',
    displayName: '',
    provider: 'gmail',
    smtp: {
        host: PROVIDER_PRESETS.gmail.smtp.host,
        port: PROVIDER_PRESETS.gmail.smtp.port,
        secure: PROVIDER_PRESETS.gmail.smtp.secure,
        username: '',
        password: '',
    },
    imap: {
        host: PROVIDER_PRESETS.gmail.imap.host,
        port: PROVIDER_PRESETS.gmail.imap.port,
        secure: PROVIDER_PRESETS.gmail.imap.secure,
        username: '',
        password: '',
    },
    dailyLimit: DEFAULT_DAILY_LIMIT,
});

export function useAccountForm() {
    const [formData, setFormData] = useState<AddAccountFormData>(getInitialFormData());
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [isDirty, setIsDirty] = useState(false);
    const [touchedFields, setTouchedFields] = useState<Set<string>>(new Set());

    /**
     * Handle provider change and update presets
     */
    const handleProviderChange = useCallback((provider: ProviderType) => {
        const preset = PROVIDER_PRESETS[provider];
        setFormData(prev => ({
            ...prev,
            provider,
            smtp: { ...prev.smtp, ...preset.smtp },
            imap: { ...prev.imap, ...preset.imap },
        }));
        setIsDirty(true);
    }, []);

    /**
     * Update form field
     */
    const updateField = useCallback(<K extends keyof AddAccountFormData>(
        field: K,
        value: AddAccountFormData[K]
    ) => {
        setFormData(prev => ({ ...prev, [field]: value }));
        setIsDirty(true);
        setTouchedFields(prev => new Set(prev).add(field as string));
    }, []);

    /**
     * Update nested SMTP field
     */
    const updateSmtpField = useCallback(<K extends keyof AddAccountFormData['smtp']>(
        field: K,
        value: AddAccountFormData['smtp'][K]
    ) => {
        setFormData(prev => ({
            ...prev,
            smtp: { ...prev.smtp, [field]: value },
        }));
        setIsDirty(true);
        setTouchedFields(prev => new Set(prev).add(`smtp.${field}`));
    }, []);

    /**
     * Update nested IMAP field
     */
    const updateImapField = useCallback(<K extends keyof AddAccountFormData['imap']>(
        field: K,
        value: AddAccountFormData['imap'][K]
    ) => {
        setFormData(prev => ({
            ...prev,
            imap: { ...prev.imap, [field]: value },
        }));
        setIsDirty(true);
        setTouchedFields(prev => new Set(prev).add(`imap.${field}`));
    }, []);

    /**
     * Validate form and return result
     */
    const validate = useCallback(() => {
        const validation = validateAddAccountForm(formData);

        if (!validation.valid) {
            setErrors(validation.errors || {});
            return false;
        }

        setErrors({});
        return true;
    }, [formData]);

    /**
     * Validate a specific field
     */
    const validateField = useCallback((field: string) => {
        const validation = validateAddAccountForm(formData);

        if (!validation.valid && validation.errors) {
            const fieldError = validation.errors[field];
            if (fieldError) {
                setErrors(prev => ({ ...prev, [field]: fieldError }));
            } else {
                setErrors(prev => {
                    const newErrors = { ...prev };
                    delete newErrors[field];
                    return newErrors;
                });
            }
        } else {
            setErrors(prev => {
                const newErrors = { ...prev };
                delete newErrors[field];
                return newErrors;
            });
        }
    }, [formData]);

    /**
     * Reset form to initial state
     */
    const reset = useCallback(() => {
        setFormData(getInitialFormData());
        setErrors({});
        setIsDirty(false);
        setTouchedFields(new Set());
    }, []);

    /**
     * Mark field as touched (for showing validation errors)
     */
    const touchField = useCallback((field: string) => {
        setTouchedFields(prev => new Set(prev).add(field));
    }, []);

    /**
     * Check if a field has been touched
     */
    const isFieldTouched = useCallback((field: string) => {
        return touchedFields.has(field);
    }, [touchedFields]);

    /**
     * Get error for a specific field (only if touched)
     */
    const getFieldError = useCallback((field: string) => {
        return isFieldTouched(field) ? errors[field] : undefined;
    }, [errors, isFieldTouched]);

    return {
        formData,
        errors,
        isDirty,
        touchedFields,
        handleProviderChange,
        updateField,
        updateSmtpField,
        updateImapField,
        validate,
        validateField,
        reset,
        touchField,
        isFieldTouched,
        getFieldError,
    };
}

// ============================================================================
// Auto-save Hook (for account settings pages)
// ============================================================================

export function useAutoSave<T>(
    data: T,
    onSave: (data: T) => Promise<void>,
    delay = 2000
) {
    const [isSaving, setIsSaving] = useState(false);
    const [lastSaved, setLastSaved] = useState<Date | null>(null);

    useEffect(() => {
        const timer = setTimeout(async () => {
            if (data) {
                setIsSaving(true);
                try {
                    await onSave(data);
                    setLastSaved(new Date());
                } catch (error) {
                    console.error('Auto-save failed:', error);
                } finally {
                    setIsSaving(false);
                }
            }
        }, delay);

        return () => clearTimeout(timer);
    }, [data, onSave, delay]);

    return { isSaving, lastSaved };
}
