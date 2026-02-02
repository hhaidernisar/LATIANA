'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
    Search,
    Plus,
    ChevronLeft,
    ChevronRight,
    Ban,
    Users,
    List,
    ShieldCheck,
    AlertCircle,
    Trash,
    Copy,
    MoreHorizontal,
    Sparkles
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Checkbox } from '@/components/ui/checkbox';
import { useSession } from 'next-auth/react';
import { ContactList } from '@/types';
import Link from 'next/link';

export default function ContactsPage() {
    const router = useRouter();
    const { data: session } = useSession();
    const user = session?.user;
    const [lists, setLists] = useState<ContactList[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);

    const [selectedLists, setSelectedLists] = useState<string[]>([]);

    // Stats for the overview cards
    const [stats, setStats] = useState({
        totalContactsInDB: 0,
        totalLists: 0,
        totalContactsInLists: 0
    });

    const fetchStats = useCallback(async () => {
        if (!user) return;
        try {
            // Fetch dashboard stats to get the DB total
            const response = await fetch('/api/dashboard');
            const data = await response.json();
            if (data.success && data.data?.stats) {
                setStats(prev => ({
                    ...prev,
                    totalContactsInDB: data.data.stats.totalContacts || 0
                }));
            }
        } catch (error) {
            console.error('Error fetching global stats:', error);
        }

    }, [user]);

    const fetchLists = useCallback(async () => {
        if (!user) return;

        try {
            const params = new URLSearchParams({
                page: page.toString(),
                pageSize: '10',
                ...(searchQuery && { search: searchQuery }),
            });

            const response = await fetch(`/api/contact-lists?${params}`);
            const data = await response.json();

            if (data.success) {
                setLists(data.data);
                setTotalPages(data.totalPages || 1);

                // Calculate stats from lists (this is paged, so it might not differ from total DB count much if user has few lists)
                // Ideally backend would give us these aggregations
                setStats(prev => ({
                    ...prev,
                    totalLists: data.total || data.data.length, // approximation if total not returned
                    totalContactsInLists: data.data.reduce((acc: number, list: ContactList) => acc + (list.contactCount || 0), 0)
                }));
            }
        } catch (error) {
            console.error('Error fetching lists:', error);
        } finally {
            setLoading(false);
        }

    }, [user, page, searchQuery]);

    useEffect(() => {
        fetchLists();
        fetchStats();
    }, [fetchLists, fetchStats]);

    // Auto-search on typing with debounce
    useEffect(() => {
        const debounce = setTimeout(() => {
            setPage(1);
        }, 300);
        return () => clearTimeout(debounce);
    }, [searchQuery]);

    const handleDuplicate = async (listId: string, listName: string) => {
        if (!user) return;

        try {
            const response = await fetch('/api/contact-lists', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ name: `${listName} (Copy)` }),
            });

            const data = await response.json();
            if (data.success) {
                // Copy contacts from original list to new list
                await fetch(`/api/contact-lists/${data.data.id}/duplicate`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ sourceListId: listId }),
                });
                fetchLists();
            }
        } catch (error) {
            console.error('Error duplicating list:', error);
        }
    };

    const toggleSelectAll = () => {
        if (selectedLists.length === lists.length) {
            setSelectedLists([]);
        } else {
            setSelectedLists(lists.map(l => l.id));
        }
    };

    const toggleSelect = (id: string) => {
        setSelectedLists(prev =>
            prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
        );
    };

    const handleBulkDelete = async () => {
        if (!user || selectedLists.length === 0) return;
        if (!confirm(`Are you sure you want to delete ${selectedLists.length} lists? This cannot be undone.`)) return;

        try {
            const response = await fetch(`/api/contact-lists?ids=${selectedLists.join(',')}`, {
                method: 'DELETE',
            });

            const data = await response.json();

            if (response.ok && data.success) {
                fetchLists();
                fetchStats();
                setSelectedLists([]);

                const toastDiv = document.createElement('div');
                toastDiv.className = 'fixed bottom-4 right-4 bg-green-600 text-white px-6 py-3 rounded-lg shadow-lg z-50 animate-in slide-in-from-bottom';
                toastDiv.textContent = `✓ ${data.count || selectedLists.length} lists deleted successfully`;
                document.body.appendChild(toastDiv);
                setTimeout(() => toastDiv.remove(), 3000);
            } else {
                throw new Error(data.error || 'Failed to delete lists');
            }
        } catch (error: any) {
            console.error('Error deleting lists:', error);
            const toastDiv = document.createElement('div');
            toastDiv.className = 'fixed bottom-4 right-4 bg-red-600 text-white px-6 py-3 rounded-lg shadow-lg z-50 animate-in slide-in-from-bottom';
            toastDiv.textContent = `✗ ${error.message}`;
            document.body.appendChild(toastDiv);
            setTimeout(() => toastDiv.remove(), 3000);
        }
    };

    const handleDelete = async (listId: string) => {
        if (!user) return;
        if (!confirm('Are you sure you want to delete this list? This cannot be undone.')) return;

        try {
            const response = await fetch(`/api/contact-lists/${listId}`, {
                method: 'DELETE',
            });

            const data = await response.json();

            if (response.ok && data.success) {
                // Success - refetch lists
                fetchLists();
                fetchStats();

                // Show success feedback
                const toastDiv = document.createElement('div');
                toastDiv.className = 'fixed bottom-4 right-4 bg-green-600 text-white px-6 py-3 rounded-lg shadow-lg z-50 animate-in slide-in-from-bottom';
                toastDiv.textContent = '✓ List deleted successfully';
                document.body.appendChild(toastDiv);
                setTimeout(() => toastDiv.remove(), 3000);
            } else {
                throw new Error(data.error || 'Failed to delete list');
            }
        } catch (error: any) {
            console.error('Error deleting list:', error);

            // Show error feedback
            const toastDiv = document.createElement('div');
            toastDiv.className = 'fixed bottom-4 right-4 bg-red-600 text-white px-6 py-3 rounded-lg shadow-lg z-50 animate-in slide-in-from-bottom';
            toastDiv.textContent = `✗ ${error.message || 'Failed to delete list'}`;
            document.body.appendChild(toastDiv);
            setTimeout(() => toastDiv.remove(), 3000);
        }
    };

    const formatDate = (date: string | Date) => {
        return new Date(date).toLocaleDateString('en-US', {
            month: 'short',
            day: '2-digit',
            year: 'numeric',
        });
    };

    if (loading) {
        return (
            <div className="space-y-6 animate-fadeIn">
                <div className="flex items-center justify-between">
                    <Skeleton className="h-8 w-32" />
                    <div className="flex gap-3">
                        <Skeleton className="h-10 w-32" />
                        <Skeleton className="h-10 w-48" />
                    </div>
                </div>

                <div className="max-w-xs">
                    <Skeleton className="h-10 w-full" />
                </div>

                <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                    <div className="border-b border-gray-200 px-6 py-4">
                        <div className="flex gap-4">
                            <Skeleton className="h-4 w-32" />
                            <Skeleton className="h-4 w-24" />
                            <Skeleton className="h-4 w-24" />
                            <Skeleton className="h-4 w-24 ml-auto" />
                        </div>
                    </div>
                    <div className="p-6 space-y-6">
                        {[1, 2, 3, 4, 5].map((i) => (
                            <Skeleton key={i} className="h-8 w-full" />
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fadeIn pb-10">
            {/* 1. Gradient Welcome Banner */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-lg p-6 sm:p-10 stagger-animate stagger-animate-1">
                <div className="absolute top-0 right-0 p-4 opacity-10">
                    <Users className="w-64 h-64 transform translate-x-12 -translate-y-12" />
                </div>

                <div className="relative z-10">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div>
                            <h1 className="text-3xl font-bold mb-2">My Contacts</h1>
                            <p className="text-indigo-100 max-w-xl">
                                Manage your leads and contact lists. Organize your audience for better campaign targeting.
                            </p>
                        </div>
                        <Button
                            onClick={() => router.push('/dashboard/contacts/lists/new')}
                            className="bg-white text-indigo-600 hover:bg-indigo-50 border-0 shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1 font-semibold"
                            size="lg"
                        >
                            <Plus className="h-5 w-5 mr-2" />
                            Create List
                        </Button>
                    </div>
                </div>
            </div>

            {/* 2. Stats Grid - To clarify totals */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 stagger-animate stagger-animate-2">
                {/* Total Contacts Card */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 flex items-center gap-4 glassmorphism hover:shadow-md transition-all duration-300">
                    <div className="h-12 w-12 rounded-full bg-violet-100 flex items-center justify-center text-violet-600 shrink-0">
                        <Users className="h-6 w-6" />
                    </div>
                    <div>
                        <p className="text-sm font-medium text-gray-500">Total Contacts in DB</p>
                        <h3 className="text-2xl font-bold text-gray-900 count-animate">
                            {stats.totalContactsInDB?.toLocaleString() || 0}
                        </h3>
                    </div>
                </div>

                {/* Contacts in Lists Card - To compare with DB Total */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 flex items-center gap-4 glassmorphism hover:shadow-md transition-all duration-300">
                    <div className="h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 shrink-0">
                        <Users className="h-6 w-6" />
                    </div>
                    <div>
                        <p className="text-sm font-medium text-gray-500">Contacts in Lists</p>
                        <div className="flex items-baseline gap-2">
                            <h3 className="text-2xl font-bold text-gray-900 count-animate">
                                {stats.totalContactsInLists?.toLocaleString() || 0}
                            </h3>
                            <span className="text-xs text-gray-400 font-medium">in {lists.length} lists</span>
                        </div>
                    </div>
                </div>

                {/* Global Block List Card */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 flex items-center gap-4 glassmorphism hover:shadow-md transition-all duration-300 cursor-pointer group" onClick={() => {/* Navigate to block list */ }}>
                    <div className="h-12 w-12 rounded-full bg-red-100 flex items-center justify-center text-red-600 shrink-0 group-hover:scale-110 transition-transform">
                        <Ban className="h-6 w-6" />
                    </div>
                    <div>
                        <p className="text-sm font-medium text-gray-500">Suppression List</p>
                        <p className="text-sm text-indigo-600 font-medium group-hover:underline">Manage blocked emails &rarr;</p>
                    </div>
                </div>
            </div>

            {/* AI Icebreaker Info Banner */}
            <div className="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 stagger-animate stagger-animate-2">
                <div className="h-8 w-8 rounded-lg bg-amber-100 flex items-center justify-center text-amber-600 shrink-0">
                    <Sparkles className="h-4 w-4" />
                </div>
                <div>
                    <h4 className="font-semibold text-amber-900 text-sm">✨ AI Icebreaker Available</h4>
                    <p className="text-xs text-amber-700 mt-0.5">
                        Generate personalized opening lines for your contacts using AI. Add LinkedIn bios or website data to your contacts for best results.
                        Use <code className="bg-white px-1 rounded border border-amber-200 text-amber-800">{"{{icebreaker}}"}</code> in your campaign templates.
                    </p>
                </div>
            </div>

            {/* 3. Controls & Filter */}
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-6 stagger-animate stagger-animate-3">
                <div className="relative w-full sm:w-80">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                    <Input
                        placeholder="Search your lists..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-10 h-11 bg-white border-gray-200 focus:border-indigo-500 focus:ring-indigo-500 rounded-xl shadow-sm"
                    />
                </div>
                {selectedLists.length > 0 && (
                    <Button
                        variant="destructive"
                        onClick={handleBulkDelete}
                        className="animate-in fade-in zoom-in duration-200"
                    >
                        <Trash className="h-4 w-4 mr-2" />
                        Delete Selected ({selectedLists.length})
                    </Button>
                )}
            </div>

            {/* 4. Contact Lists Table */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden stagger-animate stagger-animate-3">
                <div className="h-1 bg-gradient-to-r from-violet-500 via-indigo-500 to-blue-500"></div>

                <div className="md:hidden">
                    <div className="divide-y divide-gray-100">
                        {lists.map((list) => (
                            <div key={list.id} className={`p-4 ${selectedLists.includes(list.id) ? 'bg-indigo-50/50' : 'bg-white'}`}>
                                <div className="flex items-start justify-between mb-3">
                                    <div className="flex items-center gap-3">
                                        <Checkbox
                                            checked={selectedLists.includes(list.id)}
                                            onCheckedChange={() => toggleSelect(list.id)}
                                        />
                                        <div>
                                            <button
                                                onClick={() => router.push(`/dashboard/contacts/lists/${list.id}`)}
                                                className="font-semibold text-gray-900 text-sm hover:text-indigo-600 transition-colors text-left"
                                            >
                                                {list.name}
                                            </button>
                                            <div className="flex items-center mt-1 text-xs text-gray-500">
                                                <span>{formatDate(list.createdAt)}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-400 hover:text-gray-600 -mr-2">
                                                <MoreHorizontal className="h-4 w-4" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            <DropdownMenuItem onClick={() => handleDuplicate(list.id, list.name)}>
                                                <Copy className="h-4 w-4 mr-2" /> Duplicate
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                                onClick={() => handleDelete(list.id)}
                                                className="text-red-600 focus:text-red-600 focus:bg-red-50"
                                            >
                                                <Trash className="h-4 w-4 mr-2" /> Delete
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                                <div className="flex items-center justify-between pl-8">
                                    <Badge variant="outline" className="text-[10px] h-5 px-1.5 text-gray-500 border-gray-200 bg-gray-50">
                                        Active
                                    </Badge>
                                    <div className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                                        {list.contactCount?.toLocaleString() || 0} Contacts
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-gray-50/50 border-b border-gray-100">
                            <tr>
                                <th className="px-6 py-4 w-12 text-center">
                                    <Checkbox
                                        checked={selectedLists.length === lists.length && lists.length > 0}
                                        onCheckedChange={toggleSelectAll}
                                    />
                                </th>
                                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">List Name</th>
                                <th className="px-6 py-4 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">Contacts</th>
                                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Created</th>
                                <th className="px-6 py-4 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {lists.map((list) => (
                                <tr key={list.id} className={`group transition-colors duration-200 ${selectedLists.includes(list.id) ? 'bg-indigo-50/50' : 'hover:bg-gray-50/80'}`}>
                                    <td className="px-6 py-4 text-center">
                                        <Checkbox
                                            checked={selectedLists.includes(list.id)}
                                            onCheckedChange={() => toggleSelect(list.id)}
                                        />
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex items-center">
                                            <div className="h-10 w-10 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center mr-3 group-hover:scale-105 transition-transform duration-300">
                                                <List className="h-5 w-5" />
                                            </div>
                                            <div>
                                                <button
                                                    onClick={() => router.push(`/dashboard/contacts/lists/${list.id}`)}
                                                    className="font-semibold text-gray-900 hover:text-indigo-600 transition-colors text-left block"
                                                >
                                                    {list.name}
                                                </button>
                                                <div className="flex items-center mt-1">
                                                    <Badge variant="outline" className="text-[10px] h-5 px-1.5 text-gray-500 border-gray-200 bg-gray-50">
                                                        Active
                                                    </Badge>
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <div className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700">
                                            {list.contactCount?.toLocaleString() || 0}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-sm text-gray-500">
                                        {formatDate(list.createdAt)}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50"
                                                onClick={() => handleDuplicate(list.id, list.name)}
                                                title="Duplicate List"
                                            >
                                                <Copy className="h-4 w-4" />
                                            </Button>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-400 hover:text-gray-600">
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuItem
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleDelete(list.id);
                                                        }}
                                                        className="text-red-600 focus:text-red-600 focus:bg-red-50 cursor-pointer"
                                                    >
                                                        <Trash className="h-4 w-4 mr-2" />
                                                        Delete List
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {lists.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-6 py-16 text-center">
                                        <div className="flex flex-col items-center justify-center">
                                            <div className="h-16 w-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
                                                <Users className="h-8 w-8 text-gray-400" />
                                            </div>
                                            <h3 className="text-lg font-medium text-gray-900 mb-1">
                                                {stats.totalContactsInDB > 0 ? 'No lists created yet' : 'No lists yet'}
                                            </h3>
                                            <p className="text-gray-500 mb-6 max-w-sm">
                                                {stats.totalContactsInDB > 0
                                                    ? `You have ${stats.totalContactsInDB} contacts in your database. Create a list to organize them.`
                                                    : 'Create your first contact list to start managing your leads and launching campaigns.'}
                                            </p>
                                            <div className="flex gap-3">
                                                <Button onClick={() => router.push('/dashboard/contacts/lists/new')}>
                                                    <Plus className="h-4 w-4 mr-2" />
                                                    Create First List
                                                </Button>
                                                {stats.totalContactsInDB > 0 && (
                                                    <Button
                                                        variant="destructive"
                                                        onClick={async () => {
                                                            if (!confirm('Are you sure you want to delete ALL contacts? This cannot be undone.')) return;
                                                            if (!user) return;

                                                            try {
                                                                const res = await fetch('/api/contacts?deleteAll=true', {
                                                                    method: 'DELETE',
                                                                });
                                                                if (res.ok) {
                                                                    setStats(prev => ({ ...prev, totalContactsInDB: 0 }));
                                                                    // Optional: show toast success
                                                                }
                                                            } catch (err) {
                                                                console.error(err);
                                                            }
                                                        }}
                                                    >
                                                        <Trash className="h-4 w-4 mr-2" />
                                                        Delete All Contacts
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                    <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200 bg-gray-50/30">
                        <div className="text-xs text-gray-500">
                            Page <span className="font-medium">{page}</span> of <span className="font-medium">{totalPages}</span>
                        </div>
                        <div className="flex gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setPage(page - 1)}
                                disabled={page === 1}
                                className="h-8 text-xs"
                            >
                                <ChevronLeft className="h-3 w-3 mr-1" /> Previous
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setPage(page + 1)}
                                disabled={page === totalPages}
                                className="h-8 text-xs"
                            >
                                Next <ChevronRight className="h-3 w-3 ml-1" />
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
