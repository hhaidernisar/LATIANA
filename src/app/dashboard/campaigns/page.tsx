'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
    Plus,
    Search,
    Play,
    Pause,
    MoreHorizontal,
    ChevronDown,
    Trash2,
    Copy,
    Download,
    Share2,
    Edit3,
    Sparkles,
    RefreshCw,
    AlertCircle,
    CheckCircle2,
    Infinity,
    Megaphone,
    Send,
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useSession } from 'next-auth/react';
import { Campaign, CampaignStatus } from '@/types';

type SortOption = 'newest' | 'oldest' | 'name_asc' | 'name_desc';
type StatusFilter = 'all' | 'active' | 'draft' | 'paused' | 'error' | 'completed' | 'evergreen';

// Enhanced Status badge styles with glassmorphism
const getStatusBadge = (status: CampaignStatus) => {
    switch (status) {
        case 'active':
            return (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-500 to-green-500 text-white shadow-lg shadow-emerald-500/30 hover:shadow-xl hover:shadow-emerald-500/40 transition-all">
                    <Play className="h-3.5 w-3.5" />
                    Active
                </span>
            );
        case 'paused':
            return (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-lg shadow-amber-500/30 hover:shadow-xl hover:shadow-amber-500/40 transition-all">
                    <Pause className="h-3.5 w-3.5" />
                    Paused
                </span>
            );
        case 'completed':
            return (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-gray-500 to-gray-600 text-white shadow-lg shadow-gray-500/30 hover:shadow-xl hover:shadow-gray-500/40 transition-all">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Completed
                </span>
            );
        case 'error':
            return (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-red-500 to-rose-600 text-white shadow-lg shadow-red-500/30 hover:shadow-xl hover:shadow-red-500/40 transition-all animate-pulse">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Error
                </span>
            );
        case 'evergreen':
            return (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-blue-500 to-indigo-500 text-white shadow-lg shadow-blue-500/30 hover:shadow-xl hover:shadow-blue-500/40 transition-all">
                    <Infinity className="h-3.5 w-3.5" />
                    Evergreen
                </span>
            );
        default:
            return (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-gradient-to-r from-gray-400 to-gray-500 text-white shadow-lg shadow-gray-400/30 hover:shadow-xl hover:shadow-gray-400/40 transition-all">
                    <Edit3 className="h-3.5 w-3.5" />
                    Draft
                </span>
            );
    }
};

