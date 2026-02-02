'use client';

import { useState, useEffect } from 'react';
import {
    Search, ChevronDown, ChevronRight, Mail, MailOpen, Clock, File, Bell, Archive,
    Smile, Frown, CalendarCheck, Plus, Link as LinkIcon, Edit3
} from 'lucide-react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';

interface InboxSidebarProps {
    currentFilter: string;
    onFilterChange: (filter: string) => void;
    onCompose: () => void;
    isOpen: boolean;
    onClose: () => void;
    selectedAccountId?: string | null;
    onAccountSelect?: (accountId: string | null) => void;
}

interface Account {
    id: string;
    email: string;
    status: string;
}

export default function InboxSidebar({
    currentFilter,
    onFilterChange,
    onCompose,
    isOpen,
    onClose,
    selectedAccountId,
    onAccountSelect
}: InboxSidebarProps) {
    const { data: session } = useSession();
    const user = session?.user;
    const [accounts, setAccounts] = useState<Account[]>([]);
    const [accountSearch, setAccountSearch] = useState('');
    const [showAccounts, setShowAccounts] = useState(true);

    useEffect(() => {
        const fetchAccounts = async () => {
            if (!user) return;
            try {
                const response = await fetch('/api/email-accounts/list');
                const data = await response.json();
                setAccounts(data.accounts || []);
            } catch (error) {
                console.error('Error fetching accounts:', error);
            }
        };
        fetchAccounts();
    }, [user]);

    const filteredAccounts = accounts.filter(acc =>
        acc.email.toLowerCase().includes(accountSearch.toLowerCase())
    );

    const menuItems = [
        { id: 'all', label: 'Inbox', icon: Mail },
        { id: 'all_mail', label: 'All Mail', icon: Archive },
        { id: 'sent', label: 'Sent', icon: SendIcon },
        { id: 'unread', label: 'Unread', icon: MailOpen },
        { id: 'reminders', label: 'Reminders', icon: Bell },
        { id: 'scheduled', label: 'Scheduled', icon: Clock },
        { id: 'draft', label: 'Drafts', icon: File },
    ];

    const leadStatus = [
        { id: 'interested', label: 'Interested', icon: Smile, color: 'text-gray-600' },
        { id: 'meeting', label: 'Meeting Booked', icon: CalendarCheck, color: 'text-gray-600' },
        { id: 'not_interested', label: 'Not Interested', icon: Frown, color: 'text-gray-600' },
    ];

    return (
        <>
            {/* Mobile Overlay */}
            {isOpen && (
                <div
                    className="fixed inset-0 bg-black/50 z-40 md:hidden"
                    onClick={onClose}
                />
            )}

            <div className={`
                fixed inset-y-0 left-0 z-50 w-64 bg-white font-sans transform transition-transform duration-200 ease-in-out flex flex-col border-r border-gray-200
                md:translate-x-0 md:static md:h-full
                ${isOpen ? 'translate-x-0' : '-translate-x-full'}
            `}>
                {/* Header */}
                <div className="p-4 flex items-center justify-end md:hidden">
                    {/* Mobile Close Button */}
                    <button onClick={onClose} className="p-1 rounded-md hover:bg-gray-100">
                        <ChevronDown className="w-5 h-5 text-gray-500 rotate-90" />
                    </button>
                </div>

                <div className="px-4 mb-6">
                    <button
                        onClick={onCompose}
                        className="w-full bg-orange-600 hover:bg-orange-700 text-white py-3 rounded-xl font-medium flex items-center justify-center gap-2 transition-colors shadow-sm"
                    >
                        <Edit3 className="w-4 h-4" />
                        Compose
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto px-4 space-y-8">
                    {/* Menu Section */}
                    <div>
                        <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3 px-2">Menu</h3>
                        <div className="space-y-1">
                            {menuItems.map(item => {
                                const isActive = currentFilter === item.id;
                                const Icon = item.icon;
                                return (
                                    <button
                                        key={item.id}
                                        onClick={() => {
                                            onFilterChange(item.id);
                                            // Only close sidebar automatically when clicking 'Inbox' (id='all')
                                            if (item.id === 'all') {
                                                onClose();
                                            }
                                        }}
                                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${isActive
                                            ? 'bg-orange-50 text-orange-700 font-semibold'
                                            : 'text-gray-600 hover:bg-gray-100'
                                            }`}
                                    >
                                        <Icon className={`w-5 h-5 ${isActive ? 'text-orange-600' : 'text-gray-500'}`} />
                                        {item.label}
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Lead Status Section */}
                    <div>
                        <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3 px-2">Lead Status</h3>
                        <div className="space-y-1">
                            {leadStatus.map(item => {
                                const Icon = item.icon;
                                return (
                                    <button
                                        key={item.id}
                                        className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-100 transition-colors"
                                    >
                                        <Icon className="w-5 h-5 text-gray-500" />
                                        {item.label}
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Accounts Section */}
                    <div>
                        <div className="flex items-center justify-between mb-3 px-2">
                            <h3 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Accounts</h3>
                            <button className="text-gray-500 hover:text-gray-700">
                                <Plus className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="relative mb-3">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search accounts..."
                                value={accountSearch}
                                onChange={(e) => setAccountSearch(e.target.value)}
                                className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm outline-none focus:ring-1 focus:ring-orange-500"
                            />
                        </div>

                        <div className="mb-2">
                            <button
                                onClick={() => onAccountSelect?.(null)}
                                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${!selectedAccountId
                                    ? 'bg-orange-50 text-orange-700 border border-orange-100'
                                    : 'text-gray-600 hover:bg-gray-50 border border-transparent'
                                    }`}
                            >
                                <div className={`w-6 h-6 rounded-full flex items-center justify-center ${!selectedAccountId ? 'bg-orange-600' : 'bg-gray-200'}`}>
                                    <Mail className={`w-3 h-3 ${!selectedAccountId ? 'text-white' : 'text-gray-500'}`} />
                                </div>
                                All Accounts
                            </button>
                        </div>

                        <div className="space-y-1">
                            {filteredAccounts.slice(0, 5).map(acc => {
                                const isSelected = selectedAccountId === acc.id;
                                return (
                                    <div
                                        key={acc.id}
                                        onClick={() => onAccountSelect?.(acc.id)}
                                        className={`group flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer transition-colors ${isSelected
                                            ? 'bg-orange-50 border border-orange-100'
                                            : 'hover:bg-gray-50 border border-transparent'
                                            }`}
                                    >
                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${isSelected ? 'bg-orange-600 text-white' : 'bg-gray-200 text-gray-600'
                                            }`}>
                                            {acc.email[0].toUpperCase()}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className={`text-sm font-medium truncate ${isSelected ? 'text-orange-900' : 'text-gray-900'}`}>{acc.email}</p>
                                            {acc.status === 'ERROR' && (
                                                <p className="text-xs text-orange-600 font-medium flex items-center gap-1">
                                                    Reconnect <ChevronRight className="w-3 h-3" />
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}

function SendIcon(props: any) {
    return (
        <svg
            {...props}
            xmlns="http://www.w3.org/2000/svg"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <line x1="22" y1="2" x2="11" y2="13"></line>
            <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
        </svg>
    )
}
