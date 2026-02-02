'use client';

import React from 'react';
import { Contact } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { X } from 'lucide-react';
// import { useAuth } from '@/contexts/AuthContext';

interface ContactSidebarProps {
    contact: Contact | null;
    editingContact: Contact | null;
    onChange: (contact: Contact) => void;
    onSave: () => void;

    onClose: () => void;
    isSaving: boolean;
    campaignId: string;
}

export default function ContactSidebar({
    contact,
    editingContact,
    onChange,
    onSave,
    onClose,
    isSaving,
    campaignId
}: ContactSidebarProps) {
    if (!contact || !editingContact) return null;

    const getProviderBadge = (email: string) => {
        if (email.includes('gmail.com')) return 'Gmail';
        if (email.includes('outlook') || email.includes('hotmail')) return 'Outlook';
        return 'Business/Custom';
    };

    const updateCustomField = (index: number, field: 'name' | 'value', val: string) => {
        const currentFields = (editingContact.customFields as Record<string, string>) || {};
        const entries = Object.entries(currentFields);
        if (index >= entries.length) return;

        const [key, value] = entries[index];
        const newFields = { ...currentFields };

        if (field === 'name') {
            delete newFields[key];
            if (val.trim()) newFields[val] = value;
        } else {
            newFields[key] = val;
        }
        onChange({ ...editingContact, customFields: newFields });
    };

    const addCustomField = () => {
        const currentFields = (editingContact.customFields as Record<string, string>) || {};
        const count = Object.keys(currentFields).length + 1;
        const newFields = { ...currentFields, [`Field ${count}`]: '' };
        onChange({ ...editingContact, customFields: newFields });
    };

    const removeCustomField = (index: number) => {
        const currentFields = (editingContact.customFields as Record<string, string>) || {};
        const entries = Object.entries(currentFields);
        if (index >= entries.length) return;
        const [key] = entries[index];
        const newFields = { ...currentFields };
        delete newFields[key];
        onChange({ ...editingContact, customFields: newFields });
    };

    const [activities, setActivities] = React.useState<any[]>([]);
    const [loadingActivity, setLoadingActivity] = React.useState(false);
    // const { firebaseUser } = useAuth(); // Removed Firebase Auth

    React.useEffect(() => {
        const fetchActivity = async () => {
            // Removed firebaseUser check
            if (!contact || !campaignId) return;

            setLoadingActivity(true);
            try {
                // Removed firebase token generation
                const res = await fetch(`/api/campaigns/${campaignId}/activity?contactId=${contact.id}`, {
                    // Removed Authorization header
                });
                if (res.ok) {
                    const data = await res.json();
                    setActivities(data.data || []);
                }
            } catch (error) {
                console.error('Failed to fetch activity', error);
            } finally {
                setLoadingActivity(false);
            }
        };

        fetchActivity();
    }, [contact, campaignId]); // Removed firebaseUser dependency

    return (
        <div className="fixed inset-y-0 right-0 w-96 bg-white shadow-2xl z-50 transform transition-transform duration-300 ease-in-out border-l border-gray-200 flex flex-col">
            <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <div>
                    <h2 className="text-lg font-semibold text-gray-900">Edit Contact</h2>
                    <p className="text-sm text-gray-500">{contact.email}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={onClose}>
                    <X className="h-5 w-5" />
                </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
                <div>
                    <label className="text-sm font-medium text-gray-700">Email</label>
                    <Input
                        value={editingContact.email}
                        onChange={(e) => onChange({ ...editingContact, email: e.target.value })}
                        className="mt-1"
                    />
                </div>

                <div>
                    <label className="text-sm font-medium text-gray-700">Email Provider</label>
                    <Input
                        value={getProviderBadge(editingContact.email)}
                        disabled
                        className="mt-1 bg-gray-50"
                    />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="text-sm font-medium text-gray-700">First Name</label>
                        <Input
                            value={editingContact.firstName || ''}
                            onChange={(e) => onChange({ ...editingContact, firstName: e.target.value })}
                            className="mt-1"
                        />
                    </div>
                    <div>
                        <label className="text-sm font-medium text-gray-700">Last Name</label>
                        <Input
                            value={editingContact.lastName || ''}
                            onChange={(e) => onChange({ ...editingContact, lastName: e.target.value })}
                            className="mt-1"
                        />
                    </div>
                </div>

                <div>
                    <label className="text-sm font-medium text-gray-700">Company</label>
                    <Input
                        value={editingContact.company || ''}
                        onChange={(e) => onChange({ ...editingContact, company: e.target.value })}
                        className="mt-1"
                    />
                </div>

                <div>
                    <label className="text-sm font-medium text-gray-700">Position</label>
                    <Input
                        value={editingContact.jobTitle || ''}
                        onChange={(e) => onChange({ ...editingContact, jobTitle: e.target.value })}
                        className="mt-1"
                    />
                </div>

                <div>
                    <label className="text-sm font-medium text-gray-700">LinkedIn</label>
                    <Input
                        value={editingContact.linkedinUrl || ''}
                        onChange={(e) => onChange({ ...editingContact, linkedinUrl: e.target.value })}
                        className="mt-1"
                    />
                </div>

                {/* Custom Fields */}
                <div className="pt-4 border-t border-gray-200">
                    <div className="flex items-center justify-between mb-3">
                        <label className="text-sm font-medium text-gray-700">Custom Fields</label>
                        <Button variant="outline" size="sm" onClick={addCustomField}>
                            + Add Field
                        </Button>
                    </div>
                    {Object.entries(editingContact.customFields || {}).map(([key, value], index) => (
                        <div key={index} className="flex gap-2 mb-2">
                            <Input
                                value={key}
                                onChange={(e) => updateCustomField(index, 'name', e.target.value)}
                                placeholder="Name"
                                className="flex-1"
                            />
                            <Input
                                value={value as string}
                                onChange={(e) => updateCustomField(index, 'value', e.target.value)}
                                placeholder="Value"
                                className="flex-1"
                            />
                            <Button variant="ghost" size="icon" onClick={() => removeCustomField(index)}>
                                <X className="h-4 w-4" />
                            </Button>
                        </div>
                    ))}
                </div>

                {/* Activity Timeline */}
                <div className="pt-4 border-t border-gray-200">
                    <h3 className="text-sm font-medium text-gray-700 mb-3">Activity</h3>
                    {loadingActivity ? (
                        <div className="text-sm text-gray-500">Loading activity...</div>
                    ) : activities.length > 0 ? (
                        <div className="space-y-4">
                            {activities.map((activity) => (
                                <div key={activity.id} className="flex gap-3 text-sm">
                                    <div className="text-gray-400 min-w-[60px] text-xs pt-0.5">
                                        {new Date(activity.timestamp).toLocaleDateString()}
                                    </div>
                                    <div>
                                        <div className="font-medium text-gray-900 capitalize">
                                            {activity.type}
                                        </div>
                                        <div className="text-gray-500 text-xs">
                                            {new Date(activity.timestamp).toLocaleTimeString()}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="text-sm text-gray-500">No activity recorded</div>
                    )}
                </div>
            </div>

            <div className="p-4 border-t border-gray-200 flex gap-2 bg-gray-50/50">
                <Button variant="outline" className="flex-1" onClick={onClose}>
                    Cancel
                </Button>
                <Button className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white" onClick={onSave} disabled={isSaving}>
                    {isSaving ? 'Saving...' : 'Save Changes'}
                </Button>
            </div>
        </div>
    );
}
