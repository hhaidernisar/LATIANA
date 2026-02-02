'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
// import { useAuth } from '@/contexts/AuthContext';
import { Contact } from '@/types';
import { toast } from '@/lib/toast';
import ContactHeader from '@/components/contacts/ContactHeader';
import ContactInfo, { contactSchema, ContactFormData } from '@/components/contacts/ContactInfo';
import ActivityTimeline, { ActivityItem } from '@/components/contacts/ActivityTimeline';
import { z } from 'zod';

// Hook for debounced effect
function useDebounce<T>(value: T, delay: number): T {
    const [debouncedValue, setDebouncedValue] = useState<T>(value);
    useEffect(() => {
        const handler = setTimeout(() => {
            setDebouncedValue(value);
        }, delay);
        return () => {
            clearTimeout(handler);
        };
    }, [value, delay]);
    return debouncedValue;
}

export default function ContactDetailPage() {
    const router = useRouter();
    const params = useParams();
    const contactId = params.id as string;
    // const { firebaseUser } = useAuth();

    const [contact, setContact] = useState<Contact | null>(null);
    const [formData, setFormData] = useState<ContactFormData>({ email: '' });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [lastSaved, setLastSaved] = useState<Date | undefined>(undefined);
    const [errors, setErrors] = useState<Record<string, string>>({});

    // Mock activities for now - real app would fetch from API
    const [activities, setActivities] = useState<ActivityItem[]>([]);

    const fetchContact = useCallback(async () => {
        // Removed firebaseUser check
        if (!contactId) return;
        try {
            // Removed token generation
            const response = await fetch(`/api/contacts/${contactId}`, {
                // Removed Authorization header
            });

            // Use search fallback if direct ID read is not implemented or fails (per original code)
            if (response.status === 404 || !response.ok) {
                // Removed token generation
                const searchRes = await fetch(`/api/contacts?id=${contactId}`, {
                    // Removed Authorization header
                });
                const searchData = await searchRes.json();
                if (searchData.success && searchData.data?.[0]) {
                    const c = searchData.data[0];
                    setContact(c);
                    setFormData(c);
                    setActivities([
                        { id: '1', type: 'note_added', description: 'Contact created via imports', timestamp: new Date(c.createdAt || Date.now()) },
                        // Mock more
                    ]);
                } else {
                    toast.error("Contact not found");
                }
                setLoading(false);
                return;
            }

            const data = await response.json();
            if (data.success) {
                setContact(data.data);
                setFormData(data.data);
                setActivities([
                    { id: '1', type: 'note_added', description: 'Contact created', timestamp: new Date(data.data.createdAt || Date.now()) }
                ]);
            }
        } catch (error) {
            console.error('Error fetching contact:', error);
            toast.error('Error loading contact');
        } finally {
            setLoading(false);
        }
    }, [contactId]); // Removed firebaseUser dependency

    useEffect(() => {
        fetchContact();
    }, [fetchContact]);

    // Auto-save logic
    const debouncedFormData = useDebounce(formData, 1000);

    const handleSave = useCallback(async (dataToSave: ContactFormData) => {
        // Removed firebaseUser check
        if (!contact) return;

        // Validate
        const result = contactSchema.safeParse(dataToSave);
        if (!result.success) {
            const newErrors: Record<string, string> = {};
            result.error.issues.forEach(err => {
                if (err.path[0]) newErrors[err.path[0] as string] = err.message;
            });
            setErrors(newErrors);
            return; // Don't save if invalid
        }
        setErrors({}); // Clear errors

        setSaving(true);
        try {
            // Removed token generation
            const response = await fetch('/api/contacts', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    // Removed Authorization header
                },
                body: JSON.stringify({
                    id: contact.id, // Ensure ID is passed for update
                    ...dataToSave
                }),
            });
            const data = await response.json();
            if (data.success) {
                setLastSaved(new Date());
                // Add activity
                setActivities(prev => [
                    { id: Date.now().toString(), type: 'field_updated', description: 'Contact updated', timestamp: new Date() },
                    ...prev
                ]);
            } else {
                toast.error('Auto-save failed');
            }
        } catch (error) {
            console.error('Error saving:', error);
        } finally {
            setSaving(false);
        }
    }, [contact]); // Removed firebaseUser dependency

    // Trigger save when debounced data changes, but only if it's different from initial
    useEffect(() => {
        if (!contact) return;
        // Simple dirty check - strict equality might fail on objects but good enough for debouncing
        // Ideally we compare against 'lastSavedState', but for now simply saving on debounce is okay if not too aggressive.
        // To prevent initial load trigger, we can check if loading is false.
        if (!loading && JSON.stringify(debouncedFormData) !== JSON.stringify(contact)) {
            handleSave(debouncedFormData);
        }
    }, [debouncedFormData, contact, loading, handleSave]);


    if (loading) {
        return (
            <div className="max-w-6xl mx-auto py-8 px-4 flex gap-6">
                <div className="flex-1 space-y-4">
                    <div className="h-12 w-1/3 bg-gray-200 rounded animate-pulse" />
                    <div className="h-96 w-full bg-gray-200 rounded animate-pulse" />
                </div>
                <div className="w-80 h-screen bg-gray-100 rounded animate-pulse hidden lg:block" />
            </div>
        );
    }

    if (!contact) return <div className="p-10 text-center">Contact not found.</div>;

    return (
        <div className="max-w-7xl mx-auto py-8 px-4 lg:px-8">
            <ContactHeader
                name={`${formData.firstName || ''} ${formData.lastName || ''}`}
                isSaving={saving}
                onSave={() => handleSave(formData)}
                lastSaved={lastSaved}
                onBack={() => router.back()}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Main Content - Form */}
                <div className="lg:col-span-8">
                    <ContactInfo
                        data={formData}
                        onChange={setFormData}
                        errors={errors}
                    />
                </div>

                {/* Sidebar - Activity & Meta */}
                <div className="lg:col-span-4 space-y-6">
                    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 sticky top-6">
                        <h3 className="text-lg font-bold text-gray-900 mb-4">Activity History</h3>
                        <ActivityTimeline activities={activities} />
                    </div>
                </div>
            </div>
        </div>
    );
}
