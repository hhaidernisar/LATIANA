import React, { useState, useEffect, useMemo } from 'react';
import { Email, SentimentType, UserAccount } from '@/types';
import { categorizeEmail } from '@/services/geminiService';
import {
    Search, Inbox, Smile, Frown, Clock, CalendarCheck, Filter,
    CheckSquare, Square, Archive, Trash2, MailOpen, Mail, Tag,
    X, User, AtSign, ChevronRight, ChevronDown, Layers, Loader2, AlertCircle
} from 'lucide-react';

interface EmailListProps {
    emails: Email[];
    selectedEmailId: string | null;
    onSelectEmail: (id: string) => void;
    accounts: UserAccount[];
    onBulkArchive: (ids: string[]) => void;
    onBulkDelete: (ids: string[]) => void;
    onBulkMarkRead: (ids: string[], isRead: boolean) => void;
    onBulkSentiment: (ids: string[], sentiment: SentimentType) => void;
    onLoadMore?: () => void;
    hasMore?: boolean;
    isLoadingMore?: boolean;
    currentView?: string;
}

const SentimentBadge = ({ type }: { type?: SentimentType }) => {
    if (!type || type === 'NEUTRAL') return null;

    switch (type) {
        case 'INTERESTED':
            return <div className="px-2 py-0.5 rounded text-[10px] font-bold bg-green-100 text-green-700 border border-green-200 uppercase tracking-wide flex items-center gap-1"><Smile size={10} /> Interested</div>;
        case 'NOT_INTERESTED':
            return <div className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-600 border border-red-100 uppercase tracking-wide flex items-center gap-1"><Frown size={10} /> No</div>;
        case 'MEETING_BOOKED':
            return <div className="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-700 border border-purple-200 uppercase tracking-wide flex items-center gap-1"><CalendarCheck size={10} /> Meeting</div>;
        case 'OUT_OF_OFFICE':
            return <div className="px-2 py-0.5 rounded text-[10px] font-bold bg-yellow-50 text-yellow-700 border border-yellow-200 uppercase tracking-wide flex items-center gap-1"><Clock size={10} /> OOO</div>;
        default:
            return null;
    }
}

