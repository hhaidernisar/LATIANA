import React, { useState } from 'react';
import Image from 'next/image';
import {
    MoreVertical, Paperclip, Send, Trash2, type LucideIcon,
    Bold, Italic, Underline, Link as LinkIcon, Image as ImageIcon,
    Smile, CornerUpLeft, User, ExternalLink, ChevronDown, Type
} from 'lucide-react';

interface InboxReplyBoxProps {
    senderEmail: string;
    recipientEmail: string;
    recipientName?: string;
    senderAvatar?: string;
    onSend: (body: string) => void;
    onDiscard: () => void;
    isSending?: boolean;
}

import { useSocket } from '@/providers/SocketProvider';

export default function InboxReplyBox({
    senderEmail,
    recipientEmail,
    recipientName = '',
    senderAvatar,
    onSend,
    onDiscard,
    isSending = false
}: InboxReplyBoxProps) {
    const [body, setBody] = useState('');
    const [isFocused, setIsFocused] = useState(false);
    const { socket } = useSocket();

    // Typing indicator logic
    React.useEffect(() => {
        if (!socket || !isFocused) return;

        const timeout = setTimeout(() => {
            // Stop typing after 2s of inactivity
            socket.emit('typing:stop', { recipientEmail }); // Need context of thread?
        }, 2000);

        // Emit 'typing:start'
        // For simplicity, let's just emit 'typing' with a boolean or status
        // We probably need the workspaceId or threadId. 
        // Ideally we shouldn't emit based on just email. 
        // Let's assume we emit to the room we are in? But we are only joined to global workspace room.

        // Ideally: socket.emit('typing', { threadId: ???, isTyping: true });
        // We don't have threadId passed here in props!
        // We should add threadId to props.

        return () => clearTimeout(timeout);
    }, [body, isFocused]);

    return (
        <div className="flex gap-4 items-start mt-6 group animate-in fade-in duration-200">
            {/* Sender Avatar */}
            <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center flex-shrink-0 overflow-hidden border border-orange-200">
                {senderAvatar ? (
                    <Image src={senderAvatar} alt={senderEmail} width={40} height={40} className="w-full h-full object-cover" />
                ) : (
                    <span className="text-orange-700 font-medium text-lg">
                        {senderEmail[0].toUpperCase()}
                    </span>
                )}
            </div>

            {/* Reply Card */}
            <div className={`flex-1 bg-white rounded-xl shadow-sm border transition-all duration-200 ${isFocused ? 'shadow-md border-gray-300' : 'border-gray-200'
                }`}>
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100/50">
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                        <CornerUpLeft className="w-4 h-4 text-gray-400" />
                        <span className="text-gray-900 border border-gray-200 rounded px-2 py-0.5 bg-gray-50 flex items-center gap-2 cursor-pointer hover:bg-gray-100 transition-colors">
                            <span className="text-gray-500 font-normal">To:</span> {recipientName || recipientEmail}
                            <span className="text-gray-400 text-xs hidden group-hover:inline">&lt;{recipientEmail}&gt;</span>
                        </span>
                    </div>
                    {/* Explicit Sender Display */}
                    <div className="text-xs text-gray-500 flex items-center gap-1">
                        How it will appear: <span className="font-medium text-gray-700">{senderEmail}</span>
                    </div>
                    <button className="text-gray-400 hover:text-gray-600 p-1 rounded hover:bg-gray-100">
                        <ExternalLink className="w-4 h-4" />
                    </button>
                </div>

                {/* Text Area */}
                <div className="relative">
                    <textarea
                        className="w-full min-h-[160px] p-4 text-sm text-gray-800 outline-none resize-y"
                        placeholder=""
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        onFocus={() => setIsFocused(true)}
                        onBlur={() => setIsFocused(false)}
                    />

                    {/* Ellipsis / Quote Indicator */}
                    <button className="absolute bottom-2 left-4 w-6 h-4 bg-gray-100 hover:bg-gray-200 rounded flex items-center justify-center cursor-pointer" title="Show trimmed content">
                        <span className="text-gray-500 text-xs font-bold leading-none mb-1">...</span>
                    </button>
                </div>

                {/* Footer Toolbar */}
                <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100">
                    <div className="flex items-center gap-4">
                        {/* Send Button Group */}
                        <div className="flex items-center rounded-full overflow-hidden shadow-sm">
                            <button
                                onClick={() => onSend(body)}
                                disabled={isSending || !body.trim()}
                                className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed h-9 flex items-center"
                            >
                                {isSending ? 'Sending...' : 'Send'}
                            </button>
                            <div className="w-[1px] h-9 bg-blue-700"></div>
                            <button className="bg-blue-600 hover:bg-blue-700 text-white px-2 h-9 flex items-center justify-center">
                                <ChevronDown className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Formatting Tools */}
                        <div className="flex items-center gap-1 text-gray-500">
                            <ToolButton icon={Type} title="Formatting options" />
                            <ToolButton icon={Paperclip} title="Attach files" />
                            <ToolButton icon={LinkIcon} title="Insert link" />
                            <ToolButton icon={Smile} title="Insert emoji" />
                            <ToolButton icon={ImageIcon} title="Insert photo" />
                            <div className="w-[1px] h-5 bg-gray-200 mx-1"></div>
                            <button className="p-2 hover:bg-gray-100 rounded text-gray-500">
                                <MoreVertical className="w-4 h-4" />
                            </button>
                        </div>
                    </div>

                    {/* Trash */}
                    <button
                        onClick={onDiscard}
                        className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded transition-colors"
                        title="Discard draft"
                    >
                        <Trash2 className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </div>
    );
}

function ToolButton({ icon: Icon, title }: { icon: LucideIcon, title: string }) {
    return (
        <button className="p-2 hover:bg-gray-100 rounded text-gray-500 hover:text-gray-700 transition-colors" title={title}>
            <Icon className="w-4.5 h-4.5" />
        </button>
    );
}
