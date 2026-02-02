import React, { memo, useMemo } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { AccountRow } from './AccountRow';
import type { EmailAccount } from '@/types/emailAccount';

interface AccountTableProps {
    accounts: EmailAccount[];
    selectedIds: string[];
    onToggleSelect: (id: string) => void;
    onToggleSelectAll: () => void;
    onReconnect: (account: EmailAccount) => void;
    enableVirtualization?: boolean;
}

/**
 * Virtualized table for email accounts
 * Performance-optimized for large lists
 */
export const AccountTable = memo<AccountTableProps>(({
    accounts,
    selectedIds,
    onToggleSelect,
    onToggleSelectAll,
    onReconnect,
    enableVirtualization = accounts.length > 50,
}) => {
    const parentRef = React.useRef<HTMLDivElement>(null);

    // Virtual scrolling for large lists
    const virtualizer = useVirtualizer({
        count: accounts.length,
        getScrollElement: () => parentRef.current,
        estimateSize: () => 65, // Estimated row height in pixels
        enabled: enableVirtualization,
    });

    const allSelected = useMemo(
        () => accounts.length > 0 && selectedIds.length === accounts.length,
        [accounts.length, selectedIds.length]
    );

    const virtualItems = virtualizer.getVirtualItems();

    if (!enableVirtualization) {
        // Render normal table for smaller lists
        return (
            <div className="overflow-x-auto">
                <table className="w-full" role="table" aria-label="Email accounts">
                    <TableHeader
                        allSelected={allSelected}
                        onToggleSelectAll={onToggleSelectAll}
                    />
                    <tbody className="divide-y divide-gray-50" role="rowgroup">
                        {accounts.map(account => (
                            <AccountRow
                                key={account.id}
                                account={account}
                                isSelected={selectedIds.includes(account.id)}
                                onToggleSelect={onToggleSelect}
                                onReconnect={onReconnect}
                            />
                        ))}
                    </tbody>
                </table>
            </div>
        );
    }

    // Render virtualized table for large lists
    return (
        <div ref={parentRef} className="overflow-auto max-h-[600px]">
            <table className="w-full" role="table" aria-label="Email accounts">
                <TableHeader
                    allSelected={allSelected}
                    onToggleSelectAll={onToggleSelectAll}
                />
                <tbody
                    className="divide-y divide-gray-50"
                    role="rowgroup"
                    style={{
                        height: `${virtualizer.getTotalSize()}px`,
                        position: 'relative',
                    }}
                >
                    {virtualItems.map(virtualRow => {
                        const account = accounts[virtualRow.index];
                        return (
                            <div
                                key={account.id}
                                style={{
                                    position: 'absolute',
                                    top: 0,
                                    left: 0,
                                    width: '100%',
                                    transform: `translateY(${virtualRow.start}px)`,
                                }}
                            >
                                <AccountRow
                                    account={account}
                                    isSelected={selectedIds.includes(account.id)}
                                    onToggleSelect={onToggleSelect}
                                    onReconnect={onReconnect}
                                />
                            </div>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
});

AccountTable.displayName = 'AccountTable';

// Extracted header component for reusability
const TableHeader = memo<{
    allSelected: boolean;
    onToggleSelectAll: () => void;
}>(({ allSelected, onToggleSelectAll }) => (
    <thead className="bg-gray-50/50 border-b border-gray-100" role="rowgroup">
        <tr role="row">
            <th className="p-4 w-12 text-center" role="columnheader">
                <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={onToggleSelectAll}
                    className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 transition-all cursor-pointer"
                    aria-label="Select all accounts"
                    tabIndex={0}
                />
            </th>
            <th
                className="p-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider"
                role="columnheader"
            >
                Account
            </th>
            <th
                className="p-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider"
                role="columnheader"
            >
                Provider
            </th>
            <th
                className="p-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider"
                role="columnheader"
            >
                Daily Usage
            </th>
            <th
                className="p-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider"
                role="columnheader"
            >
                Warming
            </th>
            <th
                className="p-4 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider"
                role="columnheader"
            >
                Sent
            </th>
            <th
                className="p-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider"
                role="columnheader"
            >
                Health / Status
            </th>
        </tr>
    </thead>
));

TableHeader.displayName = 'TableHeader';
