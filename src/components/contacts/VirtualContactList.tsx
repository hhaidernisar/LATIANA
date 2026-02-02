'use client';

import React, { useState, useMemo } from 'react';
// @ts-ignore
import * as ReactWindow from 'react-window';
const List = (ReactWindow as any).FixedSizeList || (ReactWindow as any).default?.FixedSizeList || (ReactWindow as any).default;

interface ListChildComponentProps {
    index: number;
    style: React.CSSProperties;
    data?: any;
    isScrolling?: boolean;
}
import { ChevronUp, ChevronDown, ChevronsUpDown, CheckCircle2, X, AlertCircle, Trash2, MoreHorizontal } from 'lucide-react';
import { Contact } from '@/types';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

type SortDirection = 'asc' | 'desc' | null;

interface Column {
    key: string;
    label: string;
    width: number;
    sortable?: boolean;
    render?: (value: unknown, contact: Contact) => React.ReactNode;
}

interface VirtualContactListProps {
    contacts: Contact[];
    selectedContacts: Set<string>;
    onSelectContact: (id: string, selected: boolean) => void;
    onSelectAll: (selected: boolean) => void;
    onRowClick: (contact: Contact) => void;
    onDeleteContact?: (id: string) => void;
    height?: number;
}

const getProvider = (email: string): string => {
    if (email.includes('@gmail')) return 'Google';
    if (email.includes('@outlook') || email.includes('@hotmail') || email.includes('@live')) return 'Microsoft';
    if (email.includes('@yahoo')) return 'Yahoo';
    if (email.includes('@icloud') || email.includes('@me.com')) return 'Apple';
    return 'Other';
};

const ValidationBadge: React.FC<{ validation?: string }> = ({ validation }) => {
    if (validation === 'valid') return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200"><CheckCircle2 className="h-3 w-3 mr-1" />Verified</span>;
    if (validation === 'invalid') return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200"><X className="h-3 w-3 mr-1" />Invalid</span>;
    return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200"><AlertCircle className="h-3 w-3 mr-1" />Unverified</span>;
};

const StatusBadge: React.FC<{ status?: string }> = ({ status }) => {
    if (!status) return <span className="text-xs text-gray-500">Not contacted</span>;
    const s = status.toLowerCase();
    if (s === 'blocked') return <span className="text-xs text-red-600 bg-red-50 px-2 py-1 rounded-full">Blocked</span>;
    if (s === 'bounced') return <span className="text-xs text-orange-600 bg-orange-50 px-2 py-1 rounded-full">Bounced</span>;
    if (s.includes('sent')) return <span className="text-xs text-blue-600 bg-blue-50 px-2 py-1 rounded-full">{status}</span>;
    return <span className="text-xs text-gray-600 bg-gray-50 px-2 py-1 rounded-full">{status}</span>;
};

