import { useMutation, useQueryClient } from '@tanstack/react-query';
import { emailAccountService } from '@/lib/services/emailAccountService';
import { useToast } from '@/components/ui/use-toast';
import { emailAccountKeys } from './useEmailAccounts';
import type { AddAccountFormData, BulkActionData, EmailAccount } from '@/types/emailAccount';
import { validateAddAccountForm, validateBulkAction } from '@/lib/validators/emailAccountValidator';

// ============================================================================
// Add Account Hook
// ============================================================================

export function useAddAccount(workspaceId: string) {
    const { toast } = useToast();
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (data: AddAccountFormData) => {
            // Validate before sending
            const validation = validateAddAccountForm(data);
            if (!validation.valid) {
                throw new Error(Object.values(validation.errors || {}).join(', '));
            }

            return emailAccountService.addAccount(workspaceId, data);
        },
        onMutate: async (newAccount) => {
            // Cancel ongoing queries
            await queryClient.cancelQueries({ queryKey: emailAccountKeys.list(workspaceId) });

            // Snapshot previous value
            const previousAccounts = queryClient.getQueryData<EmailAccount[]>(
                emailAccountKeys.list(workspaceId)
            );

            // Optimistically update (temporary ID will be replaced)
            if (previousAccounts) {
                const optimisticAccount: EmailAccount = {
                    id: `temp-${Date.now()}`,
                    email: newAccount.email,
                    displayName: newAccount.displayName,
                    provider: newAccount.provider,
                    authType: 'password',
                    dailyLimit: newAccount.dailyLimit,
                    sentToday: 0,
                    isActive: true,
                    isWarming: false,
                    warmupDayCount: 0,
                    warmingEmailsSent: 0,
                    warmupMaxDaily: 20,
                    healthScore: 'new',
                    connectionStatus: 'pending',
                    createdAt: new Date().toISOString(),
                };

                queryClient.setQueryData<EmailAccount[]>(
                    emailAccountKeys.list(workspaceId),
                    [...previousAccounts, optimisticAccount]
                );
            }

            return { previousAccounts };
        },
        onError: (error: Error, _newAccount, context) => {
            // Rollback on error
            if (context?.previousAccounts) {
                queryClient.setQueryData(
                    emailAccountKeys.list(workspaceId),
                    context.previousAccounts
                );
            }

            toast({
                title: 'Failed to add account',
                description: error.message,
                variant: 'destructive',
            });
        },
        onSuccess: (data) => {
            if (data.success) {
                toast({
                    title: 'Account added successfully',
                    description: `${data.data?.email} is now connected.`,
                });
            } else {
                toast({
                    title: 'Failed to add account',
                    description: data.error || 'Unknown error occurred',
                    variant: 'destructive',
                });
            }
        },
        onSettled: () => {
            // Always refetch to ensure consistency
            queryClient.invalidateQueries({ queryKey: emailAccountKeys.list(workspaceId) });
        },
    });
}

// ============================================================================
// Delete Account Hook
// ============================================================================

export function useDeleteAccount(workspaceId: string) {
    const { toast } = useToast();
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: (accountId: string) => emailAccountService.deleteAccount(accountId),
        onMutate: async (accountId) => {
            await queryClient.cancelQueries({ queryKey: emailAccountKeys.list(workspaceId) });

            const previousAccounts = queryClient.getQueryData<EmailAccount[]>(
                emailAccountKeys.list(workspaceId)
            );

            // Optimistically remove from list
            if (previousAccounts) {
                queryClient.setQueryData<EmailAccount[]>(
                    emailAccountKeys.list(workspaceId),
                    previousAccounts.filter(account => account.id !== accountId)
                );
            }

            return { previousAccounts };
        },
        onError: (error: Error, _accountId, context) => {
            if (context?.previousAccounts) {
                queryClient.setQueryData(
                    emailAccountKeys.list(workspaceId),
                    context.previousAccounts
                );
            }

            toast({
                title: 'Failed to delete account',
                description: error.message,
                variant: 'destructive',
            });
        },
        onSuccess: () => {
            toast({
                title: 'Account deleted',
                description: 'The email account has been removed.',
            });
        },
        onSettled: () => {
            queryClient.invalidateQueries({ queryKey: emailAccountKeys.list(workspaceId) });
        },
    });
}

