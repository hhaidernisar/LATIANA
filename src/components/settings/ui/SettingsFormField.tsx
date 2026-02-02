'use client';

import React, { ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { AlertCircle, Check } from 'lucide-react';

interface SettingsFormFieldProps {
    label: string;
    value: string;
    onChange: (value: string) => void;
    error?: string;
    helperText?: string;
    type?: string;
    placeholder?: string;
    disabled?: boolean;
    required?: boolean;
    isDirty?: boolean;
    autoComplete?: string;
    icon?: ReactNode;
}

export function SettingsFormField({
    label,
    value,
    onChange,
    error,
    helperText,
    type = 'text',
    placeholder,
    disabled,
    required,
    isDirty,
    autoComplete,
    icon,
}: SettingsFormFieldProps) {
    return (
        <div className="space-y-2">
            <div className="flex items-center justify-between">
                <label className="block text-sm font-medium text-gray-700">
                    {label}
                    {required && <span className="text-red-500 ml-1">*</span>}
                </label>
                {isDirty && !error && (
                    <span className="flex items-center gap-1 text-xs text-amber-600">
                        <AlertCircle className="h-3 w-3" />
                        Unsaved
                    </span>
                )}
            </div>

            <div className="relative">
                {icon && (
                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                        {icon}
                    </div>
                )}

                <Input
                    type={type}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    placeholder={placeholder}
                    disabled={disabled}
                    required={required}
                    autoComplete={autoComplete}
                    className={`
            ${icon ? 'pl-10' : ''}
            ${error ? 'border-red-300 focus:border-red-500 focus:ring-red-500' : ''}
          `}
                    aria-invalid={!!error}
                    aria-describedby={error ? `${label}-error` : helperText ? `${label}-helper` : undefined}
                />
            </div>

            {error && (
                <p
                    id={`${label}-error`}
                    className="text-sm text-red-600 flex items-center gap-1"
                    role="alert"
                >
                    <AlertCircle className="h-4 w-4" />
                    {error}
                </p>
            )}

            {helperText && !error && (
                <p
                    id={`${label}-helper`}
                    className="text-sm text-gray-500"
                >
                    {helperText}
                </p>
            )}
        </div>
    );
}
