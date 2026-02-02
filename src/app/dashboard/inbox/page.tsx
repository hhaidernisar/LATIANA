'use client';

import { useState, useEffect } from 'react';
import { Search, RefreshCw, Mail, MailOpen, Star, Archive, Trash2, Reply, MoreVertical, Menu, ArrowLeft, X } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';

import { useSession } from 'next-auth/react';
import InboxSidebar from '@/components/inbox/InboxSidebar';
import InboxActionBar from '@/components/inbox/InboxActionBar';
import dynamic from 'next/dynamic';
// Lazy load ComposeModal to improve initial load performance
const ComposeModal = dynamic(() => import('@/components/inbox/ComposeModal'), {
    ssr: false
});
import CategoryTabs, { CategoryTab } from '@/components/inbox/CategoryTabs';
import { ThreadMessageBody } from '@/components/inbox/ThreadMessageBody';
import InboxReplyBox from '@/components/inbox/InboxReplyBox';
import { useEmailAccounts } from '@/hooks/useEmailAccounts';
import { useSocket } from '@/providers/SocketProvider';
import { toast } from 'sonner';

interface Message {
    id: string;
    threadId: string;
    from: string;
    to: string;
    subject: string;
    snippet: string;
    body: string;
    date: Date;
    isUnread: boolean;
    hasAttachments: boolean;
    accountId: string;
    accountEmail: string;
    messageId?: string;
    references?: string;
}