export default function VirtualContactList({
    contacts = [],
    selectedContacts,
    onSelectContact,
    onSelectAll,
    onRowClick,
    onDeleteContact,
    height = 600
}: VirtualContactListProps) {
    const [sortColumn, setSortColumn] = useState<string | null>(null);
    const [sortDirection, setSortDirection] = useState<SortDirection>(null);

    // Ensure contacts is always an array
    const safeContacts = Array.isArray(contacts) ? contacts : [];

    // Safety check for selectedContacts
    if (!selectedContacts) {
        console.warn('VirtualContactList: selectedContacts is undefined or null');
        return null;
    }

    const columns = useMemo<Column[]>(() => {
        return [
            { key: 'email', label: 'Email', width: 250, sortable: true },
            { key: 'provider', label: 'Provider', width: 100, sortable: true, render: (_, c) => c ? getProvider(c.email) : '-' },
            { key: 'status', label: 'Status', width: 140, sortable: true, render: (_, c) => c ? <StatusBadge status={c.status} /> : <span>-</span> },
            { key: 'validation', label: 'Val', width: 100, sortable: true, render: (_, c) => <ValidationBadge validation={(c.customFields as any)?.validation} /> },
            { key: 'firstName', label: 'First Name', width: 120, sortable: true },
            { key: 'lastName', label: 'Last Name', width: 120, sortable: true },
            { key: 'company', label: 'Company', width: 150, sortable: true },
            { key: 'jobTitle', label: 'Job Title', width: 150, sortable: true },
        ];
    }, []);

    const sortedContacts = useMemo(() => {
        if (!sortColumn || !sortDirection) return safeContacts;
        if (!Array.isArray(safeContacts)) return [];
        return [...safeContacts].filter(c => c != null).sort((a, b) => {
            let aVal: any = (a as any)[sortColumn];
            let bVal: any = (b as any)[sortColumn];

            if (sortColumn === 'provider') {
                aVal = getProvider(a.email);
                bVal = getProvider(b.email);
            } else if (sortColumn === 'validation') {
                aVal = (a.customFields as any)?.validation || '';
                bVal = (b.customFields as any)?.validation || '';
            }

            if (!aVal) aVal = '';
            if (!bVal) bVal = '';

            const cmp = String(aVal).localeCompare(String(bVal));
            return sortDirection === 'asc' ? cmp : -cmp;
        });
    }, [safeContacts, sortColumn, sortDirection]);

    const handleSort = (key: string) => {
        if (sortColumn === key) {
            setSortDirection(prev => prev === 'asc' ? 'desc' : (prev === 'desc' ? null : 'asc'));
            if (sortDirection === 'desc') setSortColumn(null);
        } else {
            setSortColumn(key);
            setSortDirection('asc');
        }
    };

    const headerWidth = columns.reduce((acc, col) => acc + col.width, 0) + 48 + 48;

    const Row = ({ index, style }: ListChildComponentProps) => {
        const contact = sortedContacts[index];

        // Safety check: if contact is undefined, render empty row
        if (!contact) {
            return <div style={style} className="flex items-center border-b border-gray-100 h-12" />;
        }

        const isSelected = selectedContacts.has(contact.id);

        return (
            <div
                style={style}
                className={cn(
                    "flex items-center border-b border-gray-100 transition-colors hover:bg-indigo-50/30",
                    isSelected && "bg-indigo-50/60"
                )}
                onClick={() => onRowClick(contact)}
            >
                <div
                    className="w-12 flex-shrink-0 flex justify-center items-center h-full cursor-pointer"
                    onClick={(e) => { e.stopPropagation(); onSelectContact(contact.id, !isSelected); }}
                >
                    <Checkbox checked={isSelected} onCheckedChange={(checked) => onSelectContact(contact.id, checked === true)} />
                </div>

                {columns.map((col) => {
                    const val = (contact as any)?.[col.key];
                    return (
                        <div
                            key={col.key}
                            style={{ width: col.width }}
                            className="flex-shrink-0 px-3 text-sm text-gray-700 truncate"
                        >
                            {col.render ? col.render(val, contact) : (val || '-')}
                        </div>
                    );
                })}

                <div className="w-12 flex-shrink-0 flex justify-center">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-400 hover:text-gray-600">
                                <MoreHorizontal className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem
                                className="text-red-600 focus:text-red-600 focus:bg-red-50"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    if (onDeleteContact) onDeleteContact(contact.id);
                                }}
                            >
                                <Trash2 className="h-4 w-4 mr-2" />
                                Delete
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>
        );
    };

    return (
        <div className="border border-gray-200 rounded-lg bg-white overflow-hidden shadow-sm">
            <div className="flex items-center bg-gray-50 border-b border-gray-200 h-10 min-w-max">
                <div className="w-12 flex-shrink-0 flex justify-center">
                    <Checkbox
                        checked={safeContacts.length > 0 && selectedContacts.size === safeContacts.length}
                        onCheckedChange={(checked) => onSelectAll(checked === true)}
                    />
                </div>
                {columns.map((col) => (
                    <div
                        key={col.key}
                        style={{ width: col.width }}
                        className={cn(
                            "flex-shrink-0 px-3 text-xs font-semibold text-gray-500 uppercase tracking-wider flex items-center gap-1 cursor-pointer select-none hover:text-gray-700",
                        )}
                        onClick={() => col.sortable && handleSort(col.key)}
                    >
                        {col.label}
                        {sortColumn === col.key && (
                            sortDirection === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />
                        )}
                        {col.sortable && sortColumn !== col.key && <ChevronsUpDown className="h-3 w-3 opacity-0 hover:opacity-50" />}
                    </div>
                ))}
            </div>

            <div className="overflow-x-auto">
                <div style={{ minWidth: headerWidth }}>
                    {sortedContacts.length > 0 ? (
                        <List
                            height={height}
                            itemCount={sortedContacts.length}
                            itemSize={48}
                            width="100%"
                            className="no-scrollbar"
                        >
                            {Row as any}
                        </List>
                    ) : (
                        <div className="flex flex-col items-center justify-center text-gray-500 py-12" style={{ height: `${height}px` }}>
                            <p>No contacts found.</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