const CategoryBadge = ({ category }: { category?: string }) => {
    if (!category || category === 'General' || category === 'Uncategorized') return null;

    const colors: Record<string, string> = {
        'Work': 'bg-blue-100 text-blue-700 border-blue-200',
        'Finance': 'bg-emerald-100 text-emerald-700 border-emerald-200',
        'Social': 'bg-pink-100 text-pink-700 border-pink-200',
        'Promotions': 'bg-yellow-100 text-yellow-700 border-yellow-200',
        'Updates': 'bg-orange-100 text-orange-700 border-orange-200',
    };

    const style = colors[category] || 'bg-gray-100 text-gray-700 border-gray-200';

    return (
        <div className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase tracking-wide flex items-center gap-1 ${style}`}>
            <Tag size={10} />
            {category}
        </div>
    );
}

interface ThreadGroup {
    threadId: string;
    emails: Email[];
    latestDate: Date;
}

const EmailList: React.FC<EmailListProps> = ({
    emails,
    selectedEmailId,
    onSelectEmail,
    accounts,
    onBulkArchive,
    onBulkDelete,
    onBulkMarkRead,
    onBulkSentiment,
    onLoadMore,
    hasMore,
    isLoadingMore,
    currentView
}) => {
    const [activeTab, setActiveTab] = useState<'primary' | 'others'>('primary');
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [categories, setCategories] = useState<Record<string, string>>({});

    // Threading State
    const [expandedThreads, setExpandedThreads] = useState<Set<string>>(new Set());

    // Search and Filter State
    const [searchQuery, setSearchQuery] = useState('');
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [filters, setFilters] = useState({
        sender: '',
        recipient: '',
        startDate: '',
        endDate: ''
    });

    // Filter Logic
    const filteredEmails = emails.filter(email => {
        // 1. Text Search (Subject, Body, Sender)
        const query = searchQuery.toLowerCase();
        const matchesSearch = !query ||
            email.subject.toLowerCase().includes(query) ||
            (email.body || '').toLowerCase().includes(query) ||
            (email.from?.name || '').toLowerCase().includes(query) ||
            (email.from?.email || '').toLowerCase().includes(query);

        if (!matchesSearch) return false;

        // 2. Sender Filter
        if (filters.sender) {
            const sender = filters.sender.toLowerCase();
            const fromEmail = (email.from?.email || '').toLowerCase();
            const fromName = (email.from?.name || '').toLowerCase();
            if (!fromEmail.includes(sender) && !fromName.includes(sender)) {
                return false;
            }
        }

        // 3. Recipient Filter
        if (filters.recipient) {
            const recipient = filters.recipient.toLowerCase();
            const matchesRecipient = (email.to || []).some(t => t.toLowerCase().includes(recipient));
            if (!matchesRecipient) return false;
        }

        // 4. Date Range
        if (filters.startDate) {
            const start = new Date(filters.startDate);
            start.setHours(0, 0, 0, 0);
            if ((email.date || new Date()) < start) return false;
        }

        if (filters.endDate) {
            const end = new Date(filters.endDate);
            end.setHours(23, 59, 59, 999);
            if ((email.date || new Date()) > end) return false;
        }

        return true;
    });

    // Group emails by Thread ID
    const threadGroups: ThreadGroup[] = useMemo(() => {
        const groups: Record<string, Email[]> = {};

        filteredEmails.forEach(email => {
            const tId = email.threadId || email.id;
            if (!groups[tId]) {
                groups[tId] = [];
            }
            groups[tId].push(email);
        });

        // Sort emails within threads (newest first for display logic, or oldest first?)
        // Usually conversation view shows newest summary, but inside shows history.
        // Let's sort internal emails by date descending (newest top) for the group rep,
        // but strictly Chronological inside the expansion.

        const result = Object.entries(groups).map(([threadId, threadEmails]) => {
            // Sort descending to find the latest one easily
            threadEmails.sort((a, b) => (b.date?.getTime() || 0) - (a.date?.getTime() || 0));
            return {
                threadId,
                emails: threadEmails,
                latestDate: threadEmails[0].date || new Date()
            };
        });

        // Sort threads by latest activity
        return result.sort((a, b) => b.latestDate.getTime() - a.latestDate.getTime());
    }, [filteredEmails]);

    // Automatic Categorization Effect
    useEffect(() => {
        let isMounted = true;

        // Only categorize the *latest* email of each thread to save tokens/visuals
        threadGroups.forEach(group => {
            const latestEmail = group.emails[0];
            if (!categories[latestEmail.id]) {
                categorizeEmail(`${latestEmail.subject} ${latestEmail.snippet || ''}`).then(cat => {
                    if (isMounted) {
                        setCategories(prev => ({ ...prev, [latestEmail.id]: cat }));
                    }
                });
            }
        });

        return () => { isMounted = false; };
    }, [threadGroups, categories]);

    // Auto-expand thread if a selected email belongs to it
    useEffect(() => {
        if (selectedEmailId) {
            const group = threadGroups.find(g => g.emails.some(e => e.id === selectedEmailId));
            if (group && group.emails.length > 1) {
                setExpandedThreads(prev => new Set(prev).add(group.threadId));
            }
        }
    }, [selectedEmailId, threadGroups]);

    const getAccountEmail = (accountId: string) => {
        return accounts.find(a => a.id === accountId)?.email || 'Unknown';
    };

    const toggleSelection = (id: string) => {
        const newSelected = new Set(selectedIds);
        if (newSelected.has(id)) {
            newSelected.delete(id);
        } else {
            newSelected.add(id);
        }
        setSelectedIds(newSelected);
    };

    const toggleThreadSelection = (thread: ThreadGroup) => {
        const newSelected = new Set(selectedIds);
        const allSelected = thread.emails.every(e => selectedIds.has(e.id));

        thread.emails.forEach(e => {
            if (allSelected) {
                newSelected.delete(e.id);
            } else {
                newSelected.add(e.id);
            }
        });
        setSelectedIds(newSelected);
    };

    const toggleThreadExpansion = (threadId: string) => {
        const newExpanded = new Set(expandedThreads);
        if (newExpanded.has(threadId)) {
            newExpanded.delete(threadId);
        } else {
            newExpanded.add(threadId);
        }
        setExpandedThreads(newExpanded);
    };

    const toggleSelectAll = () => {
        if (selectedIds.size === filteredEmails.length && filteredEmails.length > 0) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(filteredEmails.map(e => e.id)));
        }
    };

    const handleBulkAction = (action: () => void) => {
        action();
        setSelectedIds(new Set());
    };

    const isAllSelected = filteredEmails.length > 0 && selectedIds.size === filteredEmails.length;
    const isIndeterminate = selectedIds.size > 0 && selectedIds.size < filteredEmails.length;

    return (
        <div className="flex flex-col h-full bg-surface border-r border-border w-[380px] flex-shrink-0 relative shadow-card">

            {/* Header / Tabs / Select All */}
            <div className="flex flex-col border-b border-border bg-surface z-10">
                <div className="flex items-center justify-between px-4 py-3">
                    <div className="flex items-center gap-3">
                        <button
                            onClick={toggleSelectAll}
                            className="text-secondary hover:text-primary transition-colors"
                            title="Select All"
                        >
                            {isAllSelected ? (
                                <CheckSquare size={18} className="text-primary" />
                            ) : isIndeterminate ? (
                                <div className="relative">
                                    <Square size={18} />
                                    <div className="absolute inset-0 flex items-center justify-center">
                                        <div className="w-2.5 h-2.5 bg-primary rounded-sm"></div>
                                    </div>
                                </div>
                            ) : (
                                <Square size={18} />
                            )}
                        </button>
                        <div className="flex gap-1 bg-muted p-1 rounded-lg">
                            <button
                                onClick={() => setActiveTab('primary')}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${activeTab === 'primary' ? 'bg-primary text-white shadow-sm' : 'text-secondary hover:text-text hover:bg-gray-100'}`}
                            >
                                Primary
                            </button>
                            <button
                                onClick={() => setActiveTab('others')}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${activeTab === 'others' ? 'bg-primary text-white shadow-sm' : 'text-secondary hover:text-text hover:bg-gray-100'}`}
                            >
                                Others
                            </button>
                        </div>
                    </div>
                    <button
                        onClick={() => setIsFilterOpen(!isFilterOpen)}
                        className={`p-2 rounded-lg transition-colors ${isFilterOpen ? 'bg-primaryLight text-primary' : 'text-secondary hover:bg-muted'}`}
                        title="Toggle Filters"
                    >
                        <Filter size={16} />
                    </button>
                </div>

                {/* Search */}
                <div className="px-4 pb-3">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Search body, subject, sender..."
                            className="w-full pl-9 pr-4 py-1.5 text-xs border border-border rounded-md focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary placeholder:text-gray-400 bg-surface/30"
                        />
                    </div>
                </div>

                {/* Filter Panel */}
                {isFilterOpen && (
                    <div className="px-4 pb-4 bg-surface/50 border-t border-border animate-in slide-in-from-top-2 border-b">
                        <div className="grid grid-cols-2 gap-2 mt-2">
                            <div className="col-span-2">
                                <label className="text-[10px] uppercase font-bold text-secondary mb-1 block">From (Sender)</label>
                                <div className="relative">
                                    <User size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" />
                                    <input
                                        type="text"
                                        value={filters.sender}
                                        onChange={e => setFilters({ ...filters, sender: e.target.value })}
                                        placeholder="e.g. John Doe"
                                        className="w-full pl-7 pr-2 py-1 text-xs border border-border rounded bg-white focus:border-primary focus:outline-none"
                                    />
                                </div>
                            </div>
                            <div className="col-span-2">
                                <label className="text-[10px] uppercase font-bold text-secondary mb-1 block">To (Recipient)</label>
                                <div className="relative">
                                    <AtSign size={12} className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400" />
                                    <input
                                        type="text"
                                        value={filters.recipient}
                                        onChange={e => setFilters({ ...filters, recipient: e.target.value })}
                                        placeholder="e.g. sales@company.com"
                                        className="w-full pl-7 pr-2 py-1 text-xs border border-border rounded bg-white focus:border-primary focus:outline-none"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="text-[10px] uppercase font-bold text-secondary mb-1 block">Start Date</label>
                                <input
                                    type="date"
                                    value={filters.startDate}
                                    onChange={e => setFilters({ ...filters, startDate: e.target.value })}
                                    className="w-full px-2 py-1 text-xs border border-border rounded bg-white focus:border-primary focus:outline-none text-slate-600"
                                />
                            </div>
                            <div>
                                <label className="text-[10px] uppercase font-bold text-secondary mb-1 block">End Date</label>
                                <input
                                    type="date"
                                    value={filters.endDate}
                                    onChange={e => setFilters({ ...filters, endDate: e.target.value })}
                                    className="w-full px-2 py-1 text-xs border border-border rounded bg-white focus:border-primary focus:outline-none text-slate-600"
                                />
                            </div>
                        </div>
                        {(filters.sender || filters.recipient || filters.startDate || filters.endDate) && (
                            <button
                                onClick={() => setFilters({ sender: '', recipient: '', startDate: '', endDate: '' })}
                                className="mt-3 text-[10px] text-red-500 hover:text-red-600 font-semibold flex items-center gap-1"
                            >
                                <X size={10} /> Clear Filters
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* List Content */}
            {threadGroups.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-secondary p-8 text-center bg-surface/30">
                    <div className="mb-4 text-gray-300">
                        <Inbox size={48} strokeWidth={1} />
                    </div>
                    <p className="text-sm font-medium">No emails found</p>
                    <p className="text-xs text-gray-400 mt-1">Try adjusting your search or filters.</p>
                </div>
            ) : (
                <div className="flex-1 overflow-y-auto pb-20">
                    {threadGroups.map((group) => {
                        const isExpanded = expandedThreads.has(group.threadId);
                        const isThreadMulti = group.emails.length > 1;

                        // The "Representative" email for the thread is the latest one
                        const latestEmail = group.emails[0];

                        const timeString = (latestEmail.date || new Date()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                        // If any email in the thread is unread, the thread is unread
                        const isThreadUnread = group.emails.some(e => !e.isRead);

                        // Thread is fully selected if all emails are selected
                        const isThreadSelected = group.emails.every(e => selectedIds.has(e.id));
                        const isThreadPartial = group.emails.some(e => selectedIds.has(e.id)) && !isThreadSelected;

                        const accountEmail = getAccountEmail(latestEmail.accountId || '');
                        const category = categories[latestEmail.id];
                        const sentiment = latestEmail.sentiment;

                        // If not multi, act like a normal email item
                        // If multi, act as a header

                        return (
                            <div key={group.threadId} className="flex flex-col border-b border-border last:border-b-0">
                                <div
                                    className={`
                                    flex p-3.5 cursor-pointer transition-all duration-150 group relative
                                    ${(selectedEmailId === latestEmail.id && !isThreadMulti) ? 'bg-primaryLight border-l-2 border-primary' : 'hover:bg-muted border-l-2 border-transparent'}
                                    ${isThreadSelected ? 'bg-primaryLight/50' : ''}
                                `}
                                    onClick={() => {
                                        if (isThreadMulti) {
                                            toggleThreadExpansion(group.threadId);
                                        } else {
                                            onSelectEmail(latestEmail.id);
                                        }
                                    }}
                                >
                                    {/* Checkbox */}
                                    <div className="pr-3 pt-1 flex-shrink-0 flex items-start gap-1">
                                        {/* Expansion Chevron for Threads */}
                                        {isThreadMulti && (
                                            <div className="text-secondary hover:text-primary pt-0.5">
                                                {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                            </div>
                                        )}
                                        <div onClick={(e) => { e.stopPropagation(); toggleThreadSelection(group); }}>
                                            {isThreadSelected ? (
                                                <CheckSquare size={16} className="text-primary cursor-pointer" />
                                            ) : isThreadPartial ? (
                                                <div className="relative cursor-pointer">
                                                    <Square size={16} className="text-gray-300" />
                                                    <div className="absolute inset-0 flex items-center justify-center">
                                                        <div className="w-2.5 h-2.5 bg-primary rounded-sm opacity-50"></div>
                                                    </div>
                                                </div>
                                            ) : (
                                                <Square size={16} className="text-gray-300 hover:text-gray-400 cursor-pointer" />
                                            )}
                                        </div>
                                    </div>

                                    {/* Content */}
                                    <div className="flex-1 overflow-hidden">
                                        <div className="flex justify-between items-center mb-1">
                                            <div className="flex items-center gap-2 overflow-hidden">
                                                <span className={`text-sm truncate ${isThreadUnread ? 'font-bold text-slate-900' : 'font-medium text-slate-700'}`}>
                                                    {(() => {
                                                        const isSentByMe = accounts.some(a => a.email.toLowerCase() === (latestEmail.from?.email || '').toLowerCase());
                                                        if (currentView === 'sent' || (isSentByMe && latestEmail.to && latestEmail.to.length > 0)) {
                                                            return <span className="flex items-center gap-1"><span className="font-normal text-secondary">To:</span> {(latestEmail.to || [])[0].replace(/<.*>/, '').trim()}</span>;
                                                            // Note: latestEmail.to is array of strings "Name <email>"
                                                        }
                                                        return latestEmail.from?.name || latestEmail.from?.email || 'Unknown';
                                                    })()}
                                                    {isThreadMulti && (
                                                        <span className="ml-1 text-xs font-normal text-secondary bg-gray-100 px-1.5 rounded-full border border-gray-200">
                                                            {group.emails.length}
                                                        </span>
                                                    )}
                                                </span>
                                                {isThreadUnread && <div className="w-1.5 h-1.5 rounded-full bg-blue-500 flex-shrink-0"></div>}
                                            </div>
                                            <span className="text-[10px] text-gray-400 font-medium whitespace-nowrap ml-2">
                                                {timeString}
                                            </span>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                                            <div className="text-[9px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded border border-gray-200 truncate max-w-[120px]">
                                                to: {accountEmail}
                                            </div>
                                            {latestEmail.labels && latestEmail.labels.includes('IMPORTANT') && (
                                                <div className="text-[9px] font-bold text-yellow-600 bg-yellow-50 px-1.5 py-0.5 rounded border border-yellow-200 flex items-center gap-1">
                                                    <AlertCircle size={10} className="fill-yellow-600 text-white" /> Important
                                                </div>
                                            )}
                                            <SentimentBadge type={sentiment} />
                                            <CategoryBadge category={category} />
                                        </div>

                                        <div className={`text-xs truncate mb-1 ${isThreadUnread ? 'font-semibold text-slate-800' : 'text-slate-500'}`}>
                                            {latestEmail.subject}
                                        </div>

                                        <div className="text-xs text-gray-400 line-clamp-2 leading-relaxed">
                                            {latestEmail.snippet}
                                        </div>
                                    </div>
                                </div>

                                {/* Expanded Children */}
                                {isThreadMulti && isExpanded && (
                                    <div className="bg-slate-50 border-t border-border/50">
                                        {group.emails.map((subEmail, idx) => {
                                            const isSubSelected = selectedEmailId === subEmail.id;
                                            const isSubChecked = selectedIds.has(subEmail.id);

                                            // Chronological order for read-through usually, but here it's a list.
                                            // The array `group.emails` is sorted descending (newest first).

                                            return (
                                                <div
                                                    key={subEmail.id}
                                                    className={`
                                                    pl-10 pr-3 py-2 flex items-start border-b border-border/50 last:border-b-0 cursor-pointer
                                                    ${isSubSelected ? 'bg-blue-100/50' : 'hover:bg-slate-100'}
                                                `}
                                                    onClick={() => onSelectEmail(subEmail.id)}
                                                >
                                                    <div className="mr-3 pt-0.5" onClick={(e) => { e.stopPropagation(); toggleSelection(subEmail.id); }}>
                                                        {isSubChecked ? (
                                                            <CheckSquare size={14} className="text-primary cursor-pointer" />
                                                        ) : (
                                                            <Square size={14} className="text-gray-300 hover:text-gray-400 cursor-pointer" />
                                                        )}
                                                    </div>
                                                    <div className="flex-1 overflow-hidden">
                                                        <div className="flex justify-between items-start mb-0.5">
                                                            <span className="text-xs font-semibold text-slate-700 truncate">
                                                                {(subEmail.from?.name || 'Unknown').split(' ')[0]}
                                                            </span>
                                                            <span className="text-[9px] text-gray-400">
                                                                {(subEmail.date || new Date()).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                                                            </span>
                                                        </div>
                                                        <div className="text-xs text-slate-500 line-clamp-1">
                                                            {subEmail.snippet || ''}
                                                        </div>
                                                    </div>
                                                </div>
                                            )
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {/* Load More Button */}
                    {hasMore && (
                        <div className="p-4 flex justify-center">
                            <button
                                onClick={onLoadMore}
                                disabled={isLoadingMore}
                                className="text-xs font-medium text-secondary hover:text-primary flex items-center gap-2 px-4 py-2 bg-surface hover:bg-slate-100 rounded-lg transition-colors border border-border"
                            >
                                {isLoadingMore ? <Loader2 size={14} className="animate-spin" /> : null}
                                {isLoadingMore ? 'Loading...' : 'Load Older Emails'}
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* Bulk Action Bar */}
            {selectedIds.size > 0 && (
                <div className="absolute bottom-4 left-4 right-4 bg-slate-900 text-white p-2 rounded-lg shadow-xl flex items-center justify-between z-20 animate-in slide-in-from-bottom-2 fade-in">
                    <div className="flex items-center gap-3 px-2">
                        <span className="text-xs font-bold bg-slate-700 px-2 py-0.5 rounded-full">{selectedIds.size}</span>
                        <span className="text-xs font-medium text-slate-300">Selected</span>
                    </div>

                    <div className="flex items-center gap-1">
                        <button
                            onClick={() => handleBulkAction(() => onBulkMarkRead(Array.from(selectedIds), true))}
                            className="p-1.5 hover:bg-slate-700 rounded-md text-slate-300 hover:text-white transition-colors"
                            title="Mark Read"
                        >
                            <MailOpen size={16} />
                        </button>
                        <button
                            onClick={() => handleBulkAction(() => onBulkMarkRead(Array.from(selectedIds), false))}
                            className="p-1.5 hover:bg-slate-700 rounded-md text-slate-300 hover:text-white transition-colors"
                            title="Mark Unread"
                        >
                            <Mail size={16} />
                        </button>
                        <div className="w-[1px] h-4 bg-slate-700 mx-1"></div>

                        {/* Sales Actions */}
                        <button
                            onClick={() => handleBulkAction(() => onBulkSentiment(Array.from(selectedIds), 'INTERESTED'))}
                            className="p-1.5 hover:bg-green-900/50 rounded-md text-slate-300 hover:text-green-400 transition-colors"
                            title="Mark Interested"
                        >
                            <Smile size={16} />
                        </button>
                        <button
                            onClick={() => handleBulkAction(() => onBulkSentiment(Array.from(selectedIds), 'NOT_INTERESTED'))}
                            className="p-1.5 hover:bg-red-900/50 rounded-md text-slate-300 hover:text-red-400 transition-colors"
                            title="Mark Not Interested"
                        >
                            <Frown size={16} />
                        </button>

                        <div className="w-[1px] h-4 bg-slate-700 mx-1"></div>

                        <button
                            onClick={() => handleBulkAction(() => onBulkArchive(Array.from(selectedIds)))}
                            className="p-1.5 hover:bg-slate-700 rounded-md text-slate-300 hover:text-white transition-colors"
                            title="Archive"
                        >
                            <Archive size={16} />
                        </button>
                        <button
                            onClick={() => handleBulkAction(() => onBulkDelete(Array.from(selectedIds)))}
                            className="p-1.5 hover:bg-red-900/50 rounded-md text-slate-300 hover:text-red-400 transition-colors"
                            title="Delete"
                        >
                            <Trash2 size={16} />
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default EmailList;