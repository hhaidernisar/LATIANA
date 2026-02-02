import React, { memo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Flame } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { HealthBadge } from './HealthBadge';
import { StatusIcon } from './StatusIcon';
import type { EmailAccount } from '@/types/emailAccount';

interface AccountRowProps {
    account: EmailAccount;
    isSelected: boolean;
    onToggleSelect: (id: string) => void;
    onReconnect: (account: EmailAccount) => void;
}

/**
 * Individual account row component
 * Memoized to prevent unnecessary re-renders
 */
export const AccountRow = memo<AccountRowProps>(({
    account,
    isSelected,
    onToggleSelect,
    onReconnect,
}) => {
    const router = useRouter();

    const handleRowClick = useCallback(() => {
        router.push(`/dashboard/email-accounts/${account.id}`);
    }, [account.id, router]);

    const handleCheckboxClick = useCallback((e: React.MouseEvent) => {
        e.stopPropagation();
        onToggleSelect(account.id);
    }, [account.id, onToggleSelect]);

    const handleReconnectClick = useCallback((e: React.MouseEvent) => {
        e.stopPropagation();
        onReconnect(account);
    }, [account, onReconnect]);

    const getProviderLabel = () => {
        if (account.authType === 'oauth' && account.provider === 'gmail') return 'Gmail OAuth';
        if (account.authType === 'oauth' && account.provider === 'outlook') return 'Microsoft OAuth';
        if (account.provider === 'gmail') return 'Gmail SMTP';
        if (account.provider === 'outlook') return 'Outlook SMTP';
        return 'Custom SMTP';
    };

    return (
        <tr
            className="border-b border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer"
            onClick={handleRowClick}
            role="row"
            aria-label={`Email account ${account.email}`}
        >
            {/* Checkbox */}
            <td
                className="p-4"
                onClick={handleCheckboxClick}
                role="gridcell"
            >
                <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => { }} // Controlled by parent
                    className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                    aria-label={`Select ${account.email}`}
                    tabIndex={0}
                />
            </td>

            {/* Account Info */}
            <td className="p-4" role="gridcell">
                <div className="flex items-center gap-3">
                    <StatusIcon account={account} />
                    <div>
                        <p className="font-medium text-gray-900">{account.email}</p>
                        <p className="text-sm text-gray-500">{account.displayName}</p>
                    </div>
                </div>
            </td>

            {/* Provider */}
            <td className="p-4" role="gridcell">
                <Badge variant="outline">{getProviderLabel()}</Badge>
            </td>

            {/* Daily Usage */}
            <td className="p-4" role="gridcell">
                <span className="text-gray-900 font-medium">{account.sentToday}</span>
                <span className="text-gray-500"> of {account.dailyLimit}</span>
            </td>

            {/* Warming */}
            <td className="p-4" role="gridcell">
                {account.isWarming ? (
                    <Badge className="bg-orange-100 text-orange-700">
                        <Flame className="h-3 w-3 mr-1" aria-hidden="true" />
                        Enabled ({account.warmupMaxDaily || 30}/day)
                    </Badge>
                ) : (
                    <Badge variant="secondary">Disabled</Badge>
                )}
            </td>

            {/* Emails Sent */}
            <td className="p-4 text-center" role="gridcell">
                {account.warmingEmailsSent || 0}
            </td>

            {/* Health / Status */}
            <td className="p-4" role="gridcell">
                <div className="flex items-center gap-2">
                    <HealthBadge account={account} />
                    {account.connectionStatus === 'error' && (
                        <Button
                            size="sm"
                            variant="destructive"
                            className="h-7 px-2 text-xs"
                            onClick={handleReconnectClick}
                            aria-label={`Reconnect ${account.email}`}
                        >
                            Reconnect
                        </Button>
                    )}
                </div>
            </td>
        </tr>
    );
}, (prevProps, nextProps) => {
    // Custom comparison for optimal re-rendering
    return (
        prevProps.account.id === nextProps.account.id &&
        prevProps.account.email === nextProps.account.email &&
        prevProps.account.displayName === nextProps.account.displayName &&
        prevProps.account.sentToday === nextProps.account.sentToday &&
        prevProps.account.dailyLimit === nextProps.account.dailyLimit &&
        prevProps.account.isWarming === nextProps.account.isWarming &&
        prevProps.account.warmupMaxDaily === nextProps.account.warmupMaxDaily &&
        prevProps.account.warmingEmailsSent === nextProps.account.warmingEmailsSent &&
        prevProps.account.connectionStatus === nextProps.account.connectionStatus &&
        prevProps.account.healthScore === nextProps.account.healthScore &&
        prevProps.isSelected === nextProps.isSelected
    );
});

AccountRow.displayName = 'AccountRow';
