import React, { memo } from 'react';
import { CheckCircle2, XCircle, AlertCircle } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import type { EmailAccount } from '@/types/emailAccount';

interface StatusIconProps {
    account: EmailAccount;
    className?: string;
}

/**
 * Displays connection status icon with tooltip
 * Memoized for performance
 */
export const StatusIcon = memo<StatusIconProps>(({ account, className = '' }) => {
    const formatDate = (dateString: string) => {
        try {
            return new Date(dateString).toLocaleString();
        } catch {
            return 'Unknown';
        }
    };

    if (account.connectionStatus === 'connected') {
        return (
            <TooltipProvider>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <CheckCircle2
                            className={`h-4 w-4 text-emerald-500 ${className}`}
                            aria-label="Connected"
                            role="img"
                        />
                    </TooltipTrigger>
                    <TooltipContent>
                        <div className="space-y-1">
                            <p className="font-semibold">Connected</p>
                            {account.lastConnectionTest && (
                                <p className="text-xs text-gray-400">
                                    Last checked: {formatDate(account.lastConnectionTest)}
                                </p>
                            )}
                        </div>
                    </TooltipContent>
                </Tooltip>
            </TooltipProvider>
        );
    }

    if (account.connectionStatus === 'error') {
        return (
            <TooltipProvider>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <XCircle
                            className={`h-4 w-4 text-red-500 ${className}`}
                            aria-label="Connection error"
                            role="img"
                        />
                    </TooltipTrigger>
                    <TooltipContent>
                        <div className="space-y-1">
                            <p className="font-semibold text-red-600">Connection Error</p>
                            <p className="text-xs">Please reconnect this account</p>
                            {account.lastConnectionTest && (
                                <p className="text-xs text-gray-400">
                                    Last checked: {formatDate(account.lastConnectionTest)}
                                </p>
                            )}
                        </div>
                    </TooltipContent>
                </Tooltip>
            </TooltipProvider>
        );
    }

    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                    <AlertCircle
                        className={`h-4 w-4 text-amber-500 ${className}`}
                        aria-label="Connection pending"
                        role="img"
                    />
                </TooltipTrigger>
                <TooltipContent>
                    <p>Connection status pending</p>
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}, (prevProps, nextProps) => {
    return (
        prevProps.account.id === nextProps.account.id &&
        prevProps.account.connectionStatus === nextProps.account.connectionStatus &&
        prevProps.account.lastConnectionTest === nextProps.account.lastConnectionTest
    );
});

StatusIcon.displayName = 'StatusIcon';
