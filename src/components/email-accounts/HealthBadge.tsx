import React, { memo } from 'react';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import type { EmailAccount } from '@/types/emailAccount';
import { HEALTH_SCORE_THRESHOLDS } from '@/types/emailAccount';

interface HealthBadgeProps {
    account: EmailAccount;
    showTooltip?: boolean;
    className?: string;
}

/**
 * Displays health score badge for an email account
 * with optional tooltip showing detailed information
 */
export const HealthBadge = memo<HealthBadgeProps>(({
    account,
    showTooltip = true,
    className = ''
}) => {
    const score = account.healthScore || 100;
    const sent = account.warmingEmailsSent || 0;

    let variant: 'default' | 'secondary' | 'destructive' = 'secondary';
    let label = 'New';
    let bgColor = 'bg-gray-100';
    let textColor = 'text-gray-600';
    let description = 'Account is new';

    if (score >= HEALTH_SCORE_THRESHOLDS.excellent) {
        variant = 'default';
        label = 'Excellent';
        bgColor = 'bg-emerald-100';
        textColor = 'text-emerald-700';
        description = 'Account has excellent reputation';
    } else if (score >= HEALTH_SCORE_THRESHOLDS.good) {
        variant = 'default';
        label = 'Good';
        bgColor = 'bg-green-100';
        textColor = 'text-green-700';
        description = 'Account has good reputation';
    } else if (score >= HEALTH_SCORE_THRESHOLDS.average) {
        variant = 'secondary';
        label = 'Average';
        bgColor = 'bg-amber-100';
        textColor = 'text-amber-700';
        description = 'Account reputation is average';
    } else if (score >= HEALTH_SCORE_THRESHOLDS.poor) {
        variant = 'destructive';
        label = 'Poor';
        bgColor = 'bg-red-100';
        textColor = 'text-red-700';
        description = 'Account reputation is poor';
    } else {
        variant = 'destructive';
        label = 'Critical';
        bgColor = 'bg-red-200';
        textColor = 'text-red-800';
        description = 'Account reputation is critical';
    }

    const badge = (
        <Badge
            className={`${bgColor} ${textColor} ${className}`}
            variant={variant}
            aria-label={`Health score: ${label} (${score})`}
        >
            {label}
        </Badge>
    );

    if (!showTooltip) {
        return badge;
    }

    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                    {badge}
                </TooltipTrigger>
                <TooltipContent>
                    <div className="space-y-1">
                        <p className="font-semibold">{description} ({score}/100)</p>
                        <p className="text-xs text-gray-400">
                            Warming emails sent: {sent}
                        </p>
                        {account.isWarming && (
                            <p className="text-xs text-gray-400">
                                Daily warming limit: {account.warmupMaxDaily}
                            </p>
                        )}
                    </div>
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}, (prevProps, nextProps) => {
    // Custom comparison function for memo
    return (
        prevProps.account.id === nextProps.account.id &&
        prevProps.account.warmingEmailsSent === nextProps.account.warmingEmailsSent &&
        prevProps.account.healthScore === nextProps.account.healthScore &&
        prevProps.account.isWarming === nextProps.account.isWarming &&
        prevProps.account.warmupMaxDaily === nextProps.account.warmupMaxDaily
    );
});

HealthBadge.displayName = 'HealthBadge';
