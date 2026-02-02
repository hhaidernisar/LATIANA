'use client';

import { Archive, Trash2, AlertOctagon, Star, Tag, MoreVertical, RefreshCw, Inbox } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';

interface InboxActionBarProps {
    selectedCount: number;
    totalCount: number;
    onSelectAll: () => void;
    onSelectNone: () => void;
    onArchive: () => void;
    onDelete: () => void;
    onSpam: () => void;
    onStar: () => void;
    onRefresh: () => void;
    isLoading?: boolean;
}

export default function InboxActionBar({
    selectedCount,
    totalCount,
    onSelectAll,
    onSelectNone,
    onArchive,
    onDelete,
    onSpam,
    onStar,
    onRefresh,
    isLoading = false
}: InboxActionBarProps) {
    const [showMore, setShowMore] = useState(false);
    const checkboxRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (checkboxRef.current) {
            checkboxRef.current.indeterminate = selectedCount > 0 && selectedCount < totalCount;
        }
    }, [selectedCount, totalCount]);

    return (
        <div className="bg-white border-b border-gray-200 px-4 py-2.5">
            <div className="flex items-center gap-2">
                {/* Selection Checkbox */}
                <div className="flex items-center gap-3 pr-3 border-r border-gray-200">
                    <div className="relative group">
                        <input
                            type="checkbox"
                            ref={checkboxRef}
                            checked={selectedCount > 0 && selectedCount === totalCount}
                            onChange={(e) => e.target.checked ? onSelectAll() : onSelectNone()}
                            className="w-4 h-4 rounded border-gray-300 text-orange-600 focus:ring-2 focus:ring-orange-500 cursor-pointer"
                        />
                    </div>

                    {selectedCount > 0 && (
                        <span className="text-sm font-medium text-gray-700">
                            {selectedCount} selected
                        </span>
                    )}
                </div>

                {/* Action Buttons - Only show when emails are selected */}
                {selectedCount > 0 ? (
                    <div className="flex items-center gap-1">
                        <button
                            onClick={onArchive}
                            disabled={isLoading}
                            className="p-2.5 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                            title="Archive (e)"
                        >
                            <Archive className="w-4.5 h-4.5 text-gray-600 group-hover:text-orange-600" />
                        </button>

                        <button
                            onClick={onSpam}
                            disabled={isLoading}
                            className="p-2.5 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                            title="Report spam (!)"
                        >
                            <AlertOctagon className="w-4.5 h-4.5 text-gray-600 group-hover:text-orange-600" />
                        </button>

                        <button
                            onClick={onDelete}
                            disabled={isLoading}
                            className="p-2.5 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                            title="Delete (Del)"
                        >
                            <Trash2 className="w-4.5 h-4.5 text-gray-600 group-hover:text-red-600" />
                        </button>

                        <div className="w-px h-6 bg-gray-200 mx-1" />

                        <button
                            onClick={onStar}
                            disabled={isLoading}
                            className="p-2.5 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                            title="Star"
                        >
                            <Star className="w-4.5 h-4.5 text-gray-600 group-hover:text-yellow-500" />
                        </button>

                        <button
                            disabled={isLoading}
                            className="p-2.5 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
                            title="Label"
                        >
                            <Tag className="w-4.5 h-4.5 text-gray-600 group-hover:text-purple-600" />
                        </button>

                        <div className="relative">
                            <button
                                onClick={() => setShowMore(!showMore)}
                                disabled={isLoading}
                                className="p-2.5 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                title="More actions"
                            >
                                <MoreVertical className="w-4.5 h-4.5 text-gray-600" />
                            </button>

                            {showMore && (
                                <div className="absolute top-full left-0 mt-1 w-48 bg-white border border-gray-200 rounded-lg shadow-lg z-10">
                                    <button className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 first:rounded-t-lg">
                                        Mark as read
                                    </button>
                                    <button className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50">
                                        Mark as unread
                                    </button>
                                    <button className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 last:rounded-b-lg">
                                        Move to folder
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                ) : (
                    // Refresh button when nothing selected
                    <button
                        onClick={onRefresh}
                        disabled={isLoading}
                        className="p-2.5 hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Refresh"
                    >
                        <RefreshCw className={`w-4.5 h-4.5 text-gray-600 ${isLoading ? 'animate-spin' : ''}`} />
                    </button>
                )}

                {/* Loading indicator */}
                {isLoading && (
                    <div className="flex items-center gap-2 ml-auto">
                        <div className="w-4 h-4 border-2 border-orange-600 border-t-transparent rounded-full animate-spin" />
                        <span className="text-sm text-gray-500">Processing...</span>
                    </div>
                )}
            </div>
        </div>
    );
}