// ============================================================================
// Bulk Actions Hook
// ============================================================================

export function useBulkAction(workspaceId: string) {
    const { toast } = useToast();
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (params: {
            action: string;
            accountIds: string[];
            data?: BulkActionData
        }) => {
            // Validate before sending
            const validation = validateBulkAction(params);
            if (!validation.valid) {
                throw new Error(validation.error);
            }

            return emailAccountService.bulkAction(params.action, params.accountIds, params.data);
        },
        onMutate: async (params) => {
            await queryClient.cancelQueries({ queryKey: emailAccountKeys.list(workspaceId) });

            const previousAccounts = queryClient.getQueryData<EmailAccount[]>(
                emailAccountKeys.list(workspaceId)
            );

            // Optimistically update based on action
            if (previousAccounts && params.action !== 'delete') {
                const updatedAccounts = previousAccounts.map(account => {
                    if (!params.accountIds.includes(account.id)) return account;

                    switch (params.action) {
                        case 'activate':
                            return { ...account, isActive: true };
                        case 'deactivate':
                            return { ...account, isActive: false };
                        case 'update_warming':
                            return {
                                ...account,
                                isWarming: true,
                                warmupMaxDaily: params.data?.warmupMaxDaily || account.warmupMaxDaily,
                            };
                        default:
                            return account;
                    }
                });

                queryClient.setQueryData<EmailAccount[]>(
                    emailAccountKeys.list(workspaceId),
                    updatedAccounts
                );
            } else if (previousAccounts && params.action === 'delete') {
                queryClient.setQueryData<EmailAccount[]>(
                    emailAccountKeys.list(workspaceId),
                    previousAccounts.filter(a => !params.accountIds.includes(a.id))
                );
            }

            return { previousAccounts };
        },
        onError: (error: Error, _params, context) => {
            if (context?.previousAccounts) {
                queryClient.setQueryData(
                    emailAccountKeys.list(workspaceId),
                    context.previousAccounts
                );
            }

            toast({
                title: 'Bulk action failed',
                description: error.message,
                variant: 'destructive',
            });
        },
        onSuccess: (data, params) => {
            const actionNames: Record<string, string> = {
                delete: 'deleted',
                activate: 'activated',
                deactivate: 'deactivated',
                update_warming: 'updated',
            };

            toast({
                title: 'Bulk action complete',
                description: `${params.accountIds.length} account(s) ${actionNames[params.action] || 'updated'}.`,
            });
        },
        onSettled: () => {
            queryClient.invalidateQueries({ queryKey: emailAccountKeys.list(workspaceId) });
        },
    });
}

// ============================================================================
// OAuth Hooks
// ============================================================================

export function useConnectGmail() {
    const { toast } = useToast();

    return useMutation({
        mutationFn: () => emailAccountService.initiateGmailOAuth(),
        onSuccess: (data) => {
            if (data.authUrl) {
                window.location.href = data.authUrl;
            }
        },
        onError: (error: Error) => {
            toast({
                title: 'Failed to connect Gmail',
                description: error.message,
                variant: 'destructive',
            });
        },
    });
}

export function useConnectOutlook() {
    const { toast } = useToast();

    return useMutation({
        mutationFn: () => emailAccountService.initiateOutlookOAuth(),
        onSuccess: (data) => {
            if (data.authUrl) {
                window.location.href = data.authUrl;
            }
        },
        onError: (error: Error) => {
            toast({
                title: 'Failed to connect Outlook',
                description: error.message,
                variant: 'destructive',
            });
        },
    });
}
