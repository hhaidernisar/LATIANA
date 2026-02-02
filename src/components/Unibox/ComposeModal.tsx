import React, { useState, useEffect } from 'react';
import { X, Send, Loader2, Paperclip, Save, Wand2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import 'react-quill/dist/quill.snow.css';
import { sendEmail, createDraft, updateDraft, deleteDraft } from '@/services/gmailService';
import { generateEmailDraft } from '@/services/geminiService';

const ReactQuill = dynamic(() => import('react-quill'), {
    ssr: false,
    loading: () => <div className="h-64 flex items-center justify-center bg-gray-50 text-gray-400">Loading editor...</div>
});

interface UserAccount {
    id: string;
    email: string;
    accessToken: string;
    signature?: string;
}

interface ComposeModalProps {
    isOpen: boolean;
    onClose: () => void;
    accounts: UserAccount[];
    onEmailSent?: (id: string, accountId: string) => void;
    initialData?: {
        id?: string;
        to: string;
        subject: string;
        body: string; // HTML
        accountId?: string;
    } | null;
}

const ComposeModal: React.FC<ComposeModalProps> = ({ isOpen, onClose, accounts, onEmailSent, initialData }) => {
    const [selectedAccountId, setSelectedAccountId] = useState(accounts[0]?.id || '');
    const [to, setTo] = useState('');
    const [subject, setSubject] = useState('');
    const [body, setBody] = useState('');
    const [currentDraftId, setCurrentDraftId] = useState<string | null>(null);

    const [isSending, setIsSending] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // AI Writer State
    const [showAiPrompt, setShowAiPrompt] = useState(false);
    const [aiPrompt, setAiPrompt] = useState('');
    const [isGeneratingAi, setIsGeneratingAi] = useState(false);

    // Initialize from props
    useEffect(() => {
        if (isOpen) {
            if (initialData) {
                setTo(initialData.to || '');
                setSubject(initialData.subject || '');
                setBody(initialData.body || '');
                setCurrentDraftId(initialData.id || null);
                if (initialData.accountId) setSelectedAccountId(initialData.accountId);
            } else {
                // Reset
                setTo('');
                setSubject('');
                setBody('');
                setCurrentDraftId(null);
                if (accounts.length > 0) setSelectedAccountId(accounts[0].id);
            }
        }
    }, [isOpen, initialData, accounts]);

    if (!isOpen) return null;

    const getAccount = () => accounts.find(a => a.id === selectedAccountId);

    // Append signature when account changes (if body is empty/new)
    useEffect(() => {
        const account = getAccount();
        if (account?.signature && !initialData?.id) {
            // Check if body is effectively empty (Quill often has <p><br></p>)
            const isEmpty = !body || body === '<p><br></p>';
            if (isEmpty) {
                setBody(`<br/><br/>${account.signature}`);
            }
        }
    }, [selectedAccountId, initialData]);

    const handleAiGenerate = async () => {
        if (!aiPrompt.trim()) return;
        setIsGeneratingAi(true);
        const result = await generateEmailDraft(aiPrompt, body); // Pass current body as context if any

        // Append or Replace? Let's append with a newline if body exists
        const newBody = body ? `${body}<br/><br/>${result}` : result;
        setBody(newBody);

        setIsGeneratingAi(false);
        setShowAiPrompt(false);
        setAiPrompt('');
    };

    const handleSaveDraft = async () => {
        const account = getAccount();
        if (!account?.accessToken) return;

        setIsSaving(true);
        try {
            if (currentDraftId) {
                // Update
                const result = await updateDraft(account.accessToken, currentDraftId, to, subject, body);
                if (result && result.id) {
                    // Update successful (ID might change or not, Google returns Draft resource)
                    setCurrentDraftId(result.id);
                }
            } else {
                // Create New
                const result = await createDraft(account.accessToken, to, subject, body);
                if (result && result.id) {
                    setCurrentDraftId(result.id);
                }
            }
        } catch (e) {
            console.error("Failed to save draft", e);
            alert("Failed to save draft");
        }
        setIsSaving(false);
    };

    const handleSend = async () => {
        const account = getAccount();
        if (!account?.accessToken) {
            alert("Selected account is not available");
            return;
        }

        setIsSending(true);
        // We use sendEmail directly to ensure it sends. 
        // If we want to use 'sendDraft', we must ensure draft is up to date. 
        // Safer to just sendEmail and delete draft.
        const response = await sendEmail(account.accessToken, to, subject, body);

        if (response && response.id) {
            // Delete the draft if it existed
            if (currentDraftId) {
                await deleteDraft(account.accessToken, currentDraftId).catch(err => console.error("Error deleting draft after send", err));
            }

            if (onEmailSent) {
                onEmailSent(response.id, account.id);
            }
            onClose();
            // Reset form
            setTo('');
            setSubject('');
            setBody('');
            setCurrentDraftId(null);
        } else {
            alert("Failed to send email");
        }
        setIsSending(false);
    };

    return (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 h-[80vh]">

                {/* Header */}
                <div className="flex items-center justify-between px-4 py-3 bg-slate-900 text-white shrink-0">
                    <h3 className="font-bold text-sm">
                        {currentDraftId ? 'Edit Draft' : 'New Message'}
                        {isSaving && <span className="ml-2 text-xs font-normal opacity-70">Saving...</span>}
                    </h3>
                    <button onClick={onClose} className="hover:bg-slate-700 p-1 rounded transition-colors"><X size={16} /></button>
                </div>

                {/* AI Prompt Section */}
                {showAiPrompt && (
                    <div className="mx-4 mt-2 mb-2 p-3 bg-indigo-50 border border-indigo-100 rounded-lg animate-in slide-in-from-top-2">
                        <div className="flex items-center gap-2 mb-2">
                            <Wand2 size={14} className="text-indigo-600" />
                            <span className="text-xs font-bold text-indigo-700 uppercase">AI Writer</span>
                        </div>
                        <div className="flex gap-2">
                            <input
                                type="text"
                                value={aiPrompt}
                                onChange={(e) => setAiPrompt(e.target.value)}
                                className="flex-1 text-sm border border-indigo-200 rounded px-3 py-2 focus:outline-none focus:border-indigo-400"
                                placeholder="E.g., Ask for a meeting next Tuesday to discuss the Q3 roadmap..."
                                onKeyDown={(e) => e.key === 'Enter' && handleAiGenerate()}
                                autoFocus
                            />
                            <button
                                onClick={handleAiGenerate}
                                disabled={isGeneratingAi || !aiPrompt.trim()}
                                className="bg-indigo-600 text-white px-4 py-2 rounded text-sm font-bold hover:bg-indigo-700 disabled:opacity-50 flex items-center gap-2"
                            >
                                {isGeneratingAi ? <Loader2 size={14} className="animate-spin" /> : 'Generate'}
                            </button>
                        </div>
                    </div>
                )}

                {/* Form */}
                <div className="flex flex-col flex-1 overflow-hidden">
                    <div className="p-4 flex flex-col gap-4 h-full overflow-y-auto">

                        {/* From */}
                        <div className="flex items-center gap-3 border-b border-gray-100 pb-2 shrink-0">
                            <span className="text-secondary text-sm font-medium w-12">From:</span>
                            <select
                                value={selectedAccountId}
                                onChange={(e) => setSelectedAccountId(e.target.value)}
                                className="flex-1 text-sm bg-transparent focus:outline-none font-medium text-slate-800"
                            >
                                {accounts.map(acc => (
                                    <option key={acc.id} value={acc.id}>{acc.email}</option>
                                ))}
                            </select>
                        </div>

                        {/* To */}
                        <div className="flex items-center gap-3 border-b border-gray-100 pb-2 shrink-0">
                            <span className="text-secondary text-sm font-medium w-12">To:</span>
                            <input
                                type="email"
                                value={to}
                                onChange={(e) => setTo(e.target.value)}
                                className="flex-1 text-sm focus:outline-none"
                                placeholder="recipient@example.com"
                                autoFocus={!initialData}
                            />
                        </div>

                        {/* Subject */}
                        <div className="flex items-center gap-3 border-b border-gray-100 pb-2 shrink-0">
                            <input
                                type="text"
                                value={subject}
                                onChange={(e) => setSubject(e.target.value)}
                                className="flex-1 text-sm font-bold focus:outline-none placeholder:font-normal"
                                placeholder="Subject"
                            />
                        </div>

                        {/* Body (Quill) */}
                        <div className="flex-1 flex flex-col min-h-[300px]">
                            <ReactQuill
                                theme="snow"
                                value={body}
                                onChange={setBody}
                                className="flex-1 flex flex-col h-full"
                                modules={{
                                    toolbar: [
                                        [{ 'header': [1, 2, false] }],
                                        ['bold', 'italic', 'underline', 'strike', 'blockquote'],
                                        [{ 'list': 'ordered' }, { 'list': 'bullet' }, { 'indent': '-1' }, { 'indent': '+1' }],
                                        ['link'],
                                        ['clean']
                                    ],
                                }}
                            />
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="p-3 border-t border-gray-100 flex justify-between items-center bg-gray-50 shrink-0">
                    <div className="flex gap-2">
                        <button
                            onClick={() => setShowAiPrompt(!showAiPrompt)}
                            className={`p-2 rounded-md flex items-center gap-1 text-xs font-medium transition-colors ${showAiPrompt ? 'bg-indigo-100 text-indigo-700' : 'text-secondary hover:bg-gray-200'}`}
                            title="Write with AI"
                        >
                            <Wand2 size={16} />
                            {showAiPrompt ? 'Close AI' : 'AI Writer'}
                        </button>
                        <button
                            onClick={handleSaveDraft}
                            disabled={isSaving || isSending}
                            className="p-2 text-secondary hover:bg-gray-200 rounded-md flex items-center gap-1 text-xs font-medium"
                            title="Save Draft"
                        >
                            <Save size={16} />
                            Save Draft
                        </button>
                        <button className="p-2 text-secondary hover:bg-gray-200 rounded-md">
                            <Paperclip size={18} />
                        </button>
                    </div>

                    <div className="flex gap-2">
                        <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-secondary hover:text-text">
                            Discard
                        </button>
                        <button
                            onClick={handleSend}
                            disabled={isSending || !to}
                            className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-bold flex items-center gap-2 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                            Send
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ComposeModal;