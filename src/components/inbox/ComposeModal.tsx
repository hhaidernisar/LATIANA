'use client';

import { useState, useEffect } from 'react';
import { X, Paperclip, Send, Minimize2, Maximize2 } from 'lucide-react';
import { useSession } from 'next-auth/react';

interface EmailAccount {
    id: string;
    email: string;
}

interface ComposeModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialData?: {
        accountId?: string;
        to?: string;
        subject?: string;
        body?: string;
        inReplyTo?: string;
        references?: string;
    };
}

export default function ComposeModal({ isOpen, onClose, initialData }: ComposeModalProps) {
    const { data: session } = useSession();
    const user = session?.user;
    const [accounts, setAccounts] = useState<EmailAccount[]>([]);
    const [selectedAccount, setSelectedAccount] = useState('');
    const [to, setTo] = useState('');
    const [subject, setSubject] = useState('');
    const [body, setBody] = useState('');
    const [sending, setSending] = useState(false);
    const [minimized, setMinimized] = useState(false);

    // Fetch connected accounts
    useEffect(() => {
        if (isOpen) {
            const fetchAccounts = async () => {
                try {
                    const response = await fetch('/api/email-accounts/list');
                    const data = await response.json();
                    if (data.accounts) {
                        setAccounts(data.accounts);
                        // If we have initial account ID, try to select it, otherwise default to first
                        if (initialData?.accountId) {
                            const accountExists = data.accounts.find((a: any) => a.id === initialData.accountId);
                            if (accountExists) {
                                setSelectedAccount(initialData.accountId);
                            } else if (data.accounts.length > 0) {
                                setSelectedAccount(data.accounts[0].id);
                            }
                        } else if (data.accounts.length > 0) {
                            setSelectedAccount(data.accounts[0].id);
                        }
                    }
                } catch (error) {
                    console.error('Error fetching accounts:', error);
                }
            };
            fetchAccounts();

            // Set initial values
            if (initialData) {
                setTo(initialData.to || '');
                setSubject(initialData.subject || '');
                setBody(initialData.body || '');
            } else {
                setTo('');
                setSubject('');
                setBody('');
                // Account selection is handled after fetch or reset
            }
        }
    }, [isOpen, user, initialData]);

    const handleSend = async () => {
        if (!selectedAccount || !to || !subject || !body) return;

        setSending(true);
        try {
            const response = await fetch('/api/unified-inbox/send', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    accountId: selectedAccount,
                    to,
                    subject,
                    body,
                    inReplyTo: initialData?.inReplyTo,
                    references: initialData?.references
                })
            });

            if (response.ok) {
                onClose();
                setTo('');
                setSubject('');
                setBody('');
            } else {
                console.error('Failed to send email');
            }
        } catch (error) {
            console.error('Error sending email:', error);
        } finally {
            setSending(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className={`fixed right-0 md:right-10 bottom-0 md:w-[500px] w-full bg-white md:rounded-t-lg shadow-2xl border border-gray-200 z-50 flex flex-col transition-all duration-300 ${minimized ? 'h-12' : 'h-full md:h-[600px] top-0 md:top-auto'}`}>
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-gray-900 text-white md:rounded-t-lg cursor-pointer" onClick={() => setMinimized(!minimized)}>
                <h3 className="font-medium text-sm">{initialData?.inReplyTo ? 'Reply' : 'New Message'}</h3>
                <div className="flex items-center gap-2">
                    <button onClick={(e) => { e.stopPropagation(); setMinimized(!minimized); }} className="hover:bg-gray-800 p-1 rounded hidden md:block">
                        {minimized ? <Maximize2 className="w-4 h-4" /> : <Minimize2 className="w-4 h-4" />}
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); onClose(); }} className="hover:bg-gray-800 p-1 rounded">
                        <X className="w-4 h-4" />
                    </button>
                </div>
            </div>

            {!minimized && (
                <div className="flex-1 flex flex-col">
                    {/* Fields */}
                    <div className="px-4 py-2 border-b border-gray-100">
                        <select
                            value={selectedAccount}
                            onChange={(e) => setSelectedAccount(e.target.value)}
                            className="w-full text-sm outline-none bg-transparent py-1 text-gray-600"
                            disabled={!!initialData?.accountId} // Lock account if replying
                        >
                            <option value="" disabled>Select account</option>
                            {accounts.map(acc => (
                                <option key={acc.id} value={acc.id}>From: {acc.email}</option>
                            ))}
                        </select>
                    </div>
                    <div className="px-4 py-2 border-b border-gray-100">
                        <input
                            type="text"
                            placeholder="To"
                            value={to}
                            onChange={(e) => setTo(e.target.value)}
                            className="w-full text-sm outline-none placeholder-gray-400"
                            disabled={!!initialData?.to} // Lock recipient if replying (optional, often better to allow editing)
                        />
                    </div>
                    <div className="px-4 py-2 border-b border-gray-100">
                        <input
                            type="text"
                            placeholder="Subject"
                            value={subject}
                            onChange={(e) => setSubject(e.target.value)}
                            className="w-full text-sm outline-none placeholder-gray-400"
                        />
                    </div>

                    {/* Body */}
                    <textarea
                        className="flex-1 p-4 outline-none resize-none text-sm text-gray-800"
                        placeholder="Type your message..."
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                    />

                    {/* Footer */}
                    <div className="p-3 border-t border-gray-100 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <button
                                onClick={handleSend}
                                disabled={sending}
                                className="bg-blue-600 text-white px-5 py-2 rounded-full text-sm font-medium hover:bg-blue-700 transition-colors flex items-center gap-2 disabled:opacity-50"
                            >
                                {sending ? 'Sending...' : 'Send'}
                                {!sending && <Send className="w-3.5 h-3.5" />}
                            </button>
                            <button className="text-gray-400 hover:bg-gray-100 p-2 rounded-full transition-colors">
                                <Paperclip className="w-5 h-5" />
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
