import React, { useState, useMemo, useCallback, useRef } from 'react';
import { ChevronUp, ChevronDown, ChevronsUpDown, CheckCircle2, X, AlertCircle, Trash2, MoreHorizontal, EyeOff, Eye, DollarSign, Search, Filter, Download } from 'lucide-react';
import { Contact } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
    DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useVirtualizer } from '@tanstack/react-virtual';

type SortDirection = 'asc' | 'desc' | null;

interface Column {
    key: string;
    label: string;
    width?: string;
    sortable?: boolean;
    sticky?: boolean;
    render?: (value: unknown, contact: Contact) => React.ReactNode;
}

interface ContactsDataTableProps {
    contacts: Contact[];
    selectedContacts: Set<string>;
    onSelectContact: (id: string) => void;
    onSelectAll: () => void;
    onRowClick: (contact: Contact) => void;
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
    onDeleteContact?: (id: string) => void;
    onMarkWon?: (id: string) => void;
    onResume?: (id: string) => void;
    // New Props for Advanced Features
    searchQuery?: string;
    onSearchChange?: (query: string) => void;
    statusFilter?: string[];
    onStatusFilterChange?: (statuses: string[]) => void;
    onExport?: () => void;
    isExporting?: boolean;
}

// Get provider from email domain
const getProvider = (email: string): string => {
    if (email.includes('@gmail')) return 'Google';
    if (email.includes('@outlook') || email.includes('@hotmail') || email.includes('@live')) return 'Microsoft';
    if (email.includes('@yahoo')) return 'Yahoo';
    if (email.includes('@icloud') || email.includes('@me.com')) return 'Apple';
    return 'Other';
};

// Validation badge component
const ValidationBadge: React.FC<{ validation?: string }> = ({ validation }) => {
    if (validation === 'valid') {
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="h-3 w-3 mr-1" />
                Verified
            </span>
        );
    }
    if (validation === 'invalid') {
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200">
                <X className="h-3 w-3 mr-1" />
                Invalid
            </span>
        );
    }
    return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
            <AlertCircle className="h-3 w-3 mr-1" />
            Unverified
        </span>
    );
};

// Status badge component - supports multiple campaign states
const StatusBadge: React.FC<{ status?: string }> = ({ status }) => {
    if (!status) {
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-50 text-gray-600 border border-gray-200">
                ⏳ Not contacted
            </span>
        );
    }

    const lowerStatus = status.toLowerCase();

    if (lowerStatus === 'blocked') {
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 border border-red-200">
                🚫 Blocked
            </span>
        );
    }

    if (lowerStatus === 'bounced') {
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200">
                ⚠️ Bounced
            </span>
        );
    }

    if (lowerStatus === 'paused') {
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-50 text-yellow-700 border border-yellow-200">
                ⏸️ Paused
            </span>
        );
    }

    // Handle various sent states (sent, Sent Email 1, Follow-up 2 Sent, etc)
    if (lowerStatus.includes('sent') || lowerStatus === 'completed') {
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 truncate max-w-[130px]" title={status}>
                ✉️ {status}
            </span>
        );
    }

    if (lowerStatus === 'opened') {
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
                👁️ Opened
            </span>
        );
    }

    if (lowerStatus === 'clicked') {
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-purple-50 text-purple-700 border border-purple-200">
                🔗 Clicked
            </span>
        );
    }

    if (lowerStatus === 'replied') {
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                💬 Replied
            </span>
        );
    }

    if (lowerStatus === 'unsubscribed') {
        return (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-50 text-gray-700 border border-gray-200">
                ❌ Unsubscribed
            </span>
        );
    }

    // Fallback for other statuses - display the text as is
    return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-50 text-gray-700 border border-gray-200 truncate max-w-[130px]" title={status}>
            {status}
        </span>
    );
};