export default function UnifiedInboxPage() {
    const { data: session } = useSession();
    const user = session?.user;
    const { data: accounts } = useEmailAccounts(user?.id || null);
    const { socket, isConnected } = useSocket();

    const [messages, setMessages] = useState<Message[]>([]);
    const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
    const [loading, setLoading] = useState(true);

    // Helper to resolve display name
    const getSenderName = (msg: Message) => {
        const rawFrom = msg.from;
        const email = rawFrom.replace(/.*<(.+)>.*/, '$1').trim();
        const nameInHeader = rawFrom.replace(/<.*>/, '').trim();

        // Check if header provides a good name (not just email)
        const hasGoodNameInHeader = nameInHeader &&
            nameInHeader.toLowerCase() !== email.toLowerCase() &&
            !nameInHeader.includes('@');

        if (hasGoodNameInHeader) return nameInHeader;

        if (hasGoodNameInHeader) return nameInHeader;

        // Check if it matches one of our connected accounts
        if (accounts) {
            // Priority 1: Check by Account ID (most robust for 'Sent' messages)
            // If the message is 'from' the account that owns it
            const accountById = accounts.find(a => a.id === msg.accountId);
            if (accountById && accountById.email.toLowerCase() === email.toLowerCase()) {
                return accountById.displayName || accountById.email;
            }

            // Priority 2: Check by Email match
            const accountByEmail = accounts.find(a => a.email.toLowerCase() === email.toLowerCase());
            if (accountByEmail && accountByEmail.displayName) {
                return accountByEmail.displayName;
            }
        }

        return nameInHeader || email;
    };
    const [syncing, setSyncing] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [sidebarFilter, setSidebarFilter] = useState('all');
    const [filter, setFilter] = useState<'all' | 'unread' | 'starred'>('all');
    const [unreadCount, setUnreadCount] = useState(0);
    const [selectedMessageIds, setSelectedMessageIds] = useState<Set<string>>(new Set());
    const [actionLoading, setActionLoading] = useState(false);
    const [isComposeOpen, setIsComposeOpen] = useState(false);
    const [composeInitialData, setComposeInitialData] = useState<any>(undefined);
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [isMobileDetailView, setIsMobileDetailView] = useState(false);
    const [activeCategory, setActiveCategory] = useState<CategoryTab>('primary');
    const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
    const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);


    const [loadingMore, setLoadingMore] = useState(false);
    const [threadMessages, setThreadMessages] = useState<Message[]>([]);
    const [loadingThread, setLoadingThread] = useState(false);
    const [expandedMessageIds, setExpandedMessageIds] = useState<Set<string>>(new Set());
    const [isReplying, setIsReplying] = useState(false);

    // Load saved account selection
    useEffect(() => {
        const saved = localStorage.getItem('unifiedInbox_selectedAccountId');
        if (saved) setSelectedAccountId(saved);
        // We don't want to trigger fetch here immediately as the main effect will run
    }, []);



    // Handle sidebar filter changes
    const handleSidebarFilterChange = (newFilter: string) => {
        setSidebarFilter(newFilter);
        // Map sidebar filters to API filters
        if (newFilter === 'unread') {
            setFilter('unread');
        } else {
            setFilter('all');
        }
    };

    // Fetch messages
    const fetchMessages = async (showLoading = true, pageTokenToUse?: string) => {
        const isLoadMore = !!pageTokenToUse;
        if (showLoading && !isLoadMore) setLoading(true);
        if (isLoadMore) setLoadingMore(true);

        try {
            let categoryQuery = '';
            let labelIds = ['INBOX'];

            // Apply sidebar filter
            if (sidebarFilter === 'unread') {
                labelIds = ['INBOX', 'UNREAD'];
            } else if (sidebarFilter === 'sent') {
                labelIds = ['SENT'];
            } else if (sidebarFilter === 'scheduled') {
                labelIds = ['DRAFT'];
            } else if (sidebarFilter === 'all_mail') {
                // Show everything in the Inbox (ignoring categories)
                labelIds = ['INBOX'];
                categoryQuery = '';
            } else if (sidebarFilter === 'all') {
                // Apply category query (includes label:inbox to ensure we only see inbox items)
                if (activeCategory === 'primary') {
                    categoryQuery = 'label:inbox category:primary';
                    labelIds = []; // Clear specific labels, rely on query
                } else if (activeCategory === 'promotions') {
                    categoryQuery = 'label:inbox category:promotions';
                    labelIds = [];
                } else if (activeCategory === 'social') {
                    categoryQuery = 'label:inbox category:social';
                    labelIds = [];
                } else if (activeCategory === 'updates') {
                    categoryQuery = 'label:inbox category:updates';
                    labelIds = [];
                } else if (activeCategory === 'all') {
                    // For 'all', we just want everything in INBOX, regardless of category
                    labelIds = ['INBOX'];
                    categoryQuery = '';
                }
            }

            const combinedQuery = [searchQuery, categoryQuery].filter(Boolean).join(' ');

            const queryParams = new URLSearchParams();
            if (combinedQuery) queryParams.append('query', combinedQuery);
            if (selectedAccountId) queryParams.append('accountId', selectedAccountId);
            if (labelIds.length > 0) queryParams.append('labelIds', labelIds.join(','));
            if (pageTokenToUse) queryParams.append('pageToken', pageTokenToUse);
            queryParams.append('maxResults', '50');

            const queryString = queryParams.toString();

            const response = await fetch(
                `/api/unified-inbox/messages?${queryString}`
            );

            if (!response.ok) throw new Error('Failed to fetch messages');

            const data = await response.json();
            const newMessages = data.messages.map((msg: any) => ({
                ...msg,
                date: new Date(msg.date)
            }));

            if (isLoadMore) {
                setMessages(prev => [...prev, ...newMessages]);
            } else {
                setMessages(newMessages);
            }
            setNextPageToken(data.nextPageToken);
        } catch (error) {
            console.error('Error fetching messages:', error);
        } finally {
            setLoading(false);
            setLoadingMore(false);
        }
    };

    // Sync unread counts
    const syncCounts = async () => {
        setSyncing(true);
        try {
            const queryParam = selectedAccountId ? `?accountId=${selectedAccountId}` : '';
            const response = await fetch(`/api/unified-inbox/sync${queryParam}`);

            if (response.ok) {
                const data = await response.json();
                setUnreadCount(data.totalUnread);
            }
        } catch (error) {
            console.error('Error syncing:', error);
        } finally {
            setSyncing(false);
        }
    };

    // Mark message as read
    const markAsRead = async (message: Message) => {
        try {
            await fetch('/api/unified-inbox/mark-read', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    messageId: message.id,
                    accountId: message.accountId,
                    isRead: true
                })
            });

            // Update local state
            setMessages(prev =>
                prev.map(msg =>
                    msg.id === message.id ? { ...msg, isUnread: false } : msg
                )
            );
            setUnreadCount(prev => Math.max(0, prev - 1));
        } catch (error) {
            console.error('Error marking as read:', error);
        }
    };

    // Initial load and refetch on filter change
    useEffect(() => {
        fetchMessages();
        syncCounts();
    }, [sidebarFilter, searchQuery, activeCategory, selectedAccountId]);

    // Polling as fallback + Real-time events
    useEffect(() => {
        // Fallback polling (every 60s instead of 30, since we have sockets)
        const interval = setInterval(() => {
            syncCounts();
            // fetchMessages(false); // Optional: Keep polling if sockets might miss?
        }, 60000);

        if (!socket) return;

        // Listen for NEW EMAILS
        const handleNewEmail = (newMsg: any) => {
            // Check if it belongs to current filter/search? 
            // For now, just prepend if we are in 'all' or 'inbox' view.

            // Validate account
            if (selectedAccountId && newMsg.accountId !== selectedAccountId) return;

            // Optimistically add to list
            setMessages(prev => {
                // Dedupe
                if (prev.some(m => m.id === newMsg.id)) return prev;
                return [newMsg, ...prev];
            });

            setUnreadCount(prev => prev + 1);
            toast.info(`New email from ${newMsg.from}`, {
                description: newMsg.subject
            });
        };

        // Listen for UPDATES (Read status, Archive, etc)
        const handleEmailUpdate = (update: any) => {
            // update: { messageIds: [], action: 'mark-read' | 'archive' | ..., success: true }
            if (selectedAccountId && update.accountId !== selectedAccountId) return;

            if (update.action === 'mark-read') {
                // Update isRead status
                setMessages(prev => prev.map(m => {
                    if (update.messageIds.includes(m.id) || (update.messageId && update.messageId === m.id)) {
                        return { ...m, isUnread: false };
                    }
                    return m;
                }));
                // Ideally decrement unread count via sync or manual logic
                syncCounts();
            } else if (update.action === 'archive' || update.action === 'delete') {
                // Remove from list
                setMessages(prev => prev.filter(m => !update.messageIds.includes(m.id)));
                syncCounts();
            }
        };

        // Listen for THREAD updates (new reply in existing thread)
        const handleThreadUpdate = (update: any) => {
            // update: { threadId, lastMessageAt, snippet, unreadCount, ... }
            // Update the specific message item in the list if it represents the thread
            setMessages(prev => prev.map(m => {
                if (m.threadId === update.threadId) {
                    return {
                        ...m,
                        date: new Date(update.lastMessageAt),
                        snippet: update.snippet || m.snippet,
                        isUnread: update.unreadCount > 0 ? true : m.isUnread
                    };
                }
                return m;
            }).sort((a, b) => b.date.getTime() - a.date.getTime())); // Re-sort?
        };

        socket.on('email:new', handleNewEmail);
        socket.on('email:update', handleEmailUpdate);
        socket.on('thread:update', handleThreadUpdate);

        return () => {
            clearInterval(interval);
            socket.off('email:new', handleNewEmail);
            socket.off('email:update', handleEmailUpdate);
            socket.off('thread:update', handleThreadUpdate);
        };
    }, [filter, searchQuery, selectedAccountId, activeCategory, sidebarFilter, socket]);

    // Select message and mark as read
    const handleSelectMessage = async (message: Message) => {
        setSelectedMessage(message);
        setIsMobileDetailView(true);
        if (message.isUnread) {
            await markAsRead(message);
        }

        // Fetch full thread
        setLoadingThread(true);
        try {
            const response = await fetch(`/api/unified-inbox/thread?threadId=${message.threadId}&accountId=${message.accountId}`);

            if (response.ok) {
                const data = await response.json();
                const sortedMessages = data.messages.map((msg: any) => ({
                    ...msg,
                    date: new Date(msg.date)
                })).sort((a: Message, b: Message) => a.date.getTime() - b.date.getTime());
                setThreadMessages(sortedMessages);

                // Auto-expand only the last message
                if (sortedMessages.length > 0) {
                    setExpandedMessageIds(new Set([sortedMessages[sortedMessages.length - 1].id]));
                }
            }
        } catch (error) {
            console.error('Error fetching thread:', error);
            // Fallback to showing just the selected message if thread fetch fails
            setThreadMessages([message]);
            setExpandedMessageIds(new Set([message.id]));
        } finally {
            setLoadingThread(false);
        }
    };

    const toggleMessageExpansion = (messageId: string) => {
        setExpandedMessageIds(prev => {
            const newSet = new Set(prev);
            if (newSet.has(messageId)) {
                newSet.delete(messageId);
            } else {
                newSet.add(messageId);
            }
            return newSet;
        });
    };

    // Handle reply
    const handleReply = (message: Message) => {
        setIsReplying(true);
        // Scroll to bottom?
    };

    const handleInlineSend = async (body: string) => {
        if (!selectedMessage) return;
        const lastMsg = threadMessages[threadMessages.length - 1] || selectedMessage;

        // Calculate correct recipient
        const myEmail = selectedMessage.accountEmail?.toLowerCase() || '';
        let recipientEmail = lastMsg.from.replace(/.*<(.+)>.*/, '$1');

        if (recipientEmail.toLowerCase().includes(myEmail)) {
            // If I sent the last message, I need to find the OTHER participant.
            // Search thread backwards for a 'from' that isn't me.
            let otherFound = false;
            for (let i = threadMessages.length - 1; i >= 0; i--) {
                const msgFrom = threadMessages[i].from.replace(/.*<(.+)>.*/, '$1').toLowerCase();
                if (!msgFrom.includes(myEmail)) {
                    recipientEmail = threadMessages[i].from.replace(/.*<(.+)>.*/, '$1');
                    otherFound = true;
                    break;
                }
            }

            // If we couldn't find ANY other 'from', check the 'To' field
            if (!otherFound) {
                const toList = lastMsg.to.split(',');
                for (const to of toList) {
                    const toEmail = to.replace(/.*<(.+)>.*/, '$1').trim().toLowerCase();
                    if (!toEmail.includes(myEmail)) {
                        recipientEmail = to.replace(/.*<(.+)>.*/, '$1').trim();
                        break;
                    }
                }
                // If still everything is me, then default to 'to' of last message (self-thread)
                if (recipientEmail.toLowerCase().includes(myEmail)) {
                    recipientEmail = lastMsg.to.replace(/.*<(.+)>.*/, '$1').split(',')[0].trim();
                }
            }
        }

        try {
            // Construct quoted body
            const quotedBody = `<br><br>On ${lastMsg.date.toLocaleString()}, ${lastMsg.from} wrote:<br><blockquote style="margin:0 0 0 .8ex;border-left:1px #ccc solid;padding-left:1ex">${lastMsg.body}</blockquote>`;
            const fullBody = body + quotedBody;

            const response = await fetch('/api/unified-inbox/send', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    accountId: lastMsg.accountId,
                    to: recipientEmail,
                    subject: lastMsg.subject.startsWith('Re:') ? lastMsg.subject : `Re: ${lastMsg.subject}`,
                    body: fullBody,
                    inReplyTo: lastMsg.messageId || lastMsg.id,
                    references: lastMsg.references ? `${lastMsg.references} ${lastMsg.messageId}` : (lastMsg.messageId || lastMsg.id),
                    threadId: lastMsg.threadId // Use existing thread ID to force grouping
                })
            });

            if (response.ok) {
                setIsReplying(false);

                // Refresh thread to show new message
                try {
                    const threadResponse = await fetch(`/api/unified-inbox/thread?threadId=${lastMsg.threadId}&accountId=${lastMsg.accountId}`);

                    if (threadResponse.ok) {
                        const data = await threadResponse.json();
                        const sortedMessages = data.messages.map((msg: any) => ({
                            ...msg,
                            date: new Date(msg.date)
                        })).sort((a: Message, b: Message) => a.date.getTime() - b.date.getTime());
                        setThreadMessages(sortedMessages);

                        // Auto-expand the new last message
                        if (sortedMessages.length > 0) {
                            setExpandedMessageIds(new Set([sortedMessages[sortedMessages.length - 1].id]));
                        }
                    }
                } catch (fetchError) {
                    console.error('Error refreshing thread:', fetchError);
                }
            }
        } catch (error) {
            console.error('Error sending reply:', error);
        }
    };

    // Selection handlers
    const handleSelectAll = () => {
        setSelectedMessageIds(new Set(messages.map(m => m.id)));
    };

    const handleSelectNone = () => {
        setSelectedMessageIds(new Set());
    };

    const toggleMessageSelection = (messageId: string) => {
        const newSelection = new Set(selectedMessageIds);
        if (newSelection.has(messageId)) {
            newSelection.delete(messageId);
        } else {
            newSelection.add(messageId);
        }
        setSelectedMessageIds(newSelection);
    };

    // Perform bulk action
    const performAction = async (action: string, additionalParams = {}) => {
        if (selectedMessageIds.size === 0) return;

        setActionLoading(true);
        try {
            // Group messages by account
            const messagesByAccount = new Map<string, string[]>();
            messages.forEach(msg => {
                if (selectedMessageIds.has(msg.id)) {
                    if (!messagesByAccount.has(msg.accountId)) {
                        messagesByAccount.set(msg.accountId, []);
                    }
                    messagesByAccount.get(msg.accountId)!.push(msg.id);
                }
            });

            // Perform action for each account
            for (const [accountId, messageIds] of messagesByAccount.entries()) {
                await fetch('/api/unified-inbox/actions', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        action,
                        messageIds,
                        accountId,
                        ...additionalParams
                    })
                });
            }

            // Clear selection and refresh
            setSelectedMessageIds(new Set());
            await fetchMessages();
        } catch (error) {
            console.error('Error performing action:', error);
        } finally {
            setActionLoading(false);
        }
    };

    const handleArchive = () => performAction('archive');
    const handleDelete = () => performAction('delete');
    const handleSpam = () => performAction('spam');
    const handleStar = () => performAction('star', { star: true });

    return (
        <div className="flex h-[calc(100vh-theme(spacing.16))] bg-white">
            {/* Sidebar */}
            <InboxSidebar
                currentFilter={sidebarFilter}
                onFilterChange={handleSidebarFilterChange}
                onCompose={() => {
                    setComposeInitialData(undefined); // Clear for new message
                    setIsComposeOpen(true);
                    setIsSidebarOpen(false);
                }}
                isOpen={isSidebarOpen}
                onClose={() => setIsSidebarOpen(false)}
                selectedAccountId={selectedAccountId}
                onAccountSelect={(accountId) => {
                    // Reset state immediately to prevent "mixing" older results
                    setMessages([]);
                    setNextPageToken(undefined);
                    setLoading(true);

                    setSelectedAccountId(accountId);
                    if (accountId) {
                        localStorage.setItem('unifiedInbox_selectedAccountId', accountId);
                    } else {
                        localStorage.removeItem('unifiedInbox_selectedAccountId');
                    }
                }}
            />

            {/* Compose Modal */}
            <ComposeModal
                isOpen={isComposeOpen}
                onClose={() => setIsComposeOpen(false)}
                initialData={composeInitialData}
            />

            {/* Main Content */}
            <div className="flex-1 flex flex-col bg-gray-50 min-w-0">
                {/* Header */}
                <div className={`border-b border-gray-200 px-4 md:px-6 py-4 bg-white ${isMobileDetailView ? 'hidden md:block' : ''}`}>
                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => setIsSidebarOpen(true)}
                            className="md:hidden p-2 -ml-2 hover:bg-gray-100 rounded-lg"
                        >
                            <Menu className="w-6 h-6 text-gray-600" />
                        </button>

                        {/* Search Bar - Top Level */}
                        <div className="flex-1 relative max-w-2xl">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search emails..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-10 pr-4 py-2 bg-gray-100 border-transparent focus:bg-white border focus:border-orange-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-200 transition-all"
                            />
                        </div>
                    </div>
                </div>

                {/* Category Tabs (Only visible in Inbox) */}
                {
                    sidebarFilter === 'all' && !isMobileDetailView && (
                        <CategoryTabs
                            activeTab={activeCategory}
                            onTabChange={setActiveCategory}
                        />
                    )
                }

                {/* Content */}
                <div className="flex-1 flex flex-col overflow-hidden relative">
                    {/* Action Bar - Hide on mobile if showing detail */}
                    <div className={`${isMobileDetailView ? 'hidden md:block' : ''}`}>
                        <InboxActionBar
                            selectedCount={selectedMessageIds.size}
                            totalCount={messages.length}
                            onSelectAll={handleSelectAll}
                            onSelectNone={handleSelectNone}
                            onArchive={handleArchive}
                            onDelete={handleDelete}
                            onSpam={handleSpam}
                            onStar={handleStar}
                            onRefresh={() => {
                                fetchMessages();
                                syncCounts();
                            }}
                            isLoading={actionLoading}
                        />
                    </div>

                    <div className="flex-1 flex overflow-hidden">
                        {/* Email List - Hide on mobile if showing detail */}
                        <div className={`w-full md:w-1/3 border-r border-gray-200 overflow-y-auto bg-white ${isMobileDetailView ? 'hidden md:block' : 'block'}`}>
                            {loading ? (
                                <div className="p-8 text-center">
                                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600 mx-auto"></div>
                                    <p className="mt-2 text-sm text-gray-500">Loading messages...</p>
                                </div>
                            ) : messages.length === 0 ? (
                                <div className="p-8 text-center">
                                    <MailOpen className="w-12 h-12 text-gray-300 mx-auto mb-2" />
                                    <p className="text-gray-500">No messages found</p>
                                </div>
                            ) : (
                                <div className="divide-y divide-gray-100">
                                    {messages.map((message) => (
                                        <div
                                            key={message.id}
                                            className={`p-4 cursor-pointer transition-colors hover:bg-gray-50 ${selectedMessage?.id === message.id ? 'bg-orange-50 border-l-4 border-l-orange-600' : ''
                                                } ${message.isUnread ? 'bg-white font-semibold' : 'bg-gray-50/50'}`}
                                        >
                                            <div className="flex items-start gap-3">
                                                {/* Selection Checkbox */}
                                                <input
                                                    type="checkbox"
                                                    checked={selectedMessageIds.has(message.id)}
                                                    onChange={(e) => {
                                                        e.stopPropagation();
                                                        toggleMessageSelection(message.id);
                                                    }}
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="mt-1 w-4 h-4 rounded border-gray-300 text-orange-600 focus:ring-2 focus:ring-orange-500 cursor-pointer flex-shrink-0"
                                                />

                                                <div className="flex-1 min-w-0" onClick={() => handleSelectMessage(message)}>
                                                    <div className="flex items-center gap-2">
                                                        {message.isUnread && (
                                                            <div className="w-2 h-2 bg-orange-600 rounded-full flex-shrink-0" />
                                                        )}
                                                        <p className={`text-sm truncate ${message.isUnread ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>
                                                            {getSenderName(message)}
                                                        </p>
                                                    </div>
                                                    <p className={`text-sm mt-1 truncate ${message.isUnread ? 'font-semibold text-gray-900' : 'text-gray-900'}`}>
                                                        {message.subject || '(No subject)'}
                                                    </p>
                                                    <p className="text-xs text-gray-500 mt-1 truncate">
                                                        {message.snippet}
                                                    </p>
                                                    <div className="flex items-center gap-2 mt-2">
                                                        <span className="text-xs text-gray-400">
                                                            {formatDistanceToNow(message.date, { addSuffix: true })}
                                                        </span>
                                                        <span className="text-xs text-gray-400">•</span>
                                                        <span className="text-xs text-gray-400 truncate">
                                                            {message.accountEmail}
                                                        </span>
                                                    </div>
                                                </div>
                                                {message.hasAttachments && (
                                                    <div className="flex-shrink-0">
                                                        <div className="w-5 h-5 text-gray-400">📎</div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))}

                                    {/* Load More Button */}
                                    {nextPageToken && (
                                        <div className="p-4 text-center border-t border-gray-100">
                                            <button
                                                onClick={() => fetchMessages(false, nextPageToken)}
                                                disabled={loadingMore}
                                                className="text-sm font-medium text-orange-600 hover:text-orange-700 disabled:opacity-50"
                                            >
                                                {loadingMore ? 'Loading more...' : 'Load older messages'}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Email Preview */}
                        <div className="flex-1 overflow-y-auto bg-white">
                            {selectedMessage ? (
                                <div className="h-full flex flex-col">
                                    {/* Thread Header (Subject) */}
                                    <div className="p-4 md:p-6 border-b border-gray-200 sticky top-0 bg-white z-10">
                                        <div className="flex items-start gap-3">
                                            {/* Mobile Back Button */}
                                            <button
                                                onClick={() => setIsMobileDetailView(false)}
                                                className="md:hidden p-2 -ml-2 text-gray-600 hover:bg-gray-100 rounded-full"
                                            >
                                                <ArrowLeft className="w-5 h-5" />
                                            </button>

                                            <h2 className="text-xl font-bold text-gray-900 flex-1 leading-snug">
                                                {selectedMessage.subject || '(No subject)'}
                                            </h2>

                                            {/* Action Buttons */}
                                            <div className="flex items-center gap-2">
                                                <button className="p-2 hover:bg-gray-100 rounded-lg transition-colors" title="Star">
                                                    <Star className="w-5 h-5 text-gray-600" />
                                                </button>
                                                <button className="p-2 hover:bg-gray-100 rounded-lg transition-colors" title="Archive">
                                                    <Archive className="w-5 h-5 text-gray-600" />
                                                </button>
                                                <button className="p-2 hover:bg-gray-100 rounded-lg transition-colors" title="Delete">
                                                    <Trash2 className="w-5 h-5 text-gray-600" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Messages List */}
                                    <div className="flex-1 overflow-y-auto p-6 space-y-8">
                                        {loadingThread ? (
                                            <div className="text-center py-10">
                                                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-orange-600 mx-auto"></div>
                                                <p className="mt-2 text-sm text-gray-500">Loading thread...</p>
                                            </div>
                                        ) : (
                                            threadMessages.map((msg, index) => {
                                                const isExpanded = expandedMessageIds.has(msg.id);
                                                return (
                                                    <div key={msg.id} className={`bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden ${index === threadMessages.length - 1 ? 'border-orange-200 ring-1 ring-orange-100' : ''}`}>
                                                        <div
                                                            className={`bg-gray-50 px-4 py-3 border-b border-gray-200 flex items-center justify-between cursor-pointer hover:bg-gray-100 transition-colors ${!isExpanded ? 'bg-white' : ''}`}
                                                            onClick={() => toggleMessageExpansion(msg.id)}
                                                        >
                                                            <div className="flex items-center gap-3">
                                                                <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center text-orange-700 font-bold text-xs">
                                                                    {msg.from.charAt(0).toUpperCase()}
                                                                </div>
                                                                <div>
                                                                    <div className="font-semibold text-sm text-gray-900">
                                                                        {getSenderName(msg)}
                                                                    </div>
                                                                    {isExpanded && (
                                                                        <div className="text-xs text-gray-500">
                                                                            to {msg.to?.replace(/<.*>/, '').trim() || 'me'}
                                                                        </div>
                                                                    )}
                                                                    {!isExpanded && (
                                                                        <div className="text-xs text-gray-500 truncate max-w-md">
                                                                            {msg.snippet}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                            <div className="text-xs text-gray-500 flex items-center gap-2">
                                                                {formatDistanceToNow(msg.date, { addSuffix: true })}
                                                                {isExpanded && (
                                                                    <button
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleReply(msg);
                                                                        }}
                                                                        className="ml-2 p-1.5 hover:bg-gray-200 rounded transition-colors text-gray-600"
                                                                        title="Reply to this message"
                                                                    >
                                                                        <Reply className="w-4 h-4" />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {isExpanded && (
                                                            <div className="p-5 border-t border-gray-100">
                                                                <ThreadMessageBody
                                                                    htmlContent={msg.body}
                                                                    onReply={() => setIsReplying(true)}
                                                                    onForward={() => {
                                                                        // Forward logic (opens compose for now as fallback, or todo)
                                                                        handleReply(msg);
                                                                    }}
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                )
                                            })
                                        )}
                                    </div>

                                    {/* Bottom Reply Area */}
                                    {!loadingThread && selectedMessage && isReplying && (
                                        <div className="p-4 border-t border-gray-200 bg-white pb-10">
                                            <InboxReplyBox
                                                senderEmail={selectedMessage.accountEmail}
                                                recipientEmail={(() => {
                                                    const lastMsg = threadMessages[threadMessages.length - 1] || selectedMessage;
                                                    const fromEmail = lastMsg.from.replace(/.*<(.+)>.*/, '$1');
                                                    const myEmail = selectedMessage.accountEmail;

                                                    if (fromEmail.toLowerCase().includes(myEmail.toLowerCase())) {
                                                        return lastMsg.to.replace(/.*<(.+)>.*/, '$1').split(',')[0].trim();
                                                    }
                                                    return fromEmail;
                                                })()}
                                                recipientName={(() => {
                                                    const lastMsg = threadMessages[threadMessages.length - 1] || selectedMessage;
                                                    const fromEmail = lastMsg.from.replace(/.*<(.+)>.*/, '$1');
                                                    const myEmail = selectedMessage.accountEmail;

                                                    if (fromEmail.toLowerCase().includes(myEmail.toLowerCase())) {
                                                        return lastMsg.to.replace(/<.*>/, '').trim();
                                                    }
                                                    return lastMsg.from.replace(/<.*>/, '').trim();
                                                })()}
                                                senderAvatar={user?.image || undefined}
                                                onDiscard={() => setIsReplying(false)}
                                                onSend={handleInlineSend}
                                            />
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="flex items-center justify-center h-full text-gray-400">
                                    <div className="text-center">
                                        <MailOpen className="w-16 h-16 mx-auto mb-4" />
                                        <p>Select a message to read</p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div >
        </div >
    );
}

