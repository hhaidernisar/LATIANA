'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Loader2, Save, User } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

interface ContactHeaderProps {
    name: string;
    isSaving: boolean;
    onSave: () => void;
    lastSaved?: Date;
    onBack: () => void;
}

export default function ContactHeader({
    name,
    isSaving,
    onSave,
    lastSaved,
    onBack
}: ContactHeaderProps) {
    return (
        <div className="flex items-center justify-between mb-8 animate-in slide-in-from-top-4 duration-500">
            <div className="flex items-center gap-4">
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={onBack}
                    className="rounded-full hover:bg-gray-100"
                >
                    <ArrowLeft className="h-5 w-5 text-gray-600" />
                </Button>
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-3">
                        {name || 'Untitled Contact'}
                        <Badge variant="outline" className="font-normal text-xs text-gray-500">
                            Contact
                        </Badge>
                    </h1>
                    {lastSaved && (
                        <p className="text-xs text-gray-400 mt-0.5">
                            Last saved {lastSaved.toLocaleTimeString()}
                        </p>
                    )}
                </div>
            </div>

            <div className="flex items-center gap-3">
                <Button
                    onClick={onSave}
                    disabled={isSaving}
                    className="min-w-[140px] shadow-sm hover:shadow transition-all bg-indigo-600 hover:bg-indigo-700 text-white"
                >
                    {isSaving ? (
                        <>
                            <Loader2 className="animate-spin mr-2 h-4 w-4" />
                            Saving...
                        </>
                    ) : (
                        <>
                            <Save className="mr-2 h-4 w-4" />
                            Save Changes
                        </>
                    )}
                </Button>
            </div>
        </div>
    );
}
