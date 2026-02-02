'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';

interface SearchResult {
    section: string;
    field: string;
    label: string;
    description?: string;
}

const searchableFields: SearchResult[] = [
    // Profile
    { section: 'profile', field: 'name', label: 'Full Name' },
    { section: 'profile', field: 'email', label: 'Email Address' },
    { section: 'profile', field: 'timezone', label: 'Timezone' },

    // Notifications
    { section: 'notifications', field: 'emailReplies', label: 'Email Replies', description: 'Get notified when someone replies' },
    { section: 'notifications', field: 'emailBounces', label: 'Email Bounces', description: 'Alert when emails bounce' },
    { section: 'notifications', field: 'campaignComplete', label: 'Campaign Complete', description: 'When a campaign finishes' },
    { section: 'notifications', field: 'warmupReady', label: 'Warmup Ready', description: 'When accounts are ready' },
    { section: 'notifications', field: 'weeklyReport', label: 'Weekly Report', description: 'Weekly performance digest' },
    { section: 'notifications', field: 'productUpdates', label: 'Product Updates', description: 'New features' },

    // Email
    { section: 'email', field: 'trackingDomain', label: 'Tracking Domain', description: 'Custom domain for tracking' },
    { section: 'email', field: 'unsubscribeText', label: 'Unsubscribe Text' },
    { section: 'email', field: 'defaultSignature', label: 'Email Signature' },

    // Workspace
    { section: 'workspace', field: 'workspaceName', label: 'Workspace Name' },

    // Security
    { section: 'security', field: 'password', label: 'Password' },
    { section: 'security', field: 'twoFactorEnabled', label: 'Two-Factor Authentication', description: '2FA' },
];

interface SettingsSearchProps {
    onResultClick: (section: string) => void;
}

export function SettingsSearch({ onResultClick }: SettingsSearchProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [query, setQuery] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);

    // Filter results based on query
    const results = useMemo(() => {
        if (!query.trim()) return [];

        const lowerQuery = query.toLowerCase();
        return searchableFields.filter(
            (field) =>
                field.label.toLowerCase().includes(lowerQuery) ||
                field.section.toLowerCase().includes(lowerQuery) ||
                field.description?.toLowerCase().includes(lowerQuery)
        );
    }, [query]);

    // Handle keyboard shortcuts
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Cmd/Ctrl + K to open search
            if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
                e.preventDefault();
                setIsOpen(true);
                setTimeout(() => inputRef.current?.focus(), 100);
            }

            // ESC to close
            if (e.key === 'Escape' && isOpen) {
                setIsOpen(false);
                setQuery('');
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen]);

    // Focus input when opened
    useEffect(() => {
        if (isOpen) {
            inputRef.current?.focus();
        }
    }, [isOpen]);

    if (!isOpen) {
        return (
            <button
                onClick={() => setIsOpen(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-2xl border border-gray-300 bg-white hover:bg-gray-50 transition-colors text-sm text-gray-600"
            >
                <Search className="h-4 w-4" />
                <span>Search settings...</span>
                <kbd className="ml-auto px-2 py-0.5 rounded bg-gray-100 text-xs font-mono">
                    {navigator.platform.includes('Mac') ? '⌘K' : 'Ctrl+K'}
                </kbd>
            </button>
        );
    }

    return (
        <div className="relative">
            <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search settings..."
                    className="pl-10 pr-10"
                />
                {query && (
                    <button
                        onClick={() => {
                            setQuery('');
                            inputRef.current?.focus();
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                        <X className="h-4 w-4" />
                    </button>
                )}
            </div>

            {results.length > 0 && (
                <div className="absolute top-full mt-2 w-full bg-white rounded-2xl border border-gray-200 shadow-lg max-h-[300px] overflow-y-auto z-10">
                    {results.map((result, index) => (
                        <button
                            key={`${result.section}-${result.field}`}
                            onClick={() => {
                                onResultClick(result.section);
                                setIsOpen(false);
                                setQuery('');
                            }}
                            className="w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors border-b border-gray-100 last:border-b-0"
                        >
                            <div className="font-medium text-gray-900">{result.label}</div>
                            <div className="text-xs text-gray-500 mt-0.5">
                                {result.section.charAt(0).toUpperCase() + result.section.slice(1)}
                                {result.description && ` • ${result.description}`}
                            </div>
                        </button>
                    ))}
                </div>
            )}

            {query && results.length === 0 && (
                <div className="absolute top-full mt-2 w-full bg-white rounded-2xl border border-gray-200 shadow-lg p-4 text-center text-sm text-gray-500">
                    No settings found for "{query}"
                </div>
            )}
        </div>
    );
}