export default function ContactsDataTable({
    contacts,
    selectedContacts,
    onSelectContact,
    onSelectAll,
    onRowClick,
    page,
    pageSize,
    total,
    totalPages,
    onPageChange,
    onPageSizeChange,
    onDeleteContact,
    onMarkWon,
    searchQuery,
    onSearchChange,
    statusFilter,
    onStatusFilterChange,
    onExport,
    isExporting,
}: ContactsDataTableProps) {
    const [sortColumn, setSortColumn] = useState<string | null>(null);
    const [sortDirection, setSortDirection] = useState<SortDirection>(null);

    // Column widths state for resizable columns
    const [columnWidths, setColumnWidths] = useState<Record<string, number>>({});
    const [resizing, setResizing] = useState<{ key: string; startX: number; startWidth: number } | null>(null);
    const [hiddenColumns, setHiddenColumns] = useState<Set<string>>(new Set());

    // Virtualizer
    const parentRef = useRef<HTMLDivElement>(null);

    // Handle column resize start
    const handleResizeStart = useCallback((e: React.MouseEvent, columnKey: string, currentWidth: number) => {
        e.preventDefault();
        e.stopPropagation();
        setResizing({ key: columnKey, startX: e.clientX, startWidth: currentWidth });
    }, []);

    const toggleColumnVisibility = (key: string) => {
        const newHidden = new Set(hiddenColumns);
        if (newHidden.has(key)) {
            newHidden.delete(key);
        } else {
            newHidden.add(key);
        }
        setHiddenColumns(newHidden);
    };

    // Handle mouse move for resizing
    React.useEffect(() => {
        if (!resizing) return;

        const handleMouseMove = (e: MouseEvent) => {
            const diff = e.clientX - resizing.startX;
            const newWidth = Math.max(60, resizing.startWidth + diff); // Min 60px
            setColumnWidths(prev => ({ ...prev, [resizing.key]: newWidth }));
        };

        const handleMouseUp = () => {
            setResizing(null);
        };

        document.addEventListener('mousemove', handleMouseMove);
        document.addEventListener('mouseup', handleMouseUp);

        return () => {
            document.removeEventListener('mousemove', handleMouseMove);
            document.removeEventListener('mouseup', handleMouseUp);
        };
    }, [resizing]);

    // Build dynamic columns from contact data
    const columns = useMemo<Column[]>(() => {
        // Standard columns that always appear
        const standardCols: Column[] = [
            {
                key: 'email',
                label: 'Email',
                width: '280px',
                sortable: true,
            },
            {
                key: 'provider',
                label: 'Provider',
                width: '100px',
                sortable: true,
                render: (_, contact) => getProvider(contact.email),
            },
            {
                key: 'status',
                label: 'Status',
                width: '140px',
                sortable: true,
                render: (_, contact) => <StatusBadge status={contact.status || (contact as any).campaignStatus} />,
            },
            {
                key: 'validation',
                label: 'Validation',
                width: '120px',
                sortable: true,
                render: (_, contact) => {
                    const cf = contact.customFields as Record<string, unknown>;
                    return <ValidationBadge validation={cf?.validation as string} />;
                },
            },
        ];

        // Get all unique custom fields from contacts
        const customFieldKeys = new Set<string>();
        contacts.forEach(contact => {
            const cf = contact.customFields as Record<string, unknown>;
            if (cf) {
                Object.keys(cf).forEach(key => {
                    // Skip internal fields
                    if (!['validation', 'verifiedAt', 'blockedAt', 'blockedBy'].includes(key)) {
                        customFieldKeys.add(key);
                    }
                });
            }
        });

        // Standard contact fields
        const contactFields = [
            { key: 'firstName', label: 'First Name' },
            { key: 'lastName', label: 'Last Name' },
            { key: 'company', label: 'Company' },
            { key: 'jobTitle', label: 'Position' },
            { key: 'phone', label: 'Phone' },
            { key: 'linkedinUrl', label: 'LinkedIn' },
            { key: 'website', label: 'Website' },
        ];

        // Add standard contact fields
        const fieldCols: Column[] = contactFields.map(field => ({
            key: field.key,
            label: field.label,
            width: '150px',
            sortable: true,
            render: (value) => (value as string) || '-',
        }));

        // Add custom field columns (like confidence, department, domain, seniority)
        const priorityCustomFields = ['confidence', 'department', 'domain', 'seniority'];
        const customCols: Column[] = [];

        // Add priority fields first
        priorityCustomFields.forEach(key => {
            if (customFieldKeys.has(key)) {
                customCols.push({
                    key: `cf_${key}`,
                    label: key.charAt(0).toUpperCase() + key.slice(1),
                    width: '120px',
                    sortable: true,
                    render: (_, contact) => {
                        const cf = contact.customFields as Record<string, unknown>;
                        return (cf?.[key] as string) || '-';
                    },
                });
                customFieldKeys.delete(key);
            }
        });

        // Add remaining custom fields
        customFieldKeys.forEach(key => {
            customCols.push({
                key: `cf_${key}`,
                label: key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' '),
                width: '120px',
                sortable: true,
                render: (_, contact) => {
                    const cf = contact.customFields as Record<string, unknown>;
                    return (cf?.[key] as string) || '-';
                },
            });
        });

        const actionsCol: Column[] = [{
            key: 'actions',
            label: '',
            width: '50px',
            sortable: false,
            sticky: true,
            render: (_, contact) => (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-400 hover:text-gray-600" onClick={(e) => e.stopPropagation()}>
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem
                            className="text-red-600 focus:text-red-600 focus:bg-red-50"
                            onClick={(e) => {
                                e.stopPropagation();
                                onDeleteContact?.(contact.id);
                            }}
                        >
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete Contact
                        </DropdownMenuItem>
                        <DropdownMenuItem
                            className="text-emerald-600 focus:text-emerald-600 focus:bg-emerald-50"
                            onClick={(e) => {
                                e.stopPropagation();
                                onMarkWon?.(contact.id); // Trigger mark as won
                            }}
                        >
                            <DollarSign className="h-4 w-4 mr-2" />
                            Mark as Won
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            )
        }];

        return [...standardCols, ...customCols, ...fieldCols, ...actionsCol].filter(col => !hiddenColumns.has(col.key));
    }, [contacts, hiddenColumns, onDeleteContact]);

    // Handle sort
    const handleSort = useCallback((columnKey: string) => {
        if (sortColumn === columnKey) {
            if (sortDirection === 'asc') {
                setSortDirection('desc');
            } else if (sortDirection === 'desc') {
                setSortColumn(null);
                setSortDirection(null);
            } else {
                setSortDirection('asc');
            }
        } else {
            setSortColumn(columnKey);
            setSortDirection('asc');
        }
    }, [sortColumn, sortDirection]);

    // Sort contacts
    const sortedContacts = useMemo(() => {
        if (!sortColumn || !sortDirection) return contacts;

        return [...contacts].sort((a, b) => {
            let aVal: unknown;
            let bVal: unknown;

            if (sortColumn === 'provider') {
                aVal = getProvider(a.email);
                bVal = getProvider(b.email);
            } else if (sortColumn === 'validation') {
                const aCf = a.customFields as Record<string, unknown>;
                const bCf = b.customFields as Record<string, unknown>;
                aVal = aCf?.validation || '';
                bVal = bCf?.validation || '';
            } else if (sortColumn.startsWith('cf_')) {
                const key = sortColumn.replace('cf_', '');
                const aCf = a.customFields as Record<string, unknown>;
                const bCf = b.customFields as Record<string, unknown>;
                aVal = aCf?.[key] || '';
                bVal = bCf?.[key] || '';
            } else {
                // Access standard contact properties
                aVal = (a as unknown as Record<string, unknown>)[sortColumn];
                bVal = (b as unknown as Record<string, unknown>)[sortColumn];
            }

            // Handle nulls
            if (aVal === null || aVal === undefined) aVal = '';
            if (bVal === null || bVal === undefined) bVal = '';

            // Compare
            if (typeof aVal === 'number' && typeof bVal === 'number') {
                return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
            }

            const aStr = String(aVal).toLowerCase();
            const bStr = String(bVal).toLowerCase();
            const comparison = aStr.localeCompare(bStr);
            return sortDirection === 'asc' ? comparison : -comparison;
        });
    }, [contacts, sortColumn, sortDirection]);

    // Initialize Virtualizer
    const rowVirtualizer = useVirtualizer({
        count: sortedContacts.length,
        getScrollElement: () => parentRef.current,
        estimateSize: () => 53, // Approximate row height
        overscan: 10,
    });

    const getSortIcon = (columnKey: string) => {
        if (sortColumn !== columnKey) {
            return <ChevronsUpDown className="h-3 w-3 text-gray-400" />;
        }
        if (sortDirection === 'asc') {
            return <ChevronUp className="h-3 w-3 text-indigo-600" />;
        }
        return <ChevronDown className="h-3 w-3 text-indigo-600" />;
    };

    const allSelected = contacts.length > 0 && selectedContacts.size === contacts.length;
    const someSelected = selectedContacts.size > 0 && selectedContacts.size < contacts.length;

    return (
        <div className="flex flex-col gap-4">
            {/* Toolbar */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="relative flex-1 w-full sm:max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                        placeholder="Search contacts..."
                        value={searchQuery || ''}
                        onChange={(e) => onSearchChange?.(e.target.value)}
                        className="pl-9 bg-white"
                    />
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto">
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="sm" className="h-9">
                                <Filter className="h-4 w-4 mr-2" />
                                Status {statusFilter && statusFilter.length > 0 ? `(${statusFilter.length})` : ''}
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                            {['pending', 'sent', 'opened', 'clicked', 'replied', 'bounced', 'unsubscribed'].map(status => (
                                <DropdownMenuItem key={status} onSelect={(e) => {
                                    e.preventDefault();
                                    const newFilters = statusFilter?.includes(status)
                                        ? statusFilter.filter(s => s !== status)
                                        : [...(statusFilter || []), status];
                                    onStatusFilterChange?.(newFilters);
                                }}>
                                    <div className="flex items-center gap-2 w-full cursor-pointer">
                                        <div className={`w-4 h-4 border rounded flex items-center justify-center ${statusFilter?.includes(status) ? 'bg-indigo-600 border-indigo-600' : 'border-gray-300'}`}>
                                            {statusFilter?.includes(status) && <CheckCircle2 className="h-3 w-3 text-white" />}
                                        </div>
                                        <span className="capitalize">{status}</span>
                                    </div>
                                </DropdownMenuItem>
                            ))}
                            {statusFilter && statusFilter.length > 0 && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={() => onStatusFilterChange?.([])}>
                                        Clear Filters
                                    </DropdownMenuItem>
                                </>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>

                    <Button variant="outline" size="sm" className="h-9" onClick={onExport} disabled={isExporting}>
                        <Download className="h-4 w-4 mr-2" />
                        {isExporting ? 'Exporting...' : 'Export CSV'}
                    </Button>

                    {/* Column Visibility Toggle */}
                    {hiddenColumns.size > 0 && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" size="sm" className="text-xs h-9">
                                    <Eye className="h-3 w-3 mr-2" />
                                    Show {hiddenColumns.size} Hidden
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {Array.from(hiddenColumns).map(key => (
                                    <DropdownMenuItem key={key} onClick={() => toggleColumnVisibility(key)}>
                                        Show {key}
                                    </DropdownMenuItem>
                                ))}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => setHiddenColumns(new Set())}>
                                    Show All
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </div>

            {/* Table Container with internal scrolling */}
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                {/* Scrollable container with fixed height */}
                <div
                    ref={parentRef}
                    className="overflow-auto"
                    style={{ maxHeight: '600px' }}
                >
                    <table className="w-full text-sm border-collapse" style={{ minWidth: '1200px' }}>
                        {/* Sticky Header */}
                        <thead className="bg-gray-50/80 sticky top-0 z-10 backdrop-blur-sm border-b border-gray-200">
                            <tr>
                                {/* Checkbox column */}
                                <th className="w-12 px-3 py-3 text-left bg-gray-50 border-b border-r border-gray-200 ">
                                    <input
                                        type="checkbox"
                                        checked={allSelected}
                                        ref={(el) => {
                                            if (el) el.indeterminate = someSelected;
                                        }}
                                        onChange={onSelectAll}
                                        className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                                    />
                                </th>
                                {columns.map((column) => {
                                    const defaultWidth = parseInt(column.width || '120');
                                    const width = columnWidths[column.key] || defaultWidth;

                                    return (
                                        <th
                                            key={column.key}
                                            className={`relative px-3 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider border-b border-r border-gray-200 bg-gray-50 ${column.sortable ? 'cursor-pointer hover:bg-gray-100 select-none' : ''}`}
                                            style={{
                                                width: `${width}px`,
                                                minWidth: '60px',
                                            }}
                                            onClick={() => column.sortable && handleSort(column.key)}
                                        >
                                            <div className="flex items-center gap-1 whitespace-nowrap pr-3 group">
                                                {column.label}
                                                {column.sortable && getSortIcon(column.key)}

                                                {/* Hide Column Option */}
                                                {column.key !== 'email' && column.key !== 'actions' && (
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); toggleColumnVisibility(column.key); }}
                                                        className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-500 transition-opacity ml-1"
                                                        title="Hide Column"
                                                    >
                                                        <EyeOff className="h-3 w-3" />
                                                    </button>
                                                )}
                                            </div>
                                            {/* Resize Handle */}
                                            <div
                                                className="absolute top-0 right-0 w-2 h-full cursor-col-resize hover:bg-indigo-400 transition-colors group"
                                                style={{ touchAction: 'none' }}
                                                onMouseDown={(e) => handleResizeStart(e, column.key, width)}
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <div className="w-0.5 h-full bg-transparent group-hover:bg-indigo-500 mx-auto" />
                                            </div>
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 ">
                            {rowVirtualizer.getVirtualItems().length > 0 ? (
                                <>
                                    {/* Top padding row */}
                                    {rowVirtualizer.getVirtualItems()[0].start > 0 && (
                                        <tr>
                                            <td colSpan={columns.length + 1} style={{ height: `${rowVirtualizer.getVirtualItems()[0].start}px` }}></td>
                                        </tr>
                                    )}
                                    {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                                        const contact = sortedContacts[virtualRow.index];
                                        const isSelected = selectedContacts.has(contact.id);
                                        return (
                                            <tr
                                                key={contact.id}
                                                data-index={virtualRow.index}
                                                ref={rowVirtualizer.measureElement}
                                                className={`
                                                    transition-all duration-200 cursor-pointer group
                                                    ${virtualRow.index % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'}
                                                    ${isSelected ? 'bg-indigo-50/60 hover:bg-indigo-50' : 'hover:bg-indigo-50/20'}
                                                    border-b border-gray-50 last:border-0
                                                `}
                                                onClick={() => onRowClick(contact)}
                                            >
                                                {/* Checkbox */}
                                                <td
                                                    className={`w-12 px-3 py-3 border-r border-gray-100 ${isSelected ? 'bg-indigo-50 ' : ''}`}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        onSelectContact(contact.id);
                                                    }}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={isSelected}
                                                        onChange={() => onSelectContact(contact.id)}
                                                        className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                                                    />
                                                </td>
                                                {columns.map((column) => {
                                                    const value = column.key.startsWith('cf_')
                                                        ? (contact.customFields as Record<string, unknown>)?.[column.key.replace('cf_', '')]
                                                        : (contact as unknown as Record<string, unknown>)[column.key];

                                                    const displayValue = value != null ? String(value) : '-';
                                                    const defaultWidth = parseInt(column.width || '120');
                                                    const width = columnWidths[column.key] || defaultWidth;

                                                    return (
                                                        <td
                                                            key={column.key}
                                                            className="px-3 py-3 text-gray-700 border-r border-gray-100 "
                                                            style={{
                                                                width: `${width}px`,
                                                                maxWidth: `${width}px`,
                                                                minWidth: '60px',
                                                                overflow: 'hidden',
                                                            }}
                                                        >
                                                            {column.render ? (
                                                                column.render(value, contact)
                                                            ) : (
                                                                <span
                                                                    className="block truncate"
                                                                    title={displayValue}
                                                                    style={{ maxWidth: '100%' }}
                                                                >
                                                                    {displayValue}
                                                                </span>
                                                            )}
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        );
                                    })}
                                    {/* Bottom padding row */}
                                    {rowVirtualizer.getTotalSize() - (rowVirtualizer.getVirtualItems()[rowVirtualizer.getVirtualItems().length - 1]?.end || 0) > 0 && (
                                        <tr>
                                            <td colSpan={columns.length + 1} style={{ height: `${rowVirtualizer.getTotalSize() - (rowVirtualizer.getVirtualItems()[rowVirtualizer.getVirtualItems().length - 1]?.end || 0)}px` }}></td>
                                        </tr>
                                    )}
                                </>
                            ) : (
                                <tr>
                                    <td colSpan={columns.length + 1} className="px-6 py-12 text-center text-gray-500">
                                        No contacts found
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination Footer */}
                <div className="flex items-center justify-between px-6 py-4 bg-gray-50/50 border-t border-gray-200">
                    {/* Page size selector */}
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                        <span>Page Size:</span>
                        <select
                            value={pageSize}
                            onChange={(e) => onPageSizeChange(Number(e.target.value))}
                            className="px-2 py-1 border border-gray-300 rounded bg-white text-gray-700 text-sm"
                        >
                            <option value={100}>100</option>
                            <option value={250}>250</option>
                            <option value={500}>500</option>
                            <option value={1000}>1,000</option>
                            <option value={5000}>5,000</option>
                            <option value={10000}>10,000</option>
                        </select>
                    </div>

                    {/* Row count info */}
                    <div className="text-sm text-gray-600 ">
                        <span className="font-medium">{((page - 1) * pageSize) + 1}</span>
                        {' to '}
                        <span className="font-medium">{Math.min(page * pageSize, total)}</span>
                        {' of '}
                        <span className="font-medium">{total.toLocaleString()}</span>
                    </div>

                    {/* Page navigation */}
                    <div className="flex items-center gap-1">
                        <button
                            onClick={() => onPageChange(1)}
                            disabled={page === 1}
                            className="px-2 py-1 text-sm text-gray-600 hover:bg-gray-200 rounded disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            First
                        </button>
                        <button
                            onClick={() => onPageChange(page - 1)}
                            disabled={page === 1}
                            className="px-2 py-1 text-sm text-gray-600 hover:bg-gray-200 rounded disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            ←
                        </button>
                        <span className="px-3 py-1 text-sm text-gray-700 ">
                            Page <span className="font-medium">{page}</span> of <span className="font-medium">{totalPages}</span>
                        </span>
                        <button
                            onClick={() => onPageChange(page + 1)}
                            disabled={page === totalPages}
                            className="px-2 py-1 text-sm text-gray-600 hover:bg-gray-200 rounded disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            →
                        </button>
                        <button
                            onClick={() => onPageChange(totalPages)}
                            disabled={page === totalPages}
                            className="px-2 py-1 text-sm text-gray-600 hover:bg-gray-200 rounded disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            Last
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
