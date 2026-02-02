import { useState, useCallback, useMemo } from 'react';
import { z } from 'zod';
import { validateField } from '@/lib/settings/validationSchemas';
import { SettingsSection } from '@/lib/settings/types';

interface FieldError {
    message: string;
}

type FieldErrors<T> = Partial<Record<keyof T, FieldError>>;

interface UseSettingsValidationOptions<T> {
    section: SettingsSection;
    initialData: T;
    schema?: z.ZodSchema<T>;
}

/**
 * Hook for real-time settings validation
 */
export function useSettingsValidation<T extends Record<string, any>>({
    section,
    initialData,
    schema,
}: UseSettingsValidationOptions<T>) {
    const [errors, setErrors] = useState<FieldErrors<T>>({});
    const [touched, setTouched] = useState<Partial<Record<keyof T, boolean>>>({});

    // Validate single field
    const validateFieldValue = useCallback(
        (field: keyof T, value: any): FieldError | null => {
            const result = validateField(section, field as string, value);

            if (!result.valid && result.error) {
                return { message: result.error };
            }

            return null;
        },
        [section]
    );

    // Validate all fields
    const validateAll = useCallback(
        (data: T): boolean => {
            const newErrors: FieldErrors<T> = {};
            let isValid = true;

            Object.keys(data).forEach((key) => {
                const field = key as keyof T;
                const error = validateFieldValue(field, data[field]);

                if (error) {
                    newErrors[field] = error;
                    isValid = false;
                }
            });

            setErrors(newErrors);
            return isValid;
        },
        [validateFieldValue]
    );

    // Validate single field and update errors
    const validateSingleField = useCallback(
        (field: keyof T, value: any) => {
            const error = validateFieldValue(field, value);

            setErrors((prev) => {
                if (error) {
                    return { ...prev, [field]: error };
                } else {
                    const { [field]: removed, ...rest } = prev;
                    return rest;
                }
            });

            return error === null;
        },
        [validateFieldValue]
    );

    // Mark field as touched
    const markTouched = useCallback((field: keyof T) => {
        setTouched((prev) => ({ ...prev, [field]: true }));
    }, []);

    // Mark all fields as touched
    const markAllTouched = useCallback(() => {
        const allTouched = Object.keys(initialData).reduce(
            (acc, key) => ({ ...acc, [key]: true }),
            {}
        ) as Record<keyof T, boolean>;
        setTouched(allTouched);
    }, [initialData]);

    // Clear errors
    const clearErrors = useCallback(() => {
        setErrors({});
    }, []);

    // Clear single field error
    const clearFieldError = useCallback((field: keyof T) => {
        setErrors((prev) => {
            const { [field]: removed, ...rest } = prev;
            return rest;
        });
    }, []);

    // Get error for field (only if touched)
    const getFieldError = useCallback(
        (field: keyof T): string | undefined => {
            if (!touched[field]) return undefined;
            return errors[field]?.message;
        },
        [errors, touched]
    );

    // Check if field has error
    const hasFieldError = useCallback(
        (field: keyof T): boolean => {
            return touched[field] === true && errors[field] !== undefined;
        },
        [errors, touched]
    );

    // Check if form is valid
    const isValid = useMemo(() => {
        return Object.keys(errors).length === 0;
    }, [errors]);

    // Check if form has been touched
    const isTouched = useMemo(() => {
        return Object.values(touched).some((t) => t === true);
    }, [touched]);

    return {
        errors,
        touched,
        validateAll,
        validateSingleField,
        markTouched,
        markAllTouched,
        clearErrors,
        clearFieldError,
        getFieldError,
        hasFieldError,
        isValid,
        isTouched,
    };
}
