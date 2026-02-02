'use client';

import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Search, Download, Trash2, Ban, Shield, Sparkles, Loader2, Filter, Settings, Plus, LayoutGrid
} from 'lucide-react';
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';

interface ContactActionsProps {
    searchQuery: string;
    setSearchQuery: (val: string) => void;
    selectedCount: number;
    totalCount: number;
    isVerifying: boolean;
    onVerify: () => void;
    onExport: () => void;
    onDelete: () => void;
    onBlock: () => void;
    onAdd: () => void;
    onDeleteInvalid: () => void;
}

export default function ContactActions({
    searchQuery,
    setSearchQuery,
    selectedCount,
    totalCount,
    isVerifying,
    onVerify,
    onExport,
    onDelete,
    onBlock,
    onAdd,
    onDeleteInvalid
}: ContactActionsProps) {
    return (
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4 animate-in fade-in slide-in-from-bottom-2">

            {/* Search */}
            <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by email, name or company..."
                    className="pl-9 bg-gray-50 border-gray-200 focus:bg-white transition-all"
                />
            </div>

            {/* Actions Group */}
            <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto">

                {/* Selection Aware Actions */}
                {selectedCount > 0 ? (
                    <div className="flex items-center gap-2 animate-in zoom-in-50 duration-200">
                        <div className="flex items-center px-3 py-1.5 bg-indigo-50 text-indigo-700 rounded-md text-sm font-medium border border-indigo-100">
                            {selectedCount} selected
                        </div>
                        <Button variant="outline" size="sm" onClick={onVerify} disabled={isVerifying} className="text-gray-700 hover:text-indigo-600">
                            {isVerifying ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Shield className="h-4 w-4 mr-2" />}
                            Verify
                        </Button>
                        <Button variant="outline" size="sm" onClick={onBlock} className="text-gray-700 hover:text-red-600">
                            <Ban className="h-4 w-4 mr-2" />
                            Block
                        </Button>
                        <Button variant="destructive" size="sm" onClick={onDelete}>
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete
                        </Button>
                    </div>
                ) : (
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={onAdd}>
                            <Plus className="h-4 w-4 mr-2" />
                            Add Contacts
                        </Button>
                        <Button variant="outline" size="sm" onClick={onVerify} disabled={isVerifying || totalCount === 0}>
                            {isVerifying ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Shield className="h-4 w-4 mr-2" />}
                            Verify List
                        </Button>
                    </div>
                )}

                <div className="h-6 w-px bg-gray-200 mx-1 hidden sm:block" />

                {/* General Actions */}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="hover:bg-gray-100">
                            <Settings className="h-4 w-4 text-gray-600" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={onExport}>
                            <Download className="h-4 w-4 mr-2" />
                            Export CSV
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={onDeleteInvalid} className="text-red-600">
                            <Trash2 className="h-4 w-4 mr-2" />
                            Delete Invalid
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </div>
    );
}