// Status filter options
const statusOptions: { value: StatusFilter; label: string; icon: React.ReactNode }[] = [
    { value: 'all', label: 'All statuses', icon: <Sparkles className="h-4 w-4" /> },
    { value: 'active', label: 'Active', icon: <Play className="h-4 w-4 text-emerald-600" /> },
    { value: 'draft', label: 'Draft', icon: <Edit3 className="h-4 w-4 text-secondary" /> },
    { value: 'paused', label: 'Paused', icon: <Pause className="h-4 w-4 text-amber-600" /> },
    { value: 'error', label: 'Error', icon: <AlertCircle className="h-4 w-4 text-red-600" /> },
    { value: 'completed', label: 'Completed', icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" /> },
    { value: 'evergreen', label: 'Evergreen', icon: <Infinity className="h-4 w-4 text-blue-600" /> },
];

// Sort options
const sortOptions: { value: SortOption; label: string }[] = [
    { value: 'newest', label: 'Newest first' },
    { value: 'oldest', label: 'Oldest first' },
    { value: 'name_asc', label: 'Name A-Z' },
    { value: 'name_desc', label: 'Name Z-A' },
];

export default function CampaignsPage() {
    const { data: session } = useSession();
    const user = session?.user;
    const [campaigns, setCampaigns] = useState<Campaign[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [filterStatus, setFilterStatus] = useState<StatusFilter>('all');
    const [sortBy, setSortBy] = useState<SortOption>('newest');
    const [selectedCampaigns, setSelectedCampaigns] = useState<Set<string>>(new Set());

    // Dropdown states
    const [statusDropdownOpen, setStatusDropdownOpen] = useState(false);
    const [sortDropdownOpen, setSortDropdownOpen] = useState(false);
    const [actionDropdownOpen, setActionDropdownOpen] = useState<string | null>(null);

    // Modal states
    const [isNewCampaignOpen, setIsNewCampaignOpen] = useState(false);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [isBulkDeleteOpen, setIsBulkDeleteOpen] = useState(false);
    const [isRenameOpen, setIsRenameOpen] = useState(false);
    const [newCampaignName, setNewCampaignName] = useState('');
    const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
    const [renameName, setRenameName] = useState('');
    const [saving, setSaving] = useState(false);

    // Refs for click outside
    const statusDropdownRef = useRef<HTMLDivElement>(null);
    const sortDropdownRef = useRef<HTMLDivElement>(null);
    const actionDropdownRef = useRef<HTMLDivElement>(null);

    // Close dropdowns on outside click
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (statusDropdownRef.current && !statusDropdownRef.current.contains(e.target as Node)) {
                setStatusDropdownOpen(false);
            }
            if (sortDropdownRef.current && !sortDropdownRef.current.contains(e.target as Node)) {
                setSortDropdownOpen(false);
            }
            // Only close action dropdown if click is outside of it
            if (actionDropdownRef.current && !actionDropdownRef.current.contains(e.target as Node)) {
                setActionDropdownOpen(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const fetchCampaigns = useCallback(async () => {
        if (!user) return;

        try {
            const response = await fetch('/api/campaigns');
            const data = await response.json();

            if (data.success) {
                setCampaigns(data.data);
            }
        } catch (error) {
            console.error('Error fetching campaigns:', error);
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        fetchCampaigns();

        // Poll for status updates every 10 seconds
        const pollInterval = setInterval(() => {
            fetchCampaigns();
        }, 10000);

        return () => clearInterval(pollInterval);
    }, [fetchCampaigns]);

    // Filter and sort campaigns
    const filteredCampaigns = campaigns
        .filter((campaign) => {
            if (searchQuery && !campaign.name.toLowerCase().includes(searchQuery.toLowerCase())) {
                return false;
            }
            if (filterStatus !== 'all' && campaign.status !== filterStatus) {
                return false;
            }
            return true;
        })
        .sort((a, b) => {
            switch (sortBy) {
                case 'oldest':
                    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
                case 'name_asc':
                    return a.name.localeCompare(b.name);
                case 'name_desc':
                    return b.name.localeCompare(a.name);
                default:
                    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
            }
        });

    // Create new campaign
    const handleCreateCampaign = async () => {
        console.log('handleCreateCampaign called. User:', user ? 'Authenticated' : 'Not Authenticated');
        if (!newCampaignName.trim()) {
            alert('Please enter a campaign name');
            return;
        }
        if (!user) {
            alert('You must be logged in to create a campaign');
            return;
        }

        setSaving(true);
        try {
            console.log('Sending create request...');
            const response = await fetch('/api/campaigns', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    name: newCampaignName.trim(),
                    status: 'draft',
                }),
            });

            const data = await response.json();
            console.log('Create campaign response:', data);

            if (data.success) {
                setIsNewCampaignOpen(false);
                setNewCampaignName('');
                window.location.href = `/dashboard/campaigns/${data.data.id}`;
            } else {
                console.error('Campaign creation failed:', data.error);
                alert(`Failed to create campaign: ${data.error || 'Unknown error'}`);
            }
        } catch (error) {
            console.error('Error creating campaign:', error);
            alert(`Error creating campaign: ${error instanceof Error ? error.message : String(error)}`);
        } finally {
            setSaving(false);
        }
    };

    // Delete campaign
    const handleDelete = async () => {
        if (!selectedCampaign || !user) return;

        try {
            await fetch(`/api/campaigns?id=${selectedCampaign.id}`, {
                method: 'DELETE',
            });
            setIsDeleteOpen(false);
            setSelectedCampaign(null);
            fetchCampaigns();
        } catch (error) {
            console.error('Error deleting campaign:', error);
        }
    };

    // Rename campaign
    const handleRename = async () => {
        if (!selectedCampaign || !renameName.trim() || !user) return;

        try {
            await fetch('/api/campaigns', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ id: selectedCampaign.id, name: renameName.trim() }),
            });
            setIsRenameOpen(false);
            setSelectedCampaign(null);
            setRenameName('');
            fetchCampaigns();
        } catch (error) {
            console.error('Error renaming campaign:', error);
        }
    };

    // Duplicate campaign
    const handleDuplicate = async (campaign: Campaign) => {
        if (!user) return;

        try {
            await fetch('/api/campaigns', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    name: `${campaign.name} (Copy)`,
                    status: 'draft',
                    sourceCampaignId: campaign.id,
                }),
            });
            fetchCampaigns();
        } catch (error) {
            console.error('Error duplicating campaign:', error);
        }
    };

    // Toggle selection
    const toggleSelect = (id: string) => {
        const newSelected = new Set(selectedCampaigns);
        if (newSelected.has(id)) {
            newSelected.delete(id);
        } else {
            newSelected.add(id);
        }
        setSelectedCampaigns(newSelected);
    };

    const toggleSelectAll = () => {
        if (selectedCampaigns.size === filteredCampaigns.length) {
            setSelectedCampaigns(new Set());
        } else {
            setSelectedCampaigns(new Set(filteredCampaigns.map(c => c.id)));
        }
    };

    // Bulk delete - opens confirmation modal
    const openBulkDeleteModal = () => {
        if (selectedCampaigns.size === 0) return;
        setIsBulkDeleteOpen(true);
    };

    // Actually perform bulk delete (called from modal)
    const confirmBulkDelete = async () => {
        if (selectedCampaigns.size === 0 || !user) return;

        try {
            // Delete each selected campaign
            for (const campaignId of selectedCampaigns) {
                await fetch(`/api/campaigns?id=${campaignId}`, {
                    method: 'DELETE',
                });
            }
            setSelectedCampaigns(new Set());
            setIsBulkDeleteOpen(false);
            fetchCampaigns();
        } catch (error) {
            console.error('Error deleting campaigns:', error);
        }
    };


    const calculateProgress = (campaign: Campaign) => {
        if (!campaign.totalContacts || campaign.totalContacts === 0) return 0;

        // NEW LOGIC: Progress = (Fully Processed Contacts / Total Contacts) × 100
        // Instead of using sentCount (which counts all emails sent),
        // we should count contacts that are fully processed:
        // - completed (all steps sent)
        // - replied (early exit)
        // - bounced (early exit)
        // - unsubscribed (early exit)

        // Since the campaign object doesn't have fullyProcessedCount,
        // we fall back to the old calculation for display purposes
        // The actual progress will be recalculated by the API after each send
        const contacted = Math.min(campaign.sentCount || 0, campaign.totalContacts);
        return Math.min(100, Math.round((contacted / campaign.totalContacts) * 100));
    };

    if (loading) {
        return (
            <div className="space-y-6 animate-fadeIn">
                <div className="flex items-center justify-between">
                    <Skeleton className="h-8 w-48" />
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
                    <Skeleton className="h-10 w-full sm:w-64" />
                    <div className="flex items-center gap-3">
                        <Skeleton className="h-10 w-32" />
                        <Skeleton className="h-10 w-32" />
                        <Skeleton className="h-10 w-32" />
                    </div>
                </div>

                <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-soft">
                    <div className="border-b border-gray-200 bg-gray-50 px-4 py-3">
                        <div className="flex gap-4">
                            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                                <Skeleton key={i} className="h-4 w-24" />
                            ))}
                        </div>
                    </div>
                    <div className="p-4 space-y-4">
                        {[1, 2, 3, 4, 5].map((i) => (
                            <Skeleton key={i} className="h-12 w-full" />
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-8 pb-8">
            {/* Enhanced Header with Gradient Banner */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-violet-600 via-purple-600 to-indigo-600 shadow-2xl shadow-violet-500/20 p-8 sm:p-10 text-white stagger-animate stagger-animate-1">
                {/* Animated background decorations */}
                <div className="absolute top-0 right-0 -mt-20 -mr-20 w-96 h-96 bg-white/10 rounded-full blur-3xl animate-pulse"></div>
                <div className="absolute bottom-0 left-0 -mb-20 -ml-20 w-80 h-80 bg-pink-500/10 rounded-full blur-3xl"></div>

                {/* Glassmorphism overlay */}
                <div className="absolute inset-0 backdrop-blur-3xl bg-gradient-to-br from-white/5 to-transparent"></div>

                <div className="relative z-10">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
                        <div className="space-y-3">
                            <div className="flex items-center gap-2">
                                <div className="p-2 rounded-xl bg-white/10 backdrop-blur-sm border border-white/20">
                                    <Megaphone className="h-5 w-5 text-white" />
                                </div>
                                <span className="text-sm font-semibold text-white/90 uppercase tracking-wider">Campaign Management</span>
                            </div>
                            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
                                Email Campaigns
                            </h1>
                            <p className="text-violet-100 text-base sm:text-lg max-w-2xl">
                                Create, launch, and manage powerful outreach campaigns to connect with your audience
                            </p>
                        </div>
                        <Button
                            onClick={() => setIsNewCampaignOpen(true)}
                            className="group relative overflow-hidden bg-white text-violet-600 hover:bg-white/95 hover:text-violet-700 shadow-xl hover:shadow-2xl transition-all duration-300 transform hover:-translate-y-1 hover:scale-105 px-6 py-6 h-auto text-base font-semibold rounded-2xl border-0"
                        >
                            <div className="absolute inset-0 bg-gradient-to-r from-violet-500/10 to-pink-500/10 opacity-0 group-hover:opacity-100 transition-opacity"></div>
                            <Plus className="h-5 w-5 mr-2 relative z-10" />
                            <span className="relative z-10">Create Campaign</span>
                        </Button>
                    </div>
                </div>
            </div>

            {/* Stats Overview Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 stagger-animate stagger-animate-2">
                {/* Total Campaigns */}
                <div className="group relative overflow-hidden rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 p-4 shadow-lg shadow-violet-500/20 hover:shadow-xl hover:shadow-violet-500/30 transition-all duration-300 hover:-translate-y-0.5">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-full -mr-12 -mt-12 group-hover:scale-150 transition-transform duration-500"></div>
                    <div className="relative z-10">
                        <div className="flex items-center justify-between mb-2">
                            <div className="p-2 rounded-lg bg-white/20 backdrop-blur-sm">
                                <Megaphone className="h-5 w-5 text-white" />
                            </div>
                        </div>
                        <p className="text-violet-100 text-xs font-medium mb-0.5">Total Campaigns</p>
                        <p className="text-2xl font-bold text-white">{campaigns.length}</p>
                    </div>
                </div>

                {/* Active Campaigns */}
                <div className="group relative overflow-hidden rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 p-4 shadow-lg shadow-emerald-500/20 hover:shadow-xl hover:shadow-emerald-500/30 transition-all duration-300 hover:-translate-y-0.5">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-full -mr-12 -mt-12 group-hover:scale-150 transition-transform duration-500"></div>
                    <div className="relative z-10">
                        <div className="flex items-center justify-between mb-2">
                            <div className="p-2 rounded-lg bg-white/20 backdrop-blur-sm">
                                <Play className="h-5 w-5 text-white" />
                            </div>
                        </div>
                        <p className="text-emerald-100 text-xs font-medium mb-0.5">Active Campaigns</p>
                        <p className="text-2xl font-bold text-white">{campaigns.filter(c => c.status === 'active').length}</p>
                    </div>
                </div>

                {/* Total Sent */}
                <div className="group relative overflow-hidden rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 p-4 shadow-lg shadow-blue-500/20 hover:shadow-xl hover:shadow-blue-500/30 transition-all duration-300 hover:-translate-y-0.5">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-full -mr-12 -mt-12 group-hover:scale-150 transition-transform duration-500"></div>
                    <div className="relative z-10">
                        <div className="flex items-center justify-between mb-2">
                            <div className="p-2 rounded-lg bg-white/20 backdrop-blur-sm">
                                <Send className="h-5 w-5 text-white" />
                            </div>
                        </div>
                        <p className="text-blue-100 text-xs font-medium mb-0.5">Total Sent</p>
                        <p className="text-2xl font-bold text-white">{campaigns.reduce((acc, c) => acc + (c.sentCount || 0), 0).toLocaleString()}</p>
                    </div>
                </div>

                {/* Reply Rate */}
                <div className="group relative overflow-hidden rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 p-4 shadow-lg shadow-amber-500/20 hover:shadow-xl hover:shadow-amber-500/30 transition-all duration-300 hover:-translate-y-0.5">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-white/10 rounded-full -mr-12 -mt-12 group-hover:scale-150 transition-transform duration-500"></div>
                    <div className="relative z-10">
                        <div className="flex items-center justify-between mb-2">
                            <div className="p-2 rounded-lg bg-white/20 backdrop-blur-sm">
                                <Sparkles className="h-5 w-5 text-white" />
                            </div>
                        </div>
                        <p className="text-amber-100 text-xs font-medium mb-0.5">Avg Reply Rate</p>
                        <p className="text-2xl font-bold text-white">
                            {(() => {
                                const totalSent = campaigns.reduce((acc, c) => acc + (c.sentCount || 0), 0);
                                const totalReplies = campaigns.reduce((acc, c) => acc + (c.replyCount || 0), 0);
                                return totalSent > 0 ? `${Math.round((totalReplies / totalSent) * 100)}%` : '0%';
                            })()}
                        </p>
                    </div>
                </div>
            </div>



            {/* Toolbar - LIGHT MODE */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                {/* Search */}
                <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-1/2 -trangray-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                        type="search"
                        placeholder="Search..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9"
                    />
                </div>



                <div className="flex items-center gap-3">
                    {/* Bulk Delete Button - appears when campaigns are selected */}
                    {selectedCampaigns.size > 0 && (
                        <Button
                            onClick={openBulkDeleteModal}
                            variant="destructive"
                            size="sm"
                            className="bg-red-600 hover:bg-red-700 text-white mr-2"
                        >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete ({selectedCampaigns.size})
                        </Button>
                    )}

                    {/* Status Filter Dropdown */}
                    <div className="relative" ref={statusDropdownRef}>
                        <button
                            onClick={() => setStatusDropdownOpen(!statusDropdownOpen)}
                            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-2xl text-sm text-primary hover:bg-nebulous transition-colors shadow-soft"
                        >
                            <Sparkles className="h-4 w-4 text-secondary" />
                            {statusOptions.find(s => s.value === filterStatus)?.label}
                            <ChevronDown className={`h-4 w-4 transition-transform ${statusDropdownOpen ? 'rotate-180' : ''}`} />
                        </button>
                        {statusDropdownOpen && (
                            <div className="absolute top-full right-0 mt-2 w-48 bg-white border border-gray-200 rounded-2xl shadow-soft-xl z-20 py-1">
                                <div className="px-3 py-2 text-xs text-secondary uppercase tracking-wider border-b border-gray-100">Filter by status</div>
                                {statusOptions.map((option) => (
                                    <button
                                        key={option.value}
                                        onClick={() => {
                                            setFilterStatus(option.value);
                                            setStatusDropdownOpen(false);
                                        }}
                                        className={`flex items-center gap-2 w-full px-3 py-2 text-sm hover:bg-nebulous transition-colors ${filterStatus === option.value ? 'text-primary bg-primary-light' : 'text-primary'
                                            }`}
                                    >
                                        {option.icon}
                                        {option.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Sort Dropdown */}
                    <div className="relative" ref={sortDropdownRef}>
                        <button
                            onClick={() => setSortDropdownOpen(!sortDropdownOpen)}
                            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-2xl text-sm text-primary hover:bg-nebulous transition-colors shadow-soft"
                        >
                            {sortOptions.find(s => s.value === sortBy)?.label}
                            <ChevronDown className={`h-4 w-4 transition-transform ${sortDropdownOpen ? 'rotate-180' : ''}`} />
                        </button>
                        {sortDropdownOpen && (
                            <div className="absolute top-full right-0 mt-2 w-40 bg-white border border-gray-200 rounded-2xl shadow-soft-xl z-20 py-1">
                                {sortOptions.map((option) => (
                                    <button
                                        key={option.value}
                                        onClick={() => {
                                            setSortBy(option.value);
                                            setSortDropdownOpen(false);
                                        }}
                                        className={`flex items-center w-full px-3 py-2 text-sm hover:bg-nebulous transition-colors ${sortBy === option.value ? 'text-primary bg-primary-light' : 'text-primary'
                                            }`}
                                    >
                                        {option.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                </div>
            </div>

            {/* Enhanced Campaigns Table */}
            <div className="relative stagger-animate stagger-animate-2">
                {/* Mobile Card View */}
                <div className="md:hidden space-y-4">
                    {filteredCampaigns.length === 0 ? (
                        <div className="p-8 text-center bg-white rounded-2xl border border-gray-100 shadow-sm">
                            <div className="p-3 rounded-full bg-violet-50 inline-flex mb-3">
                                <Megaphone className="h-6 w-6 text-violet-600" />
                            </div>
                            <p className="text-gray-900 font-medium">No campaigns found</p>
                        </div>
                    ) : (
                        filteredCampaigns.map((campaign) => (
                            <div key={campaign.id} className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm space-y-4">
                                <div className="flex justify-between items-start">
                                    <div>
                                        <Link href={`/dashboard/campaigns/${campaign.id}`} className="font-bold text-gray-900 text-lg block mb-1">
                                            {campaign.name}
                                        </Link>
                                        {getStatusBadge(campaign.status)}
                                    </div>
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <button className="p-2 -mr-2 text-gray-400">
                                                <MoreHorizontal className="h-5 w-5" />
                                            </button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="w-56">
                                            <DropdownMenuItem onClick={() => { setSelectedCampaign(campaign); setRenameName(campaign.name); setIsRenameOpen(true); }}>
                                                <Edit3 className="mr-2 h-4 w-4" /> Rename
                                            </DropdownMenuItem>
                                            <DropdownMenuItem onClick={() => handleDuplicate(campaign)}>
                                                <Copy className="mr-2 h-4 w-4" /> Duplicate
                                            </DropdownMenuItem>
                                            <div className="h-px bg-gray-100 my-1" />
                                            <DropdownMenuItem onClick={() => { setSelectedCampaign(campaign); setIsDeleteOpen(true); }} className="text-red-600">
                                                <Trash2 className="mr-2 h-4 w-4" /> Delete
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>

                                {/* Progress */}
                                <div className="space-y-1">
                                    <div className="flex justify-between text-xs text-gray-500">
                                        <span>Progress</span>
                                        <span>{calculateProgress(campaign)}%</span>
                                    </div>
                                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                                        <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${calculateProgress(campaign)}%` }} />
                                    </div>
                                </div>

                                {/* Metrics Grid */}
                                <div className="grid grid-cols-2 gap-3 pt-2">
                                    <div className="p-3 bg-blue-50/50 rounded-xl text-center">
                                        <div className="text-xs text-blue-600 font-medium mb-1">Sent</div>
                                        <div className="text-lg font-bold text-blue-700">{campaign.sentCount || 0}</div>
                                    </div>
                                    <div className="p-3 bg-purple-50/50 rounded-xl text-center">
                                        <div className="text-xs text-purple-600 font-medium mb-1">Clicks</div>
                                        <div className="text-lg font-bold text-purple-700">{campaign.clickCount || 0}</div>
                                    </div>
                                    <div className="p-3 bg-green-50/50 rounded-xl text-center">
                                        <div className="text-xs text-green-600 font-medium mb-1">Replies</div>
                                        <div className="text-lg font-bold text-green-700">{campaign.replyCount || 0}</div>
                                    </div>
                                    <div className="p-3 bg-amber-50/50 rounded-xl text-center">
                                        <div className="text-xs text-amber-600 font-medium mb-1">Opps</div>
                                        <div className="text-lg font-bold text-amber-700">{campaign.opportunityCount || 0}</div>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Desktop Table View */}
                <div className="hidden md:block bg-white/80 backdrop-blur-xl border border-gray-200/50 rounded-3xl overflow-hidden shadow-xl shadow-gray-900/5">
                    <table className="w-full">
                        <thead>
                            <tr className="border-b border-gray-200/50 bg-gradient-to-r from-violet-50/30 via-purple-50/20 to-indigo-50/30">
                                <th className="w-12 px-6 py-4">
                                    <input
                                        type="checkbox"
                                        checked={selectedCampaigns.size === filteredCampaigns.length && filteredCampaigns.length > 0}
                                        onChange={toggleSelectAll}
                                        className="h-4 w-4 rounded-md border-gray-300 text-violet-600 focus:ring-violet-500 focus:ring-offset-0 transition-colors"
                                    />
                                </th>
                                <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">Campaign Name</th>
                                <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">Status</th>
                                <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">Progress</th>
                                <th className="px-6 py-4 text-center text-xs font-bold text-gray-700 uppercase tracking-wider w-24">Sent</th>
                                <th className="px-6 py-4 text-center text-xs font-bold text-gray-700 uppercase tracking-wider w-24">Click</th>
                                <th className="px-6 py-4 text-center text-xs font-bold text-gray-700 uppercase tracking-wider w-24">Replied</th>
                                <th className="px-6 py-4 text-center text-xs font-bold text-gray-700 uppercase tracking-wider w-32">Opportunities</th>
                                <th className="w-12 px-6 py-4"></th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100/50">
                            {filteredCampaigns.length === 0 ? (
                                <tr>
                                    <td colSpan={9} className="px-6 py-20 text-center">
                                        <div className="flex flex-col items-center justify-center space-y-3">
                                            <div className="p-4 rounded-full bg-gradient-to-br from-violet-100 to-purple-100">
                                                <Megaphone className="h-8 w-8 text-violet-600" />
                                            </div>
                                            <p className="text-gray-900 font-semibold text-lg">
                                                {filterStatus !== 'all' || searchQuery
                                                    ? 'No campaigns match your filters'
                                                    : 'No campaigns yet'}
                                            </p>
                                            <p className="text-gray-500 text-sm max-w-md">
                                                {filterStatus === 'all' && !searchQuery && 'Create your first campaign to start reaching out to your audience'}
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                filteredCampaigns.map((campaign, index) => (
                                    <tr
                                        key={campaign.id}
                                        className="group hover:bg-gradient-to-r hover:from-violet-50/20 hover:via-purple-50/10 hover:to-transparent transition-all duration-300 cursor-pointer animate-in fade-in slide-in-from-bottom-2"
                                        style={{ animationDelay: `${index * 0.05}s` }}
                                    >
                                        <td className="px-6 py-5" onClick={(e) => e.stopPropagation()}>
                                            <input
                                                type="checkbox"
                                                checked={selectedCampaigns.has(campaign.id)}
                                                onChange={() => toggleSelect(campaign.id)}
                                                className="h-4 w-4 rounded-md border-gray-300 text-violet-600 focus:ring-violet-500 focus:ring-offset-0 transition-colors"
                                            />
                                        </td>
                                        <td className="px-6 py-5">
                                            <Link
                                                href={`/dashboard/campaigns/${campaign.id}`}
                                                className="text-gray-900 font-semibold text-base hover:text-violet-600 transition-colors group-hover:text-violet-700"
                                            >
                                                {campaign.name}
                                            </Link>
                                        </td>
                                        <td className="px-6 py-5">
                                            {getStatusBadge(campaign.status)}
                                        </td>
                                        <td className="px-6 py-5">
                                            {campaign.totalContacts ? (
                                                <div className="flex items-center gap-3">
                                                    <div className="w-28 h-2.5 bg-gray-100 rounded-full overflow-hidden shadow-inner">
                                                        <div
                                                            className="h-full bg-gradient-to-r from-emerald-500 via-green-400 to-emerald-500 rounded-full transition-all duration-700 shadow-sm animate-pulse"
                                                            style={{ width: `${calculateProgress(campaign)}%` }}
                                                        />
                                                    </div>
                                                    <span className="text-sm font-bold text-gray-700 min-w-[3ch]">
                                                        {calculateProgress(campaign)}%
                                                    </span>
                                                </div>
                                            ) : (
                                                <span className="text-gray-400 text-sm">—</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-5 text-center">
                                            <span className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-sm font-semibold min-w-[3ch]">
                                                {campaign.sentCount || '0'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-5 text-center">
                                            <span className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-purple-50 text-purple-700 text-sm font-semibold min-w-[3ch]">
                                                {campaign.clickCount || '0'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-5 text-center">
                                            <span className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-green-50 text-green-700 text-sm font-semibold min-w-[3ch]">
                                                {campaign.replyCount || '0'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-5 text-center">
                                            <span className="inline-flex items-center justify-center px-3 py-1.5 rounded-lg bg-amber-50 text-amber-700 text-sm font-semibold min-w-[3ch]">
                                                {campaign.opportunityCount || '0'}
                                            </span>
                                        </td>
                                        <td className="px-6 py-5 relative" onClick={(e) => e.stopPropagation()}>
                                            <div onClick={(e) => e.stopPropagation()}>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <button className="p-2 rounded-xl hover:bg-violet-50 hover:shadow-md transition-all focus:outline-none focus:ring-2 focus:ring-violet-500 focus:ring-offset-1">
                                                            <MoreHorizontal className="h-5 w-5 text-gray-400 group-hover:text-violet-600" />
                                                        </button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" className="w-56 z-50 bg-white/95 backdrop-blur-xl border-gray-200/50 shadow-xl rounded-2xl">
                                                        <DropdownMenuItem
                                                            onClick={() => {
                                                                setSelectedCampaign(campaign);
                                                                setRenameName(campaign.name);
                                                                setIsRenameOpen(true);
                                                            }}
                                                            className="cursor-pointer rounded-xl py-3"
                                                        >
                                                            <Edit3 className="mr-3 h-4 w-4 text-gray-500" />
                                                            <span className="font-medium">Rename Campaign</span>
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            onClick={() => handleDuplicate(campaign)}
                                                            className="cursor-pointer rounded-xl py-3"
                                                        >
                                                            <Copy className="mr-3 h-4 w-4 text-gray-500" />
                                                            <span className="font-medium">Duplicate</span>
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem className="cursor-pointer rounded-xl py-3">
                                                            <Download className="mr-3 h-4 w-4 text-gray-500" />
                                                            <span className="font-medium">Download Analytics</span>
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem className="cursor-pointer rounded-xl py-3">
                                                            <Share2 className="mr-3 h-4 w-4 text-gray-500" />
                                                            <span className="font-medium">Share Campaign</span>
                                                        </DropdownMenuItem>
                                                        <div className="h-px bg-gray-200 my-1"></div>
                                                        <DropdownMenuItem
                                                            onClick={() => {
                                                                setSelectedCampaign(campaign);
                                                                setIsDeleteOpen(true);
                                                            }}
                                                            className="cursor-pointer text-red-600 focus:text-red-600 focus:bg-red-50 rounded-xl py-3"
                                                        >
                                                            <Trash2 className="mr-3 h-4 w-4" />
                                                            <span className="font-medium">Delete Campaign</span>
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* New Campaign Modal */}
            <Dialog open={isNewCampaignOpen} onOpenChange={setIsNewCampaignOpen}>
                <DialogContent className="rounded-3xl sm:max-w-[480px] p-8">
                    <DialogHeader>
                        <DialogTitle className="text-2xl font-bold text-gray-900">Create New Campaign</DialogTitle>
                    </DialogHeader>
                    <div className="py-6">
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            Campaign Name
                        </label>
                        <Input
                            value={newCampaignName}
                            onChange={(e) => setNewCampaignName(e.target.value)}
                            placeholder="e.g., Summer Outreach 2024"
                            className="rounded-xl border-gray-200 focus:ring-orange-500 focus:border-orange-500"
                            autoFocus
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    handleCreateCampaign();
                                }
                            }}
                        />
                    </div>
                    <DialogFooter className="gap-3 sm:space-x-0">
                        <Button
                            variant="outline"
                            onClick={() => setIsNewCampaignOpen(false)}
                            className="rounded-full px-6 py-2.5 h-auto border-gray-200 text-gray-700 hover:bg-gray-50 hover:text-gray-900"
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleCreateCampaign}
                            disabled={!newCampaignName.trim() || saving}
                            className="rounded-full px-6 py-2.5 h-auto bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white shadow-lg shadow-orange-500/25"
                        >
                            {saving ? (
                                <>
                                    <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                                    Creating...
                                </>
                            ) : (
                                'Create Campaign'
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Rename Modal */}
            <Dialog open={isRenameOpen} onOpenChange={setIsRenameOpen}>
                <DialogContent className="rounded-3xl sm:max-w-[480px] p-8">
                    <DialogHeader>
                        <DialogTitle className="text-2xl font-bold text-gray-900">Rename Campaign</DialogTitle>
                    </DialogHeader>
                    <div className="py-6">
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            New Name
                        </label>
                        <Input
                            value={renameName}
                            onChange={(e) => setRenameName(e.target.value)}
                            placeholder="Enter new name..."
                            className="rounded-xl border-gray-200 focus:ring-orange-500 focus:border-orange-500"
                            autoFocus
                        />
                    </div>
                    <DialogFooter className="gap-3 sm:space-x-0">
                        <Button
                            variant="outline"
                            onClick={() => setIsRenameOpen(false)}
                            className="rounded-full px-6 py-2.5 h-auto border-gray-200 text-gray-700 hover:bg-gray-50 hover:text-gray-900"
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={handleRename}
                            className="rounded-full px-6 py-2.5 h-auto bg-gray-900 hover:bg-black text-white shadow-lg shadow-gray-900/10"
                        >
                            Save Changes
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Modal */}
            <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
                <DialogContent className="rounded-3xl sm:max-w-[480px] p-8">
                    <DialogHeader>
                        <DialogTitle className="text-2xl font-bold text-gray-900">Delete Campaign</DialogTitle>
                    </DialogHeader>
                    <div className="py-6">
                        <p className="text-gray-500 text-base leading-relaxed">
                            Are you sure you want to delete <span className="font-semibold text-gray-900">&quot;{selectedCampaign?.name}&quot;</span>?
                            <br className="mb-2" />
                            This will properly remove all campaign steps and statistics. This action cannot be undone.
                        </p>
                    </div>
                    <DialogFooter className="gap-3 sm:space-x-0">
                        <Button
                            variant="outline"
                            onClick={() => setIsDeleteOpen(false)}
                            className="rounded-full px-6 py-2.5 h-auto border-gray-200 text-gray-700 hover:bg-gray-50 hover:text-gray-900"
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleDelete}
                            className="rounded-full px-8 py-2.5 h-auto bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-600/20"
                        >
                            Delete Campaign
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Bulk Delete Modal */}
            <Dialog open={isBulkDeleteOpen} onOpenChange={setIsBulkDeleteOpen}>
                <DialogContent className="rounded-3xl sm:max-w-[480px] p-8">
                    <DialogHeader>
                        <DialogTitle className="text-2xl font-bold text-gray-900">
                            Delete {selectedCampaigns.size} Campaign{selectedCampaigns.size > 1 ? 's' : ''}
                        </DialogTitle>
                    </DialogHeader>
                    <div className="py-6">
                        <p className="text-gray-500 text-base leading-relaxed">
                            Are you sure you want to delete <span className="font-semibold text-gray-900">{selectedCampaigns.size} selected campaign{selectedCampaigns.size > 1 ? 's' : ''}</span>?
                            <br className="mb-2" />
                            This will properly remove all campaign steps and statistics. This action cannot be undone.
                        </p>
                    </div>
                    <DialogFooter className="gap-3 sm:space-x-0">
                        <Button
                            variant="outline"
                            onClick={() => setIsBulkDeleteOpen(false)}
                            className="rounded-full px-6 py-2.5 h-auto border-gray-200 text-gray-700 hover:bg-gray-50 hover:text-gray-900"
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={confirmBulkDelete}
                            className="rounded-full px-8 py-2.5 h-auto bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-600/20"
                        >
                            Delete {selectedCampaigns.size} Campaign{selectedCampaigns.size > 1 ? 's' : ''}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
