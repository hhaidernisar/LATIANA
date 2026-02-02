import React, { useState, useEffect } from 'react';
import { X, Save, Check } from 'lucide-react';
import { EmailAccount } from '@/types';

interface SignatureSettingsProps {
    isOpen: boolean;
    onClose: () => void;
    accounts: EmailAccount[];
    onUpdateAccount: (account: EmailAccount) => void;
}

const SignatureSettings: React.FC<SignatureSettingsProps> = ({ isOpen, onClose, accounts, onUpdateAccount }) => {
    const [selectedAccountId, setSelectedAccountId] = useState(accounts[0]?.id || '');
    const [signature, setSignature] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (isOpen && accounts.length > 0 && !selectedAccountId) {
            setSelectedAccountId(accounts[0].id);
        }
    }, [isOpen, accounts]);

    useEffect(() => {
        const account = accounts.find(a => a.id === selectedAccountId);
        if (account) {
            setSignature(account.signature || '');
        }
    }, [selectedAccountId, accounts]);

    if (!isOpen) return null;

    const handleSave = async () => {
        const account = accounts.find(a => a.id === selectedAccountId);
        if (!account) return;

        setIsSaving(true);
        // Simulate a small delay or just update
        await onUpdateAccount({
            ...account,
            signature: signature
        });
        setIsSaving(false);
    };

    return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">

                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white shrink-0">
                    <h3 className="font-bold text-lg">Email Signatures</h3>
                    <button onClick={onClose} className="hover:bg-slate-700 p-1 rounded transition-colors"><X size={20} /></button>
                </div>

                {/* Body */}
                <div className="p-6 flex flex-col gap-6">

                    {/* Account Selector */}
                    <div className="flex flex-col gap-2">
                        <label className="text-sm font-semibold text-slate-700">Select Account</label>
                        <select
                            value={selectedAccountId}
                            onChange={(e) => setSelectedAccountId(e.target.value)}
                            className="w-full p-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        >
                            {accounts.map(acc => (
                                <option key={acc.id} value={acc.id}>{acc.email}</option>
                            ))}
                        </select>
                    </div>

                    {/* Signature Editor */}
                    <div className="flex flex-col gap-2 flex-1">
                        <label className="text-sm font-semibold text-slate-700">Signature (HTML supported)</label>
                        <textarea
                            value={signature}
                            onChange={(e) => setSignature(e.target.value)}
                            className="w-full h-48 p-3 border border-slate-300 rounded-md font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                            placeholder="<div>Best regards,<br><strong>Name</strong></div>"
                        />
                        <p className="text-xs text-slate-500">You can use simple HTML tags for styling.</p>
                    </div>

                    {/* Footer / Actions */}
                    <div className="flex justify-end gap-3 pt-2">
                        <button onClick={onClose} className="px-4 py-2 text-slate-600 font-medium hover:bg-slate-100 rounded-md">
                            Close
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={isSaving}
                            className="px-6 py-2 bg-indigo-600 text-white font-bold rounded-md hover:bg-indigo-700 flex items-center gap-2 disabled:opacity-50"
                        >
                            {isSaving ? 'Saving...' : <><Save size={16} /> Save Signature</>}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SignatureSettings;
