'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
    ArrowLeft,
    Plus,
    Settings,
    Download,
    Trash2,
    Mail,
    AlertCircle,
    ChevronLeft,
    ChevronRight,
    Pencil,
    LayoutGrid,
    Shield,
    Sparkles,
    Ban,
    X,
    CheckCircle2,
    Loader2,
    Users,
    Search,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useSession } from 'next-auth/react';
import { Contact, ContactList } from '@/types';
import Papa from 'papaparse';
import ContactsDataTable from '@/components/contacts/ContactsDataTable';
import { toast } from '@/lib/toast';
import { useValidation } from '@/contexts/ValidationContext';

interface CustomField {
    name: string;
    value: string;
}

export default function ListDetailPage() {
    const router = useRouter();
    const params = useParams();
    const listId = params.id as string;
    const { data: session } = useSession();
    const user = session?.user;

    const [list, setList] = useState<ContactList | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedContacts, setSelectedContacts] = useState<Set<string>>(new Set());
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(1000);
    const [total, setTotal] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    // Dialogs
    const [isEditNameOpen, setIsEditNameOpen] = useState(false);
    const [isDeleteListOpen, setIsDeleteListOpen] = useState(false);
    const [isDeleteContactsOpen, setIsDeleteContactsOpen] = useState(false);
    const [newListName, setNewListName] = useState('');
    const [formLoading, setFormLoading] = useState(false);

    // Contact Detail Sidebar
    const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
    const [editingContact, setEditingContact] = useState<Partial<Contact>>({});
    const [customFields, setCustomFields] = useState<CustomField[]>([]);
    const [savingContact, setSavingContact] = useState(false);

    // Verify Contacts
    const [verifying, setVerifying] = useState(false);
    const [blocking, setBlocking] = useState(false);

    const fetchList = useCallback(async () => {
        if (!user || !listId) return;

        try {
            const response = await fetch(`/api/contact-lists/${listId}`);

            // Handle 401 Unauthorized
            if (response.status === 401) {
                toast.error('Session expired. Please log in again.');
                router.push('/login');
                return;
            }

            const data = await response.json();
            if (data.success) {
                setList(data.data);
                setNewListName(data.data.name);
            }
        } catch (error) {
            console.error('Error fetching list:', error);
        }
    }, [user, listId, router]);

    const fetchContacts = useCallback(async () => {
        if (!user || !listId) return;

        try {
            console.log('Fetching contacts...'); // Debug
            const searchParams = new URLSearchParams({
                listId,
                page: page.toString(),
                pageSize: pageSize.toString(),
                ...(debouncedSearch && { search: debouncedSearch }),
            });

            const response = await fetch(`/api/contacts?${searchParams}`, {
                cache: 'no-store',
                next: { revalidate: 0 }
            });

            // Handle 401 Unauthorized
            if (response.status === 401) {
                toast.error('Session expired. Please log in again.');
                router.push('/login');
                return;
            }

            const data = await response.json();

            if (data.success) {
                console.log('Contacts fetched:', data.data.length); // Debug
                setContacts(data.data);
                setTotal(data.total);
                setTotalPages(data.totalPages || 1);
            }
        } catch (error) {
            console.error('Error fetching contacts:', error);
        } finally {
            setLoading(false);
        }
    }, [user, listId, page, pageSize, debouncedSearch, router]);

    // Handle search debounce
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchQuery);
        }, 300);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    // Reset page when search changes
    useEffect(() => {
        setPage(1);
    }, [debouncedSearch]);

    useEffect(() => {
        fetchList();
    }, [fetchList]);

    useEffect(() => {
        fetchContacts();

        // Listen for validation updates
        const handleUpdates = () => {
            console.log('Received contacts-updated event'); // Debug
            fetchContacts();
        };

        window.addEventListener('contacts-updated', handleUpdates);
        return () => window.removeEventListener('contacts-updated', handleUpdates);
    }, [fetchContacts]);

    const handleEditListName = async () => {
        if (!user || !newListName.trim()) return;

        setFormLoading(true);
        try {
            const response = await fetch(`/api/contact-lists/${listId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ name: newListName }),
            });
            const data = await response.json();
            if (data.success) {
                setList(prev => prev ? { ...prev, name: newListName } : null);
                setIsEditNameOpen(false);
            }
        } catch (error) {
            console.error('Error updating list:', error);
        } finally {
            setFormLoading(false);
        }
    };

    const handleDeleteList = async () => {
        if (!user) return;

        setFormLoading(true);
        try {
            const response = await fetch(`/api/contact-lists/${listId}`, {
                method: 'DELETE',
            });
            const data = await response.json();
            if (data.success) {
                router.push('/dashboard/contacts');
            }
        } catch (error) {
            console.error('Error deleting list:', error);
        } finally {
            setFormLoading(false);
        }
    };

    const handleDeleteContacts = async () => {
        if (!user || selectedContacts.size === 0) return;

        setFormLoading(true);
        try {
            const ids = Array.from(selectedContacts).join(',');
            await fetch(`/api/contacts?ids=${ids}`, {
                method: 'DELETE',
            });
            setSelectedContacts(new Set());
            setIsDeleteContactsOpen(false);
            fetchContacts();
            fetchList(); // Refresh count
        } catch (error) {
            console.error('Error deleting contacts:', error);
        } finally {
            setFormLoading(false);
        }
    };

    const handleDeleteSingleContact = async (id: string) => {
        if (!user) return;
        if (!confirm('Are you sure you want to delete this contact?')) return;

        setFormLoading(true);
        try {
            await fetch(`/api/contacts?id=${id}`, {
                method: 'DELETE',
            });
            fetchContacts();
            fetchList(); // Refresh count
            toast.success('Contact deleted');
        } catch (error) {
            console.error('Error deleting contact:', error);
            toast.error('Failed to delete contact');
        } finally {
            setFormLoading(false);
        }
    };

    const handleExport = async () => {
        if (!user) return;

        try {
            // Fetch all contacts for export
            const searchParams = new URLSearchParams({
                listId,
                page: '1',
                pageSize: '10000', // Get all
            });

            const response = await fetch(`/api/contacts?${searchParams}`);
            const data = await response.json();

            if (data.success) {
                let exportData = data.data;

                // If contacts are selected, only export those
                if (selectedContacts.size > 0) {
                    exportData = exportData.filter((c: Contact) => selectedContacts.has(c.id));
                }

                const csvData = exportData.map((c: Contact) => ({
                    email: c.email,
                    firstName: c.firstName || '',
                    lastName: c.lastName || '',
                    company: c.company || '',
                    jobTitle: c.jobTitle || '',
                    phone: c.phone || '',
                    linkedinUrl: c.linkedinUrl || '',
                    status: c.status,
                    tags: c.tags?.join(', ') || '',
                }));

                const csv = Papa.unparse(csvData);
                const blob = new Blob([csv], { type: 'text/csv' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${list?.name || 'contacts'}_${selectedContacts.size > 0 ? 'selected' : 'all'}.csv`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            }
        } catch (error) {
            console.error('Export error:', error);
        }
    };

    const handleSelectAll = () => {
        if (selectedContacts.size === contacts.length) {
            setSelectedContacts(new Set());
        } else {
            setSelectedContacts(new Set(contacts.map(c => c.id)));
        }
    };

    const toggleSelect = (id: string) => {
        const newSelected = new Set(selectedContacts);
        if (newSelected.has(id)) {
            newSelected.delete(id);
        } else {
            newSelected.add(id);
        }
        setSelectedContacts(newSelected);
    };

    const openContactSidebar = (contact: Contact) => {
        setSelectedContact(contact);
        setEditingContact({ ...contact });
        // Parse custom fields
        const cf = contact.customFields as Record<string, string> || {};
        setCustomFields(Object.entries(cf).map(([name, value]) => ({ name, value: value as string })));
    };

    const closeContactSidebar = () => {
        setSelectedContact(null);
        setEditingContact({});
        setCustomFields([]);
    };

    const addCustomField = () => {
        setCustomFields(prev => [...prev, { name: '', value: '' }]);
    };

    const updateCustomField = (index: number, field: 'name' | 'value', value: string) => {
        setCustomFields(prev => prev.map((cf, i) =>
            i === index ? { ...cf, [field]: value } : cf
        ));
    };

    const removeCustomField = (index: number) => {
        setCustomFields(prev => prev.filter((_, i) => i !== index));
    };

    const saveContact = async () => {
        if (!user || !selectedContact) return;

        setSavingContact(true);
        try {
            // Get existing custom fields from the contact
            const existingCustomFields = (selectedContact.customFields as Record<string, string>) || {};

            // Get custom fields from inline edits (seniority, department, etc from editingContact)
            const editedInlineCustomFields = (editingContact.customFields as Record<string, string>) || {};

            // Get custom fields from the custom fields array
            const arrayCustomFields: Record<string, string> = {};
            customFields.forEach(cf => {
                if (cf.name.trim()) {
                    arrayCustomFields[cf.name] = cf.value;
                }
            });

            // Merge all custom fields
            const mergedCustomFields = {
                ...existingCustomFields,
                ...editedInlineCustomFields,
                ...arrayCustomFields,
            };

            const response = await fetch('/api/contacts', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    id: selectedContact.id,
                    email: editingContact.email,
                    firstName: editingContact.firstName,
                    lastName: editingContact.lastName,
                    company: editingContact.company,
                    jobTitle: editingContact.jobTitle,
                    phone: editingContact.phone,
                    linkedinUrl: editingContact.linkedinUrl,
                    website: editingContact.website,
                    customFields: mergedCustomFields,
                }),
            });

            const data = await response.json();
            if (data.success) {
                toast.success('Contact saved successfully', 'Changes have been applied');
                fetchContacts();
                closeContactSidebar();
            } else {
                toast.error('Error saving contact', data.error || 'Unknown error');
            }
        } catch (error) {
            console.error('Error saving contact:', error);
            toast.error('Error saving contact', 'Please try again');
        } finally {
            setSavingContact(false);
        }
    };

    const { startValidation } = useValidation();

    const handleVerifyContacts = async () => {
        if (!user) return;

        let itemsToVerify: { id: string, email: string }[] = [];

        if (selectedContacts.size > 0) {
            // Use selected only
            // Note: contacts array only has current page. 
            // If selection spans pages (not possible in current UI but good for robust), we'd need more logic.
            // For now, assume selection is from current view.
            itemsToVerify = contacts
                .filter(c => selectedContacts.has(c.id))
                .map(c => ({ id: c.id, email: c.email }));
        } else {
            // Verify WHOLE LIST
            // We need to fetch all IDs and emails for this list
            toast.info('Fetching list contacts...', 'Preparing verification...');
            try {
                // Fetch up to 10k contacts for the list - lean query
                const searchParams = new URLSearchParams({
                    listId,
                    page: '1',
                    pageSize: '10000',
                });

                const response = await fetch(`/api/contacts?${searchParams}`);
                const data = await response.json();

                if (data.success && Array.isArray(data.data)) {
                    itemsToVerify = data.data.map((c: any) => ({ id: c.id, email: c.email }));
                }
            } catch (e) {
                console.error(e);
                toast.error('Failed to fetch list');
                return;
            }
        }

        if (itemsToVerify.length === 0) {
            toast.error('No contacts found to verify');
            return;
        }

        startValidation(itemsToVerify, listId);
    };

    const handleBlockEmails = async () => {
        if (!user || selectedContacts.size === 0) return;

        if (!confirm(`Block ${selectedContacts.size} email(s)? These contacts will not receive any emails.`)) return;

        setBlocking(true);
        try {
            const response = await fetch('/api/contacts/block', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ ids: Array.from(selectedContacts) }),
            });

            const data = await response.json();
            if (data.success) {
                toast.success('Emails blocked', `Blocked ${data.results.blocked} email(s)`);
                setSelectedContacts(new Set());
                fetchContacts();
            }
        } catch (error) {
            console.error('Block error:', error);
        } finally {
            setBlocking(false);
        }
    };

    const handleDeleteInvalid = async () => {
        if (!user) return;

        // Find contacts that are invalid
        // If we have full list in memory (contacts array), we can filter.
        // But if paginated, we should probably do this via API query or just current page.
        // Current implementation fetches current page. User probably wants to delete ALL invalid in list?
        // Let's ask via confirm.

        // Direct delete without confirm to solve "unclickable" feel
        // if (!confirm('Delete all invalid emails in this list? This action cannot be undone.')) return;

        console.log('Sending delete-invalid request for list:', listId);
        toast.info('Deleting invalid contacts...', 'This may take a few seconds');
        setFormLoading(true);
        try {
            const response = await fetch('/api/contacts/delete-invalid', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ listId }),
            });

            const data = await response.json();
            console.log('Delete response data:', data);

            if (data.success) {
                toast.success('Success', `Deleted ${data.deletedCount} invalid contacts`);
                // Force a hard refresh to ensure user sees the change
                setTimeout(() => {
                    window.location.reload();
                }, 1000);
            } else {
                toast.error('Error', data.error);
                setFormLoading(false);
            }
        } catch (error) {
            console.error('Error deleting invalid:', error);
            toast.error('Error deleting invalid contacts');
            setFormLoading(false);
        }
    };

    const getProviderBadge = (email: string) => {
        if (email.includes('@gmail')) return 'Google';
        if (email.includes('@outlook') || email.includes('@hotmail') || email.includes('@live')) return 'Microsoft';
        return 'Other';
    };

    const getValidationBadge = (contact: Contact) => {
        const validation = (contact.customFields as Record<string, unknown>)?.validation as string;
        if (validation === 'valid') {
            return (
                <Badge className="text-xs bg-emerald-50 text-emerald-600 border-emerald-200">
                    <CheckCircle2 className="h-3 w-3 mr-1" />
                    Valid
                </Badge>
            );
        }
        if (validation === 'invalid') {
            return (
                <Badge className="text-xs bg-red-50 text-red-600 border-red-200">
                    <X className="h-3 w-3 mr-1" />
                    Invalid
                </Badge>
            );
        }
        return (
            <Badge variant="outline" className="text-xs text-amber-600 border-amber-200 bg-amber-50">
                <AlertCircle className="h-3 w-3 mr-1" />
                Unverified
            </Badge>
        );
    };

    if (loading) {
        return (
            <div className="space-y-6 animate-fadeIn">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Skeleton className="h-8 w-8 rounded-full" />
                        <div>
                            <Skeleton className="h-8 w-48" />
                            <Skeleton className="h-4 w-24 mt-1" />
                        </div>
                    </div>
                    <Skeleton className="h-10 w-32" />
                </div>

                <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map((i) => (
                        <Skeleton key={i} className="h-10 w-32" />
                    ))}
                </div>

                <div className="flex gap-2">
                    {[1, 2, 3, 4].map((i) => (
                        <Skeleton key={i} className="h-8 w-24" />
                    ))}
                </div>

                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <div className="p-4 border-b border-gray-200">
                        <div className="flex gap-4">
                            {[1, 2, 3, 4, 5].map((i) => (
                                <Skeleton key={i} className="h-4 w-32" />
                            ))}
                        </div>
                    </div>
                    <div className="p-4 space-y-4">
                        {[1, 2, 3, 4, 5, 6].map((i) => (
                            <Skeleton key={i} className="h-12 w-full" />
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fadeIn pb-10">
            {/* 1. Header Banner */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 shadow-xl p-8 sm:p-10 stagger-animate stagger-animate-1">
                {/* Abstract shapes */}
                <div className="absolute top-0 right-0 -mt-20 -mr-20 w-96 h-96 bg-white/10 rounded-full blur-3xl"></div>
                <div className="absolute bottom-0 left-0 -mb-20 -ml-20 w-80 h-80 bg-blue-500/20 rounded-full blur-3xl"></div>

                <div className="relative z-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
                    <div className="flex items-center gap-4">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => router.push('/dashboard/contacts')}
                            className="rounded-full bg-white/10 hover:bg-white/20 text-white hover:text-white"
                        >
                            <ArrowLeft className="h-5 w-5" />
                        </Button>
                        <div>
                            <div className="flex items-center gap-3">
                                <h1 className="text-3xl font-bold text-white tracking-tight">{list?.name}</h1>
                                <Badge className="bg-white/20 text-white hover:bg-white/30 border-0 backdrop-blur-md">
                                    {total.toLocaleString()} contacts
                                </Badge>
                            </div>
                            <p className="text-indigo-100 flex items-center gap-2 mt-1">
                                <span className="flex h-2 w-2 rounded-full bg-emerald-400"></span>
                                Last updated {new Date().toLocaleDateString()}
                            </p>
                        </div>
                    </div>
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            className="bg-white/10 text-white border-white/20 hover:bg-white/20 hover:border-white/30 backdrop-blur-sm"
                            onClick={() => router.push(`/dashboard/contacts/lists/${listId}/import`)}
                        >
                            <Plus className="h-4 w-4 mr-2" />
                            Add Contacts
                        </Button>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    className="bg-white/10 text-white border-white/20 hover:bg-white/20 hover:border-white/30 backdrop-blur-sm"
                                >
                                    <Settings className="h-4 w-4 mr-2" />
                                    Options
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                                <DropdownMenuItem onClick={() => setIsEditNameOpen(true)}>
                                    <Pencil className="h-4 w-4 mr-2" />
                                    Edit List Name
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={handleExport}>
                                    <Download className="h-4 w-4 mr-2" />
                                    Export List
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={handleDeleteInvalid}
                                    className="text-red-600 focus:text-red-600 focus:bg-red-50"
                                >
                                    <Ban className="h-4 w-4 mr-2" />
                                    Delete Invalid
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => setIsDeleteListOpen(true)}
                                    className="text-red-600 focus:text-red-600 focus:bg-red-50"
                                >
                                    <Trash2 className="h-4 w-4 mr-2" />
                                    Delete List
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                </div>
            </div>

            {/* 2. Validation Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 stagger-animate stagger-animate-2">
                {[
                    { label: 'Total Contacts', value: total, icon: Users, color: 'text-blue-600', bg: 'bg-blue-100' },
                    { label: 'Valid Emails', value: contacts.filter(c => (c.customFields as any)?.validation === 'valid').length, icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-100' },
                    { label: 'Invalid', value: contacts.filter(c => (c.customFields as any)?.validation === 'invalid').length, icon: Ban, color: 'text-red-600', bg: 'bg-red-100' },
                    { label: 'Risky / Unknown', value: contacts.filter(c => !['valid', 'invalid'].includes((c.customFields as any)?.validation)).length, icon: AlertCircle, color: 'text-amber-600', bg: 'bg-amber-100' }
                ].map((stat, i) => (
                    <div key={i} className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 flex items-center gap-4 glassmorphism hover:shadow-md transition-all">
                        <div className={`h-10 w-10 rounded-full ${stat.bg} flex items-center justify-center ${stat.color}`}>
                            <stat.icon className="h-5 w-5" />
                        </div>
                        <div>
                            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">{stat.label}</p>
                            <p className="text-xl font-bold text-gray-900">{stat.value.toLocaleString()}</p>
                        </div>
                    </div>
                ))}
            </div>

            {/* 3. Toolbar & Actions */}
            <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col sm:flex-row items-center justify-between gap-4 stagger-animate stagger-animate-3 shadow-sm">
                <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-2 sm:pb-0">
                    <div className="relative w-full sm:w-64">
                        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                        <Input
                            placeholder="Search contacts..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pl-10 h-9 bg-gray-50 border-gray-200 focus:bg-white transition-all"
                        />
                    </div>
                    <div className="h-4 w-px bg-gray-300 mx-2 hidden sm:block" />
                    {/* Main actions now handled in Actions Bar */}
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={handleVerifyContacts} disabled={verifying} className="whitespace-nowrap">
                            {verifying ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Shield className="h-4 w-4 mr-2 text-indigo-600" />}
                            Verify List
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => window.open(`/hunter-email-finder?listId=${listId}`, '_blank')}
                            className="whitespace-nowrap"
                        >
                            <Sparkles className="h-4 w-4 mr-2 text-amber-500" />
                            Enrich Data
                        </Button>
                    </div>
                </div>

                {/* Bulk Actions */}
                <div className="flex items-center gap-2 text-sm ml-auto">
                    {selectedContacts.size > 0 && (
                        <>
                            <span className="text-sm font-medium text-indigo-600 bg-indigo-50 px-2 py-1 rounded-md">
                                {selectedContacts.size} selected
                            </span>
                            <div className="h-4 w-px bg-gray-300 mx-2" />

                            <Button
                                variant="outline"
                                size="sm"
                                className="text-red-600 hover:bg-red-50 border-red-200"
                                onClick={() => setIsDeleteContactsOpen(true)}
                            >
                                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                                Delete
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                className="text-gray-700"
                                onClick={handleBlockEmails}
                            >
                                <Ban className="h-3.5 w-3.5 mr-1.5" />
                                Block
                            </Button>
                        </>
                    )}

                    <Button variant="outline" size="sm" onClick={handleExport} title="Export Contacts">
                        <Download className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            {/* 4. Filter Tabs (Optional - could add All/Valid/Invalid filter tabs here) */}

            {/* 5. Contacts Data Table */}
            <div className="stagger-animate stagger-animate-3">
                <ContactsDataTable
                    contacts={contacts}
                    selectedContacts={selectedContacts}
                    onSelectContact={toggleSelect}
                    onSelectAll={handleSelectAll}
                    onRowClick={openContactSidebar}
                    page={page}
                    pageSize={pageSize}
                    total={total}
                    totalPages={totalPages}
                    onPageChange={setPage}
                    onPageSizeChange={setPageSize}
                    onDeleteContact={handleDeleteSingleContact}
                />
            </div>

            {/* Contact Sidebar */}
            {selectedContact && (
                <>
                    <div className="fixed inset-y-0 right-0 w-96 bg-white shadow-xl z-50 overflow-y-auto animate-in slide-in-from-right duration-300">
                        <div className="p-6">
                            <div className="flex items-center justify-between mb-6">
                                <div>
                                    <h2 className="text-lg font-semibold text-gray-900">Edit Contact</h2>
                                    <p className="text-sm text-gray-500">{selectedContact.email}</p>
                                </div>
                                <Button variant="ghost" size="icon" onClick={closeContactSidebar}>
                                    <X className="h-5 w-5" />
                                </Button>
                            </div>

                            <div className="space-y-4">
                                <div>
                                    <label className="text-sm font-medium text-gray-700">Email</label>
                                    <Input
                                        value={editingContact?.email || ''}
                                        onChange={(e) => setEditingContact(prev => ({ ...prev, email: e.target.value }))}
                                        className="mt-1"
                                    />
                                </div>

                                <div>
                                    <label className="text-sm font-medium text-gray-700">Email Provider</label>
                                    <Input
                                        value={getProviderBadge(editingContact?.email || '')}
                                        disabled
                                        className="mt-1 bg-gray-50"
                                    />
                                </div>

                                {/* Standard Fields */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-sm font-medium text-gray-700">First Name</label>
                                        <Input
                                            value={editingContact?.firstName || ''}
                                            onChange={(e) => setEditingContact(prev => ({ ...prev, firstName: e.target.value }))}
                                            className="mt-1"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-sm font-medium text-gray-700">Last Name</label>
                                        <Input
                                            value={editingContact?.lastName || ''}
                                            onChange={(e) => setEditingContact(prev => ({ ...prev, lastName: e.target.value }))}
                                            className="mt-1"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="text-sm font-medium text-gray-700">Company</label>
                                    <Input
                                        value={editingContact?.company || ''}
                                        onChange={(e) => setEditingContact(prev => ({ ...prev, company: e.target.value }))}
                                        className="mt-1"
                                    />
                                </div>

                                <div>
                                    <label className="text-sm font-medium text-gray-700">Position</label>
                                    <Input
                                        value={editingContact?.jobTitle || ''}
                                        onChange={(e) => setEditingContact(prev => ({ ...prev, jobTitle: e.target.value }))}
                                        className="mt-1"
                                    />
                                </div>

                                <div>
                                    <label className="text-sm font-medium text-gray-700">LinkedIn</label>
                                    <Input
                                        value={editingContact?.linkedinUrl || ''}
                                        onChange={(e) => setEditingContact(prev => ({ ...prev, linkedinUrl: e.target.value }))}
                                        className="mt-1"
                                    />
                                </div>

                                {/* Top Custom Fields */}
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="text-sm font-medium text-gray-700">Phone</label>
                                        <Input
                                            value={editingContact?.phone || ''}
                                            onChange={(e) => setEditingContact(prev => ({ ...prev, phone: e.target.value }))}
                                            className="mt-1"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-sm font-medium text-gray-700">Confidence</label>
                                        <Input
                                            value={(editingContact?.customFields as Record<string, string>)?.confidence || '90'}
                                            onChange={(e) => setEditingContact(prev => ({
                                                ...prev,
                                                customFields: { ...(prev.customFields as Record<string, string>), confidence: e.target.value }
                                            }))}
                                            className="mt-1"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-sm font-medium text-gray-700">Seniority</label>
                                        <Input
                                            value={(editingContact?.customFields as Record<string, string>)?.seniority || ''}
                                            onChange={(e) => setEditingContact(prev => ({
                                                ...prev,
                                                customFields: { ...(prev.customFields as Record<string, string>), seniority: e.target.value }
                                            }))}
                                            className="mt-1"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-sm font-medium text-gray-700">Department</label>
                                        <Input
                                            value={(editingContact?.customFields as Record<string, string>)?.department || ''}
                                            onChange={(e) => setEditingContact(prev => ({
                                                ...prev,
                                                customFields: { ...(prev.customFields as Record<string, string>), department: e.target.value }
                                            }))}
                                            className="mt-1"
                                        />
                                    </div>
                                </div>

                                {/* Dynamic Custom Fields */}
                                <div className="pt-4 border-t border-gray-200">
                                    <div className="flex items-center justify-between mb-3">
                                        <label className="text-sm font-medium text-gray-700">Custom Fields</label>
                                        <Button variant="outline" size="sm" onClick={addCustomField}>
                                            + Add Field
                                        </Button>
                                    </div>
                                    {customFields.map((cf, index) => (
                                        <div key={index} className="flex gap-2 mb-2">
                                            <Input
                                                value={cf.name}
                                                onChange={(e) => updateCustomField(index, 'name', e.target.value)}
                                                placeholder="Name"
                                                className="flex-1"
                                            />
                                            <Input
                                                value={cf.value}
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

                                {/* Actions */}
                                <div className="flex gap-2 pt-4">
                                    <Button variant="outline" className="flex-1" onClick={closeContactSidebar}>
                                        Cancel
                                    </Button>
                                    <Button className="flex-1" onClick={saveContact} disabled={savingContact}>
                                        {savingContact ? 'Saving...' : 'Save Changes'}
                                    </Button>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Backdrop */}
                    <div className="fixed inset-0 bg-gray-900/20 z-40" onClick={closeContactSidebar} />
                </>
            )}

            {/* Edit List Name Dialog */}
            <Dialog open={isEditNameOpen} onOpenChange={setIsEditNameOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Edit List Name</DialogTitle>
                        <DialogDescription>Enter a new name for this contact list</DialogDescription>
                    </DialogHeader>
                    <div className="py-4">
                        <Input
                            value={newListName}
                            onChange={(e) => setNewListName(e.target.value)}
                            placeholder="List name"
                        />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsEditNameOpen(false)}>Cancel</Button>
                        <Button onClick={handleEditListName} disabled={formLoading}>
                            {formLoading ? 'Saving...' : 'Save'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete List Dialog */}
            <Dialog open={isDeleteListOpen} onOpenChange={setIsDeleteListOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete List</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete &quot;{list?.name}&quot;? This will remove the list and all contacts.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsDeleteListOpen(false)}>Cancel</Button>
                        <Button variant="destructive" onClick={handleDeleteList} disabled={formLoading}>
                            {formLoading ? 'Deleting...' : 'Delete List'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Contacts Dialog */}
            <Dialog open={isDeleteContactsOpen} onOpenChange={setIsDeleteContactsOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Contacts</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete {selectedContacts.size} contact(s)? This action cannot be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsDeleteContactsOpen(false)}>Cancel</Button>
                        <Button variant="destructive" onClick={handleDeleteContacts} disabled={formLoading}>
                            {formLoading ? 'Deleting...' : 'Delete Contacts'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
