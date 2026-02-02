'use client';

import React from 'react';
import { z } from 'zod';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { User, Building2, Phone, Mail, Globe, Linkedin, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

// Zod Schema
export const contactSchema = z.object({
    email: z.string().email({ message: "Invalid email address" }),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    company: z.string().optional(),
    jobTitle: z.string().optional(),
    phone: z.string().optional(),
    linkedinUrl: z.string().url({ message: "Invalid URL" }).optional().or(z.literal('')),
    website: z.string().url({ message: "Invalid URL" }).optional().or(z.literal('')),
    customFields: z.record(z.string(), z.string()).optional(),
});

export type ContactFormData = z.infer<typeof contactSchema>;

interface ContactInfoProps {
    data: ContactFormData;
    onChange: (data: ContactFormData) => void;
    errors?: Record<string, string>;
}

export default function ContactInfo({ data, onChange, errors = {} }: ContactInfoProps) {

    const handleChange = (field: keyof ContactFormData, value: string) => {
        onChange({ ...data, [field]: value });
    };

    const handleCustomFieldChange = (key: string, value: string) => {
        const newFields = { ...(data.customFields || {}) };
        newFields[key] = value;
        onChange({ ...data, customFields: newFields });
    };

    const addCustomField = () => {
        const newFields = { ...(data.customFields || {}) };
        const newKey = `field_${Object.keys(newFields).length + 1}`;
        newFields[newKey] = '';
        onChange({ ...data, customFields: newFields });
    };

    const removeCustomField = (key: string) => {
        const newFields = { ...(data.customFields || {}) };
        delete newFields[key];
        onChange({ ...data, customFields: newFields });
    };

    // Helper for rendering custom field key input (to rename keys)
    const renameCustomField = (oldKey: string, newKey: string) => {
        if (!newKey.trim() || oldKey === newKey) return;
        const newFields: Record<string, string> = {};
        const currentFields = data.customFields || {};

        Object.keys(currentFields).forEach(k => {
            if (k === oldKey) {
                newFields[newKey] = currentFields[k];
            } else {
                newFields[k] = currentFields[k];
            }
        });

        onChange({ ...data, customFields: newFields });
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Primary Info Card */}
            <Card className="border-gray-200 shadow-sm overflow-hidden">
                <CardHeader className="bg-gray-50/50 border-b border-gray-100 pb-4">
                    <CardTitle className="text-base font-semibold flex items-center gap-2 text-gray-700">
                        <User className="h-4 w-4 text-indigo-500" />
                        Primary Information
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField
                        label="First Name"
                        value={data.firstName || ''}
                        onChange={v => handleChange('firstName', v)}
                        icon={<User className="h-4 w-4" />}
                    />
                    <FormField
                        label="Last Name"
                        value={data.lastName || ''}
                        onChange={v => handleChange('lastName', v)}
                        icon={<User className="h-4 w-4" />}
                    />
                    <FormField
                        label="Email Address"
                        value={data.email}
                        onChange={v => handleChange('email', v)}
                        error={errors.email}
                        icon={<Mail className="h-4 w-4" />}
                        required
                    />
                    <FormField
                        label="Phone Number"
                        value={data.phone || ''}
                        onChange={v => handleChange('phone', v)}
                        icon={<Phone className="h-4 w-4" />}
                    />
                </CardContent>
            </Card>

            {/* Professional Info */}
            <Card className="border-gray-200 shadow-sm overflow-hidden">
                <CardHeader className="bg-gray-50/50 border-b border-gray-100 pb-4">
                    <CardTitle className="text-base font-semibold flex items-center gap-2 text-gray-700">
                        <Building2 className="h-4 w-4 text-indigo-500" />
                        Professional Details
                    </CardTitle>
                </CardHeader>
                <CardContent className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField
                        label="Company Name"
                        value={data.company || ''}
                        onChange={v => handleChange('company', v)}
                        icon={<Building2 className="h-4 w-4" />}
                    />
                    <FormField
                        label="Job Title"
                        value={data.jobTitle || ''}
                        onChange={v => handleChange('jobTitle', v)}
                        icon={<User className="h-4 w-4" />}
                    />
                    <FormField
                        label="Website"
                        value={data.website || ''}
                        onChange={v => handleChange('website', v)}
                        error={errors.website}
                        icon={<Globe className="h-4 w-4" />}
                    />
                    <FormField
                        label="LinkedIn URL"
                        value={data.linkedinUrl || ''}
                        onChange={v => handleChange('linkedinUrl', v)}
                        error={errors.linkedinUrl}
                        icon={<Linkedin className="h-4 w-4" />}
                    />
                </CardContent>
            </Card>

            {/* Custom Fields */}
            <Card className="border-gray-200 shadow-sm overflow-hidden">
                <CardHeader className="bg-gray-50/50 border-b border-gray-100 pb-4 flex flex-row items-center justify-between">
                    <CardTitle className="text-base font-semibold flex items-center gap-2 text-gray-700">
                        <Plus className="h-4 w-4 text-indigo-500" />
                        Additional Data
                    </CardTitle>
                    <Button variant="ghost" size="sm" onClick={addCustomField} className="text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50">
                        <Plus className="h-3 w-3 mr-1" /> Add Field
                    </Button>
                </CardHeader>
                <CardContent className="p-6 space-y-4">
                    {data.customFields && Object.entries(data.customFields).length > 0 ? (
                        Object.entries(data.customFields).map(([key, value], idx) => (
                            <div key={idx} className="flex items-start gap-3 group">
                                <div className="flex-1 space-y-1">
                                    <Input
                                        value={key} // Note: Editing key is tricky with simple state, usually need temp state. Simplification: assume Add Field generates a placeholder key that user renames immediately or dedicated rename UI. 
                                        // For simplicity here, we'll make key read-only-ish or use a different UI pattern. 
                                        // Let's allow simple value edit, and assume keys are fixed or managed via "Add Field" dialog in a real full app.
                                        // Or better, let's treat key as an input
                                        onChange={(e) => renameCustomField(key, e.target.value)}
                                        className="h-8 text-xs font-mono text-gray-500 bg-gray-50 border-transparent hover:border-gray-200 focus:border-indigo-300 focus:bg-white transition-all"
                                        placeholder="Field Name"
                                    />
                                </div>
                                <div className="flex-[2] flex gap-2">
                                    <Input
                                        value={value as string}
                                        onChange={(e) => handleCustomFieldChange(key, e.target.value)}
                                        className="h-8"
                                        placeholder="Value"
                                    />
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-8 w-8 text-gray-400 hover:text-red-600 opacity-0 group-hover:opacity-100 transition-opacity"
                                        onClick={() => removeCustomField(key)}
                                    >
                                        <Trash2 className="h-3 w-3" />
                                    </Button>
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="text-center py-6 text-sm text-gray-500 bg-gray-50/50 rounded-lg border border-dashed border-gray-200">
                            No custom fields added yet.
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}

function FormField({ label, value, onChange, error, icon, required }: {
    label: string,
    value: string,
    onChange: (val: string) => void,
    error?: string,
    icon?: React.ReactNode,
    required?: boolean
}) {
    return (
        <div className="space-y-2">
            <Label className="text-xs font-medium text-gray-500 uppercase tracking-wide flex items-center gap-1.5">
                {icon && <span className="text-gray-400">{icon}</span>}
                {label}
                {required && <span className="text-red-500">*</span>}
            </Label>
            <Input
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className={cn(
                    "transition-all duration-200 focus:ring-2 focus:ring-indigo-100",
                    error && "border-red-300 focus:border-red-400 focus:ring-red-100"
                )}
            />
            {error && <p className="text-xs text-red-500 animate-in slide-in-from-top-1">{error}</p>}
        </div>
    );
}
