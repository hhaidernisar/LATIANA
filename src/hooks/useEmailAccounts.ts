import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { emailAccountService } from '@/lib/services/emailAccountService';
import { useToast } from '@/components/ui/use-toast';
import type { EmailAccount } from '@/types/emailAccount';

// ============================================================================
// Query Keys
// ============================================================================

export const emailAccountKeys = {
    all: ['emailAccounts'] as const,
    lists: () => [...emailAccountKeys.all, 'list'] as const,
    list: (workspaceId: string) => [...emailAccountKeys.lists(), workspaceId] as const,
    details: () => [...emailAccountKeys.all, 'detail'] as const,
    detail: (id: string) => [...emailAccountKeys.details(), id] as const,
};

// ============================================================================
// Hooks
// ============================================================================

/**
 * Hook to fetch all email accounts for a workspace
 */
export function useEmailAccounts(workspaceId: string | null) {
    const { toast } = useToast();

    return useQuery({
        queryKey: emailAccountKeys.list(workspaceId || ''),
        queryFn: () => {
            if (!workspaceId) throw new Error('No workspace ID');
            return emailAccountService.getAccounts(workspaceId);
        },
        enabled: !!workspaceId,
        staleTime: 5000,
        refetchInterval: 15000, // Auto-refresh every 15 seconds
        retry: 3,
        retry: 3,
    });
}

/**
 * Hook to fetch a single email account
 */
export function useEmailAccount(accountId: string | null) {
    const { toast } = useToast();

    return useQuery({
        queryKey: emailAccountKeys.detail(accountId || ''),
        queryFn: () => {
            if (!accountId) throw new Error('No account ID');
            return emailAccountService.getAccount(accountId);
        },
        enabled: !!accountId,
        staleTime: 10000,
        retry: 2,
        retry: 2,
    });
}

/**
 * Hook for testing account connection
 */
export function useTestConnection() {
    const { toast } = useToast();
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (accountId: string) => emailAccountService.testConnection(accountId),
        onSuccess: (data, accountId) => {
            if (data.success) {
                toast({
                    title: 'Connection Test Successful',
                    description: 'Account is properly configured and connected.',
                });
            } else {
                toast({
                    title: 'Connection Test Failed',
                    description: data.error || 'Unable to connect to email server.',
                    variant: 'destructive',
                });
            }

            // Invalidate to refetch updated connection status
            queryClient.invalidateQueries({ queryKey: emailAccountKeys.detail(accountId) });
            queryClient.invalidateQueries({ queryKey: emailAccountKeys.lists() });
        },
        onError: (error: Error) => {
            toast({
                title: 'Connection Test Error',
                description: error.message,
                variant: 'destructive',
            });
        },
    });
}

/**
 * Hook for testing all accounts
 */
export function useTestAllConnections(workspaceId: string) {
    const { toast } = useToast();
    const queryClient = useQueryClient();
    const { data: accounts } = useEmailAccounts(workspaceId);

    return useMutation({
        mutationFn: async () => {
            if (!accounts || accounts.length === 0) {
                throw new Error('No accounts to test');
            }

            const results = await Promise.allSettled(
                accounts.map(account => emailAccountService.testConnection(account.id))
            );

            const successCount = results.filter(
                r => r.status === 'fulfilled' && r.value.success
            ).length;
            const failCount = results.length - successCount;

            return { successCount, failCount, total: results.length };
        },
        onSuccess: (data) => {
            toast({
                title: 'Test Connection Complete',
                description: `Connected: ${data.successCount} | Failed: ${data.failCount}`,
                variant: data.failCount > 0 ? 'destructive' : 'default',
            });

            // Refresh all accounts after testing
            queryClient.invalidateQueries({ queryKey: emailAccountKeys.lists() });
        },
        onError: (error: Error) => {
            toast({
                title: 'Test Failed',
                description: error.message,
                variant: 'destructive',
            });
        },
    });
}

/**
 * Hook to refetch accounts manually
 */
export function useRefetchAccounts(workspaceId: string) {
    const queryClient = useQueryClient();

    return () => {
        queryClient.invalidateQueries({ queryKey: emailAccountKeys.list(workspaceId) });
    };
}
