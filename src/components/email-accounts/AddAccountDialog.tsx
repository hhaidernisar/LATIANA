import React, { memo } from 'react';
import { Plus, Mail, Globe, Flame, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useAccountForm } from '@/hooks/useAccountForm';
import { useAddAccount, useConnectGmail, useConnectOutlook } from '@/hooks/useAccountActions';
import type { ProviderType } from '@/types/emailAccount';

interface AddAccountDialogProps {
    isOpen: boolean;
    onClose: () => void;
    workspaceId: string;
}

/**
 * Dialog for adding new email accounts via OAuth or SMTP
 */
export const AddAccountDialog = memo<AddAccountDialogProps>(({
    isOpen,
    onClose,
    workspaceId,
}) => {
    const {
        formData,
        updateField,
        updateSmtpField,
        updateImapField,
        handleProviderChange,
        validate,
        reset,
        getFieldError,
        touchField,
    } = useAccountForm();

    const addAccountMutation = useAddAccount(workspaceId);
    const connectGmailMutation = useConnectGmail();
    const connectOutlookMutation = useConnectOutlook();

    const handleSubmit = async () => {
        if (!validate()) {
            return;
        }

        try {
            await addAccountMutation.mutateAsync(formData);
            reset();
            onClose();
        } catch (error) {
            console.error('Failed to add account:', error);
        }
    };

    const handleGmailConnect = () => {
        connectGmailMutation.mutate();
    };

    const handleOutlookConnect = () => {
        connectOutlookMutation.mutate();
    };

    const handleClose = () => {
        reset();
        onClose();
    };

    return (
        <Dialog open={isOpen} onOpenChange={handleClose}>
            <DialogContent className="max-w-lg max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden rounded-2xl border-0 shadow-2xl">
                {/* Header */}
                <DialogHeader className="p-8 bg-gradient-to-r from-violet-600 to-indigo-600 text-white">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="p-2 bg-white/20 backdrop-blur-sm rounded-lg">
                            <Plus className="h-5 w-5 text-white" aria-hidden="true" />
                        </div>
                        <DialogTitle className="text-2xl font-bold text-white">
                            Add Email Account
                        </DialogTitle>
                    </div>
                    <DialogDescription className="text-indigo-100/80 text-base">
                        Connect a new email account using Gmail OAuth or SMTP to start sending campaigns.
                    </DialogDescription>
                </DialogHeader>

                {/* Content */}
                <div className="p-8 space-y-6 bg-white overflow-y-auto flex-1">
                    {/* OAuth Options */}
                    <div className="flex gap-4 flex-col sm:flex-row">
                        <Button
                            variant="outline"
                            className="flex-1 py-6 border-indigo-100 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-600 transition-all group"
                            onClick={handleGmailConnect}
                            disabled={connectGmailMutation.isPending}
                        >
                            <div className="flex items-center gap-3">
                                <div className="bg-red-50 p-2 rounded-full group-hover:bg-red-100 transition-colors">
                                    <Mail className="h-5 w-5 text-red-600" aria-hidden="true" />
                                </div>
                                <div className="text-left">
                                    <span className="block font-semibold text-gray-900 group-hover:text-indigo-700">
                                        Connect Gmail
                                    </span>
                                    <span className="block text-xs text-gray-500">Recommended (OAuth)</span>
                                </div>
                            </div>
                        </Button>

                        <Button
                            variant="outline"
                            className="flex-1 py-6 border-blue-100 hover:bg-blue-50 hover:border-blue-200 hover:text-blue-600 transition-all group"
                            onClick={handleOutlookConnect}
                            disabled={connectOutlookMutation.isPending}
                        >
                            <div className="flex items-center gap-3">
                                <div className="bg-blue-50 p-2 rounded-full group-hover:bg-blue-100 transition-colors">
                                    <Mail className="h-5 w-5 text-blue-600" aria-hidden="true" />
                                </div>
                                <div className="text-left">
                                    <span className="block font-semibold text-gray-900 group-hover:text-blue-700">
                                        Connect Outlook
                                    </span>
                                    <span className="block text-xs text-gray-500">Microsoft 365 (OAuth)</span>
                                </div>
                            </div>
                        </Button>
                    </div>

                    {/* Divider */}
                    <div className="relative py-2">
                        <div className="absolute inset-0 flex items-center">
                            <span className="w-full border-t border-gray-100" />
                        </div>
                        <div className="relative flex justify-center text-xs uppercase">
                            <span className="bg-white px-3 text-gray-400 font-medium tracking-wider">
                                Or Manual Connection
                            </span>
                        </div>
                    </div>

                    {/* Manual Configuration Form */}
                    <div className="space-y-5">
                        {/* Provider Selection */}
                        <div className="space-y-2">
                            <label htmlFor="provider-select" className="text-sm font-semibold text-gray-700">
                                Provider Type
                            </label>
                            <Select
                                value={formData.provider}
                                onValueChange={(v) => handleProviderChange(v as ProviderType)}
                            >
                                <SelectTrigger
                                    id="provider-select"
                                    className="h-11 border-gray-200 focus:ring-indigo-500 focus:border-indigo-500 bg-gray-50/50"
                                >
                                    <div className="flex items-center gap-2">
                                        {formData.provider === 'gmail' && <Mail className="h-4 w-4 text-red-500" aria-hidden="true" />}
                                        {formData.provider === 'outlook' && <Mail className="h-4 w-4 text-blue-500" aria-hidden="true" />}
                                        {formData.provider === 'custom' && <Globe className="h-4 w-4 text-gray-500" aria-hidden="true" />}
                                        <SelectValue />
                                    </div>
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="gmail">Gmail</SelectItem>
                                    <SelectItem value="outlook">Outlook/Microsoft 365</SelectItem>
                                    <SelectItem value="custom">Custom SMTP</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Email and Display Name */}
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label htmlFor="email-input" className="text-sm font-medium text-gray-600">
                                    Email Address *
                                </label>
                                <Input
                                    id="email-input"
                                    placeholder="name@company.com"
                                    type="email"
                                    value={formData.email}
                                    onChange={e => updateField('email', e.target.value)}
                                    onBlur={() => touchField('email')}
                                    className="h-10"
                                    aria-required="true"
                                    aria-invalid={!!getFieldError('email')}
                                    aria-describedby={getFieldError('email') ? 'email-error' : undefined}
                                />
                                {getFieldError('email') && (
                                    <p id="email-error" className="text-xs text-red-600" role="alert">
                                        {getFieldError('email')}
                                    </p>
                                )}
                            </div>

                            <div className="space-y-2">
                                <label htmlFor="displayName-input" className="text-sm font-medium text-gray-600">
                                    Display Name *
                                </label>
                                <Input
                                    id="displayName-input"
                                    placeholder="John Doe"
                                    value={formData.displayName}
                                    onChange={e => updateField('displayName', e.target.value)}
                                    onBlur={() => touchField('displayName')}
                                    className="h-10"
                                    aria-required="true"
                                    aria-invalid={!!getFieldError('displayName')}
                                />
                                {getFieldError('displayName') && (
                                    <p className="text-xs text-red-600" role="alert">
                                        {getFieldError('displayName')}
                                    </p>
                                )}
                            </div>
                        </div>

                        {/* SMTP Settings */}
                        <div className="space-y-3 p-4 bg-gray-50 rounded-xl border border-gray-100">
                            <div className="flex items-center gap-2 mb-1">
                                <Flame className="h-4 w-4 text-amber-500" aria-hidden="true" />
                                <h4 className="text-sm font-semibold text-gray-900">SMTP Configuration</h4>
                            </div>
                            <div className="grid grid-cols-3 gap-3">
                                <div className="col-span-2">
                                    <Input
                                        placeholder="smtp.example.com"
                                        value={formData.smtp.host}
                                        onChange={e => updateSmtpField('host', e.target.value)}
                                        onBlur={() => touchField('smtp.host')}
                                        className="bg-white"
                                        aria-label="SMTP host"
                                    />
                                </div>
                                <div className="col-span-1">
                                    <Input
                                        placeholder="587"
                                        type="number"
                                        value={formData.smtp.port}
                                        onChange={e => updateSmtpField('port', parseInt(e.target.value) || 587)}
                                        className="bg-white"
                                        aria-label="SMTP port"
                                    />
                                </div>
                            </div>
                            <Input
                                placeholder="SMTP Password"
                                type="password"
                                value={formData.smtp.password}
                                onChange={e => updateSmtpField('password', e.target.value)}
                                className="bg-white"
                                aria-label="SMTP password"
                            />
                        </div>

                        {/* IMAP Settings */}
                        <div className="space-y-3 p-4 bg-gray-50 rounded-xl border border-gray-100">
                            <div className="flex items-center gap-2 mb-1">
                                <Mail className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                                <h4 className="text-sm font-semibold text-gray-900">IMAP Configuration</h4>
                            </div>
                            <div className="grid grid-cols-3 gap-3">
                                <div className="col-span-2">
                                    <Input
                                        placeholder="imap.example.com"
                                        value={formData.imap.host}
                                        onChange={e => updateImapField('host', e.target.value)}
                                        className="bg-white"
                                        aria-label="IMAP host"
                                    />
                                </div>
                                <div className="col-span-1">
                                    <Input
                                        placeholder="993"
                                        type="number"
                                        value={formData.imap.port}
                                        onChange={e => updateImapField('port', parseInt(e.target.value) || 993)}
                                        className="bg-white"
                                        aria-label="IMAP port"
                                    />
                                </div>
                            </div>
                            <Input
                                placeholder="IMAP Password"
                                type="password"
                                value={formData.imap.password}
                                onChange={e => updateImapField('password', e.target.value)}
                                className="bg-white"
                                aria-label="IMAP password"
                            />
                            <p className="text-xs text-gray-500 pt-1">Required for Unibox reply tracking.</p>
                        </div>

                        {/* Daily Limit */}
                        <div className="flex items-center gap-3 p-3 bg-blue-50/50 rounded-lg border border-blue-100">
                            <Info className="h-4 w-4 text-blue-500" aria-hidden="true" />
                            <div className="flex-1">
                                <label htmlFor="dailyLimit-input" className="text-xs font-semibold text-gray-700 block mb-1">
                                    Daily Sending Limit
                                </label>
                                <Input
                                    id="dailyLimit-input"
                                    type="number"
                                    value={formData.dailyLimit}
                                    onChange={e => updateField('dailyLimit', parseInt(e.target.value) || 50)}
                                    className="h-8 max-w-[100px] bg-white border-blue-200"
                                    aria-label="Daily sending limit"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <DialogFooter className="p-6 bg-gray-50 border-t border-gray-100">
                    <Button
                        variant="outline"
                        onClick={handleClose}
                        className="border-gray-200 hover:bg-white hover:text-gray-900"
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={handleSubmit}
                        disabled={addAccountMutation.isPending || !formData.email}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-200"
                    >
                        {addAccountMutation.isPending ? 'Connecting...' : 'Add Account'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
});

AddAccountDialog.displayName = 'AddAccountDialog';
