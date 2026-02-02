import React, { useState, useEffect } from 'react';
import { Reply, Forward, Smile } from 'lucide-react';

interface ThreadMessageBodyProps {
    htmlContent: string;
    onReply?: () => void;
    onForward?: () => void;
}

export const ThreadMessageBody: React.FC<ThreadMessageBodyProps> = ({ htmlContent, onReply, onForward }) => {
    const [mainContent, setMainContent] = useState<string>('');
    const [trimmedContent, setTrimmedContent] = useState<string>('');
    const [isTrimmedVisible, setIsTrimmedVisible] = useState(false);

    useEffect(() => {
        // Simple heuristic to split content
        // 1. Check for standard gmail quote class
        const gmailQuoteDivIndex = htmlContent.indexOf('<div class="gmail_quote"');

        // 2. Check for "On ... wrote:" pattern
        const onWroteRegex = /On\s+.+?,\s+.+?\s+wrote:/;
        const onWroteMatch = htmlContent.match(onWroteRegex);

        // 3. Check for technical bounce headers (Message Hops, Original Message Headers)
        // These are often found in bounce messages and occupy a lot of space
        const hopsIndex = htmlContent.indexOf('Message Hops');
        const headersIndex = htmlContent.indexOf('Original Message Headers');

        let splitIndex = -1;

        // Priority 1: Technical Headers (Highest priority to hide garbage)
        if (hopsIndex !== -1 || headersIndex !== -1) {
            const targetIndex = hopsIndex !== -1 ? hopsIndex : headersIndex;
            // Try to find the container (usually a table row or header)
            // We look back a bit to find a tag start
            const lastTag = htmlContent.lastIndexOf('<', targetIndex);
            if (lastTag !== -1 && (targetIndex - lastTag) < 20) {
                splitIndex = lastTag;
            } else {
                splitIndex = targetIndex;
            }
        }
        // Priority 2: Standard Quotes
        else if (gmailQuoteDivIndex !== -1) {
            splitIndex = gmailQuoteDivIndex;
        }
        // Priority 3: Text Pattern
        else if (onWroteMatch && onWroteMatch.index !== undefined) {
            splitIndex = onWroteMatch.index;
            const lastBlockquote = htmlContent.lastIndexOf('<blockquote', splitIndex);
            if (lastBlockquote !== -1 && htmlContent.substring(lastBlockquote, splitIndex).indexOf('</div>') === -1) {
                splitIndex = lastBlockquote;
            }
        }

        if (splitIndex !== -1 && splitIndex > 0) {
            setMainContent(htmlContent.substring(0, splitIndex));
            setTrimmedContent(htmlContent.substring(splitIndex));
        } else {
            setMainContent(htmlContent);
            setTrimmedContent('');
        }
    }, [htmlContent]);

    return (
        <div className="text-sm text-gray-800">
            <div
                className="prose max-w-none mb-2"
                dangerouslySetInnerHTML={{ __html: mainContent }}
            />

            {trimmedContent && (
                <div className="mt-2">
                    {!isTrimmedVisible ? (
                        <button
                            onClick={() => setIsTrimmedVisible(true)}
                            className="flex items-center justify-center w-8 h-6 bg-gray-100 hover:bg-gray-200 border border-gray-200 rounded text-gray-500 hover:text-gray-700 transition-colors"
                            title="Show trimmed content"
                        >
                            <span className="font-bold mb-2">...</span>
                        </button>
                    ) : (
                        <div
                            className="prose max-w-none mt-4 pt-4 border-t border-gray-100 text-gray-500"
                            dangerouslySetInnerHTML={{ __html: trimmedContent }}
                        />
                    )}
                </div>
            )}

            {/* Action Buttons */}
            <div className="flex items-center gap-3 mt-8 mb-2">
                <button
                    onClick={onReply}
                    className="flex items-center gap-2 px-6 py-2 border border-gray-300 rounded-full hover:bg-gray-50 text-gray-700 font-medium text-sm transition-colors"
                >
                    <Reply className="w-4 h-4" />
                    Reply
                </button>
                <button
                    onClick={onForward}
                    className="flex items-center gap-2 px-6 py-2 border border-gray-300 rounded-full hover:bg-gray-50 text-gray-700 font-medium text-sm transition-colors"
                >
                    <Forward className="w-4 h-4" />
                    Forward
                </button>
                <button
                    className="p-2 border border-gray-300 rounded-full hover:bg-gray-50 text-gray-500 hover:text-gray-700 transition-colors"
                >
                    <Smile className="w-5 h-5" />
                </button>
            </div>
        </div>
    );
};
