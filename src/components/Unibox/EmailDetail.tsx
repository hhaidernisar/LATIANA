import React, { useState, useEffect, useMemo, useRef } from 'react';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { Email, UserAccount, Lead, SentimentType } from '@/types';
import { summarizeEmail, generateSmartReply, analyzeSentiment } from '@/services/geminiService';
import { sendEmail, fetchAttachmentData } from '@/services/gmailService';
import { format } from 'date-fns';
import {
    Wand2, Reply, Trash2, Archive, MoreVertical,
    Loader2, Sparkles, Send, MailOpen, Check,
    Building2, User, Megaphone, DollarSign,
    Smile, Frown, CalendarCheck, Clock, ExternalLink, Globe,
    History, TrendingUp, TrendingDown, Minus, ChevronDown, ChevronUp,
    Paperclip, Download, FileText, PenSquare
} from 'lucide-react';

interface EmailDetailProps {
    email: Email | null;
    allEmails?: Email[];
    onArchive: (id: string) => void;
    onDelete: (id: string) => void;
    accounts?: UserAccount[];
    onEmailSent?: (id: string, accountId: string) => void;
    onUpdateSentiment?: (id: string, sentiment: SentimentType) => void;
    onEditDraft?: (email: Email) => void;
}

const EmailDetail: React.FC<EmailDetailProps> = ({ email, allEmails = [], onArchive, onDelete, accounts = [], onEmailSent, onUpdateSentiment, onEditDraft }) => {
    // State
    const [summary, setSummary] = useState<string | null>(null);
    const [isSummarizing, setIsSummarizing] = useState(false);
    const [sentiment, setSentiment] = useState<SentimentType | null>(null);

    // Reply State
    const [replyText, setReplyText] = useState<string | null>(null);
    const [isGeneratingReply, setIsGeneratingReply] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [sendSuccess, setSendSuccess] = useState(false);

    // Mock CRM Data
    const [leadInfo, setLeadInfo] = useState<Lead | null>(null);

    // Derived History (Sidebar) & Thread (Main View)
    const [history, setHistory] = useState<Email[]>([]);

    const scrollRef = useRef<HTMLDivElement>(null);

    // Calculate Thread Messages (Conversation View)
    const threadMessages = useMemo(() => {
        if (!email) return [];
        // Find all emails in the same thread
        const thread = allEmails.filter(e => e.threadId === email.threadId);
        // Sort Oldest -> Newest for reading flow
        return thread.sort((a, b) => (a.date?.getTime() || 0) - (b.date?.getTime() || 0));
    }, [email, allEmails]);

    // Check if current email is a draft
    const isDraft = email?.labels?.includes('DRAFT');

    // Reset state when email changes
    useEffect(() => {
        setSummary(null);
        setReplyText(null);
        setIsSummarizing(false);
        setIsGeneratingReply(false);
        setIsSending(false);
        setSendSuccess(false);
        setSentiment(null);
        setLeadInfo(null);
        setHistory([]);

        if (email) {
            // 1. Sentiment
            if (email.sentiment) {
                setSentiment(email.sentiment);
            } else {
                analyzeSentiment(email.body).then(result => {
                    setSentiment(result);
                    if (email) {
                        email.sentiment = result;
                        onUpdateSentiment?.(email.id, result);
                    }
                });
            }

            // 2. Mock CRM Data (Dynamic Generation)
            const domain = email.from?.email.split('@')[1] || 'company.com';
            const companyName = domain.split('.')[0].charAt(0).toUpperCase() + domain.split('.')[0].slice(1);

            setLeadInfo({
                email: email.from?.email || '',
                firstName: email.from?.name?.split(' ')[0] || 'Lead',
                company: companyName,
                role: "Contact", // Placeholder
                campaign: "Inbound",
                status: email.sentiment === 'INTERESTED' ? 'Hot Lead' : 'New',
                value: Math.floor(Math.random() * 10000) + 1000 // Dynamic random value
            });

            // 3. Calculate History (Trend) based on Sender
            const leadEmails = allEmails
                .filter(e => e.from?.email === email.from?.email)
                .sort((a, b) => (b.date?.getTime() || 0) - (a.date?.getTime() || 0));
            setHistory(leadEmails);
        }
    }, [email, allEmails]);

    // Scroll to the selected email within the thread when it changes
    useEffect(() => {
        if (email && scrollRef.current) {
            const element = document.getElementById(`msg-${email.id}`);
            if (element) {
                element.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }
    }, [email?.id]);

    const handleSummarize = async () => {
        if (!email) return;
        setIsSummarizing(true);
        // Concatenate all thread messages for full context
        const fullThreadBody = threadMessages.map(msg =>
            `From: ${msg.from?.name || 'Unknown'}\nDate: ${format(msg.date || new Date(), 'PPpp')}\nBody: ${msg.htmlBody?.replace(/<[^>]*>?/gm, '') || msg.body}\n---`
        ).join('\n\n');

        const result = await summarizeEmail(fullThreadBody);
        setSummary(result);
        setIsSummarizing(false);
    };

    const handleSmartReply = async () => {
        if (!email) return;
        setIsGeneratingReply(true);
        setReplyText("");
        // Generate reply based on the selected email context
        const result = await generateSmartReply(email.body);
        setReplyText(result);
        setIsGeneratingReply(false);
    };

    const handleManualReply = () => {
        setReplyText("");
    };

    const handleSendReply = async () => {
        // Reply to the LATEST message in the thread to ensure continuity
        const latestMsg = threadMessages[threadMessages.length - 1];
        if (!latestMsg || !replyText) return;

        setIsSending(true);
        const account = accounts.find(a => a.id === latestMsg.accountId);
        if (!account?.accessToken) {
            alert("Authorization expired or account not found.");
            setIsSending(false);
            return;
        }

        const response = await sendEmail(
            account.accessToken,
            latestMsg.from?.email || '',
            `Re: ${latestMsg.subject.replace('Re: ', '')}`,
            replyText,
            latestMsg.threadId,
            latestMsg.messageId || undefined,
            latestMsg.messageId || undefined // References
        );

        if (response && response.id) {
            if (onEmailSent) {
                onEmailSent(response.id, account.id);
            }
            setSendSuccess(true);
            setTimeout(() => {
                setReplyText(null);
                setSendSuccess(false);
            }, 2000);
        } else {
            alert("Failed to send email.");
        }
        setIsSending(false);
    };

    // Helper to change sentiment manually
    const updateSentiment = (newType: SentimentType) => {
        setSentiment(newType);
        if (email) {
            email.sentiment = newType;
            onUpdateSentiment?.(email.id, newType);
        }
    };

    const getSentimentIcon = (type?: SentimentType) => {
        switch (type) {
            case 'INTERESTED': return <Smile size={14} className="text-green-600" />;
            case 'MEETING_BOOKED': return <CalendarCheck size={14} className="text-purple-600" />;
            case 'NOT_INTERESTED': return <Frown size={14} className="text-red-600" />;
            case 'OUT_OF_OFFICE': return <Clock size={14} className="text-yellow-600" />;
            default: return <Minus size={14} className="text-gray-400" />;
        }
    };

    const getTrend = () => {
        // Simple heuristic for demo
        if (history.length < 2) return null;
        const recent = history.slice(0, 3);
        const interestedCount = recent.filter(e => e.sentiment === 'INTERESTED' || e.sentiment === 'MEETING_BOOKED').length;
        const negativeCount = recent.filter(e => e.sentiment === 'NOT_INTERESTED').length;

        if (interestedCount > 0 && negativeCount === 0) return { icon: <TrendingUp size={16} className="text-green-500" />, text: 'Positive Trend' };
        if (negativeCount > 0) return { icon: <TrendingDown size={16} className="text-red-500" />, text: 'Negative Trend' };
        return { icon: <Minus size={16} className="text-gray-400" />, text: 'Stable' };
    };

    if (!email) {
        return (
            <div className="h-full flex flex-col items-center justify-center bg-surface/30 text-secondary w-full">
                <div className="mb-4 text-gray-200">
                    <MailOpen size={64} strokeWidth={1} />
                </div>
                <p className="text-sm">Select a lead to manage</p>
            </div>
        );
    }

    // Find Sending Account
    const sendingAccount = accounts.find(a => a.id === email.accountId);
    const trend = getTrend();

    return (
        <div className="h-full flex flex-row w-full overflow-hidden bg-background">
            {/* Main Email View */}
            <div className="flex-1 flex flex-col h-full overflow-hidden relative border-r border-border">
                {/* Action Header */}
                <div className="h-14 border-b border-border flex items-center justify-between px-6 bg-surface sticky top-0 z-10 shrink-0">
                    <div className="flex items-center gap-2">
                        <div className="flex bg-muted p-1 rounded-lg border border-border gap-1">
                            <button
                                onClick={() => updateSentiment('INTERESTED')}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${sentiment === 'INTERESTED' ? 'bg-green-100 text-green-700 shadow-sm' : 'hover:bg-surface text-secondary'}`}
                            >
                                <Smile size={14} /> Interested
                            </button>
                            <button
                                onClick={() => updateSentiment('MEETING_BOOKED')}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${sentiment === 'MEETING_BOOKED' ? 'bg-purple-100 text-purple-700 shadow-sm' : 'hover:bg-surface text-secondary'}`}
                            >
                                <CalendarCheck size={14} /> Meeting
                            </button>
                            <button
                                onClick={() => updateSentiment('NOT_INTERESTED')}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${sentiment === 'NOT_INTERESTED' ? 'bg-red-100 text-red-700 shadow-sm' : 'hover:bg-surface text-secondary'}`}
                            >
                                <Frown size={14} /> No
                            </button>
                        </div>
                    </div>

                    <div className="flex items-center gap-1 text-secondary">
                        <button
                            onClick={handleSummarize}
                            className="p-2 hover:bg-primaryLight rounded-lg text-primary transition-colors"
                            title="AI Summary"
                        >
                            <Sparkles size={18} />
                        </button>
                        <div className="w-[1px] h-5 bg-border mx-1"></div>
                        <button onClick={() => onArchive(email.id)} className="p-2 hover:bg-muted rounded-lg transition-colors"><Archive size={18} /></button>
                        <button onClick={() => onDelete(email.id)} className="p-2 hover:bg-red-50 rounded-lg hover:text-red-500 transition-colors"><Trash2 size={18} /></button>
                    </div>
                </div>

                {/* Content Scrollable */}
                <div className="flex-1 overflow-y-auto p-8 bg-background" ref={scrollRef}>
                    <div className="max-w-3xl mx-auto">
                        {/* Header Subject */}
                        <div className="mb-8">
                            <h1 className="text-xl font-bold text-text leading-tight">{email.subject}</h1>
                            <div className="flex items-center gap-2 mt-2">
                                <span className="text-xs font-bold px-2 py-0.5 bg-gray-200 text-gray-600 rounded">Thread ID: {(email.threadId || '').substring(0, 6)}...</span>
                                <span className="text-xs text-secondary">{threadMessages.length} Messages</span>
                            </div>
                        </div>

                        {/* Gemini Summary Card (Contextual) */}
                        {summary && (
                            <div className="mb-8 p-4 rounded-lg bg-gradient-to-r from-indigo-50 to-blue-50 border border-indigo-100 text-indigo-900 text-sm animate-in fade-in slide-in-from-top-4 shadow-sm relative overflow-hidden">
                                <div className="absolute top-0 right-0 p-2 opacity-10"><Sparkles size={48} /></div>
                                <div className="flex items-center gap-2 mb-2 text-indigo-700 font-bold uppercase tracking-wider text-[10px]">
                                    <Sparkles size={12} />
                                    Insight
                                </div>
                                <p className="relative z-10 leading-relaxed">{summary}</p>
                            </div>
                        )}

                        {/* CONVERSATION THREAD VIEW */}
                        <div className="space-y-4 mb-12">
                            {threadMessages.map((msg, index) => {
                                const isSelected = msg.id === email.id;

                                return (
                                    <div
                                        key={msg.id}
                                        id={`msg-${msg.id}`}
                                        className={`
                                        rounded-xl border transition-all duration-300 overflow-hidden
                                        ${isSelected ? 'bg-white border-blue-300 shadow-md ring-1 ring-blue-100' : 'bg-white border-border shadow-sm opacity-90 hover:opacity-100'}
                                    `}
                                    >
                                        {/* Message Header */}
                                        <div className="px-5 py-3 flex justify-between items-start border-b border-gray-50 bg-gray-50/50">
                                            <div className="flex items-center gap-3">
                                                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-white shadow-sm ${msg.from?.email === sendingAccount?.email ? 'bg-blue-500' : 'bg-slate-500'}`}>
                                                    {msg.from?.name?.[0] || '?'}
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-bold text-sm text-slate-800">{msg.from?.name || 'Unknown'}</span>
                                                        <span className="text-xs text-secondary font-normal">&lt;{msg.from?.email || ''}&gt;</span>
                                                    </div>
                                                    <div className="text-xs text-secondary">
                                                        to {(msg.to || []).join(', ').substring(0, 30)}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="text-xs text-secondary font-medium">
                                                {format(msg.date || new Date(), 'MMM d, h:mm a')}
                                            </div>
                                        </div>

                                        {/* Message Body - Safe Isolated Iframe Rendering */}
                                        {msg.htmlBody ? (
                                            <div className="p-4 overflow-hidden w-full bg-white">
                                                <iframe
                                                    title={`Message from ${msg.from?.name || 'Unknown'}`}
                                                    srcDoc={`
                                                        <!DOCTYPE html>
                                                        <html>
                                                        <head>
                                                            <base target="_blank">
                                                            <style>
                                                                body { margin: 0; padding: 20px; font-family: system-ui, -apple-system, sans-serif; word-wrap: break-word; background-color: white; color: #333; }
                                                                img { max-width: 100%; height: auto; }
                                                                a { color: #2563eb; }
                                                                /* Hide scrollbars if possible */
                                                                ::-webkit-scrollbar { width: 0px; background: transparent; }
                                                            </style>
                                                        </head>
                                                        <body>
                                                            ${msg.htmlBody}
                                                            <script>
                                                                // Auto-resize logic
                                                                window.onload = function() {
                                                                    const height = document.body.scrollHeight;
                                                                    window.parent.postMessage({ type: 'resize-iframe', id: 'iframe-${msg.id}', height: height }, '*');
                                                                }
                                                            </script>
                                                        </body>
                                                        </html>
                                                    `}
                                                    className="w-full border-none block bg-white"
                                                    style={{ minHeight: '300px' }}
                                                    sandbox="allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts"
                                                    onLoad={(e) => {
                                                        // Simple fallback resize if script fails or for dynamic content
                                                        const iframe = e.target as HTMLIFrameElement;
                                                        if (iframe.contentWindow) {
                                                            const height = iframe.contentWindow.document.body.scrollHeight;
                                                            iframe.style.height = `${height + 40}px`;
                                                        }
                                                    }}
                                                />
                                            </div>
                                        ) : (
                                            <div className="p-5 prose prose-sm prose-slate max-w-none text-slate-800 whitespace-pre-line leading-relaxed bg-white">
                                                {msg.body}
                                            </div>
                                        )}
                                        {/* Attachments Section */}
                                        {msg.attachments && msg.attachments.length > 0 && (
                                            <div className="px-5 pb-4">
                                                <div className="flex items-center gap-2 mb-2 text-xs font-bold text-gray-500 uppercase tracking-widest">
                                                    <Paperclip size={12} /> Attachments ({msg.attachments.length})
                                                </div>
                                                <div className="flex flex-wrap gap-3">
                                                    {msg.attachments.map(att => (
                                                        <div key={att.id} className="group relative flex items-center gap-3 p-3 bg-white border border-border rounded-lg shadow-sm hover:shadow-md transition-all hover:border-blue-300 w-full sm:w-auto min-w-[200px]">
                                                            <div className="w-10 h-10 bg-slate-100 rounded-lg flex items-center justify-center text-slate-500 group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
                                                                <FileText size={20} />
                                                            </div>
                                                            <div className="flex-1 min-w-0">
                                                                <div className="text-sm font-medium text-slate-700 truncate" title={att.filename}>{att.filename}</div>
                                                                <div className="text-[10px] text-gray-400">
                                                                    {Math.round(att.size / 1024)} KB
                                                                </div>
                                                            </div>
                                                            <button
                                                                onClick={async () => {
                                                                    const account = accounts.find(a => a.id === msg.accountId);
                                                                    if (!account?.accessToken) return alert("Account error");

                                                                    // Use a toast or loader here ideally
                                                                    const blob = await fetchAttachmentData(account.accessToken, msg.messageId || '', att.id);
                                                                    if (blob) {
                                                                        const url = window.URL.createObjectURL(blob);
                                                                        const a = document.createElement('a');
                                                                        a.href = url;
                                                                        a.download = att.filename;
                                                                        document.body.appendChild(a);
                                                                        a.click();
                                                                        window.URL.revokeObjectURL(url);
                                                                        document.body.removeChild(a);
                                                                    } else {
                                                                        alert("Failed to download attachment");
                                                                    }
                                                                }}
                                                                className="p-2 hover:bg-slate-100 rounded-full text-slate-400 hover:text-blue-600 transition-colors"
                                                                title="Download"
                                                            >
                                                                <Download size={16} />
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}

                            {/* Smart Reply Section OR Draft Actions */}
                            <div className="border-t border-border pt-6 pb-20">
                                {isDraft ? (
                                    <div className="flex flex-col items-center justify-center p-8 bg-gray-50 border border-dashed border-gray-300 rounded-xl">
                                        <div className="text-secondary mb-4 font-medium flex items-center gap-2">
                                            <FileText size={20} />
                                            This is a draft message.
                                        </div>
                                        <button
                                            onClick={() => onEditDraft?.(email!)}
                                            className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold shadow-md transition-all transform hover:scale-105"
                                        >
                                            <PenSquare size={18} />
                                            Continue Editing
                                        </button>
                                    </div>
                                ) : (
                                    <>
                                        {(!replyText && !isGeneratingReply) && (
                                            <div className="flex gap-3 mb-6">
                                                <button
                                                    onClick={handleSmartReply}
                                                    className="flex items-center gap-2 px-4 py-2.5 bg-blue-50 hover:bg-blue-100 rounded-lg text-sm font-semibold text-blue-700 transition-colors border border-blue-200 shadow-sm w-full justify-center"
                                                >
                                                    <Wand2 size={16} />
                                                    Generate AI Response
                                                </button>
                                                <button
                                                    onClick={handleManualReply}
                                                    className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-surface rounded-lg text-sm font-semibold text-text transition-colors border border-border shadow-sm w-full justify-center"
                                                >
                                                    <Reply size={16} />
                                                    Manual Reply
                                                </button>
                                            </div>
                                        )}

                                        {(isGeneratingReply || replyText !== null) && (
                                            <div className="border border-border rounded-xl bg-white shadow-xl overflow-hidden ring-1 ring-black/5 animate-in slide-in-from-bottom-2 fade-in">
                                                <div className="bg-surface px-4 py-2 border-b border-border flex items-center justify-between">
                                                    <div className="flex items-center gap-2 text-xs text-secondary">
                                                        <span>Sending as:</span>
                                                        <span className="font-bold text-text">{sendingAccount?.email}</span>
                                                    </div>
                                                    <button onClick={() => setReplyText(null)} className="text-xs text-secondary hover:text-red-500 font-medium">Discard</button>
                                                </div>

                                                {isGeneratingReply ? (
                                                    <div className="flex flex-col items-center justify-center py-12 gap-3">
                                                        <Loader2 size={24} className="animate-spin text-primary" />
                                                        <span className="text-sm text-secondary font-medium">Drafting response based on full thread context...</span>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <div className="bg-white">
                                                            <ReactQuill
                                                                theme="snow"
                                                                value={replyText || ''}
                                                                onChange={setReplyText}
                                                                className="h-64 mb-12"
                                                                modules={{
                                                                    toolbar: [
                                                                        [{ 'header': [1, 2, false] }],
                                                                        ['bold', 'italic', 'underline', 'strike', 'blockquote'],
                                                                        [{ 'list': 'ordered' }, { 'list': 'bullet' }],
                                                                        ['link', 'clean']
                                                                    ],
                                                                }}
                                                            />
                                                        </div>

                                                        <div className="flex justify-between items-center p-3 bg-gray-50 border-t border-border">
                                                            <div className="flex gap-2">
                                                                <button className="p-2 text-secondary hover:bg-gray-200 rounded" title="AI Refine"><Wand2 size={16} /></button>
                                                            </div>
                                                            <button
                                                                onClick={handleSendReply}
                                                                disabled={isSending || sendSuccess}
                                                                className={`
                                                    px-6 py-2 rounded-lg text-sm font-bold flex items-center gap-2 shadow-md 
                                                    transition-all transform active:scale-95
                                                    ${sendSuccess ? 'bg-green-600 text-white' : 'bg-blue-600 hover:bg-blue-700 text-white'}
                                                    ${isSending ? 'opacity-70 cursor-not-allowed' : ''}
                                                `}
                                                            >
                                                                {isSending ? <Loader2 size={16} className="animate-spin" /> : sendSuccess ? <Check size={16} /> : <Send size={16} />}
                                                                {isSending ? 'Sending...' : sendSuccess ? 'Sent' : 'Send Reply'}
                                                            </button>
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>


            {/* Lead Context Sidebar (Instantly Style) */}
            <div className="w-80 bg-surface/50 border-l border-border h-full flex-shrink-0 flex flex-col overflow-y-auto">
                <div className="p-4 border-b border-border bg-white sticky top-0">
                    <h2 className="font-bold text-text text-xs uppercase tracking-widest flex items-center gap-2">
                        <User size={14} className="text-primary" />
                        Lead Profile
                    </h2>
                </div>

                {
                    leadInfo && (
                        <div className="p-5 space-y-6">
                            {/* Main Info */}
                            <div className="text-center">
                                <div className="w-16 h-16 mx-auto bg-slate-200 rounded-full flex items-center justify-center text-xl font-bold text-slate-500 mb-3 border-2 border-white shadow-sm">
                                    {leadInfo.firstName[0]}
                                </div>
                                <h3 className="text-lg font-bold text-text">{leadInfo.firstName} {leadInfo.firstName === 'Lead' ? '' : 'Doe'}</h3>
                                <p className="text-sm text-secondary mb-1">{leadInfo.role}</p>
                                <p className="text-sm font-semibold text-primary flex items-center justify-center gap-1">
                                    <Building2 size={14} /> {leadInfo.company}
                                </p>

                                <div className="flex justify-center gap-2 mt-4">
                                    <button className="p-1.5 border border-border bg-white rounded hover:bg-gray-50 text-secondary"><Globe size={14} /></button>
                                    <button className="p-1.5 border border-border bg-white rounded hover:bg-gray-50 text-secondary"><ExternalLink size={14} /></button>
                                </div>
                            </div>

                            {/* Key Metrics */}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="bg-white p-3 rounded-lg border border-border shadow-sm">
                                    <div className="text-[10px] text-secondary font-bold uppercase mb-1">Value</div>
                                    <div className="text-sm font-bold text-green-600">${leadInfo.value.toLocaleString()}</div>
                                </div>
                                <div className="bg-white p-3 rounded-lg border border-border shadow-sm">
                                    <div className="text-[10px] text-secondary font-bold uppercase mb-1">Status</div>
                                    <div className="text-sm font-bold text-text">{leadInfo.status}</div>
                                </div>
                            </div>

                            {/* AI Analysis */}
                            <div>
                                <div className="text-[10px] text-secondary font-bold uppercase mb-2">Sentiment Analysis</div>
                                <div className={`p-3 rounded-lg border flex items-center justify-between gap-3 ${sentiment === 'INTERESTED' ? 'bg-green-50 border-green-200 text-green-800' :
                                    sentiment === 'NOT_INTERESTED' ? 'bg-red-50 border-red-200 text-red-800' : 'bg-white border-border text-text'
                                    }`}>
                                    <div className="flex items-center gap-2">
                                        {getSentimentIcon(sentiment || 'NEUTRAL')}
                                        <span className="text-xs font-bold">
                                            {sentiment ? sentiment.replace(/_/g, ' ') : 'Analyzing...'}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Engagement History (Timeline) */}
                            <div>
                                <div className="flex items-center justify-between mb-3">
                                    <div className="text-[10px] text-secondary font-bold uppercase flex items-center gap-1">
                                        <History size={12} /> Engagement History
                                    </div>
                                    {trend && (
                                        <div className="flex items-center gap-1 text-[10px] font-medium bg-surface px-1.5 py-0.5 rounded border border-border">
                                            {trend.icon}
                                            <span className="text-secondary">{trend.text}</span>
                                        </div>
                                    )}
                                </div>

                                <div className="space-y-0 relative pl-2">
                                    {/* Timeline Vertical Line */}
                                    <div className="absolute left-[6px] top-2 bottom-2 w-[1px] bg-border z-0"></div>

                                    {history.length > 0 ? history.map((h, i) => (
                                        <div key={h.id} className="relative z-10 flex gap-3 pb-4 last:pb-0 group cursor-default">
                                            <div className="mt-1 w-2.5 h-2.5 rounded-full border-2 border-white ring-1 ring-border bg-gray-100 group-hover:bg-blue-500 transition-colors flex-shrink-0"></div>
                                            <div className="flex-1">
                                                <div className="flex justify-between items-start">
                                                    <span className="text-xs font-semibold text-slate-700 truncate max-w-[120px]" title={h.subject}>
                                                        {h.subject || '(No Subject)'}
                                                    </span>
                                                    <span className="text-[9px] text-gray-400 font-mono">
                                                        {format(h.date || new Date(), 'MMM d')}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-1 mt-1">
                                                    {getSentimentIcon(h.sentiment)}
                                                    <span className="text-[10px] text-secondary capitalize">
                                                        {h.sentiment ? h.sentiment.toLowerCase().replace(/_/g, ' ') : 'Neutral'}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    )) : (
                                        <div className="text-xs text-secondary pl-4 italic">No previous history</div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
            </div>
        </div >
    );
};

export default EmailDetail;