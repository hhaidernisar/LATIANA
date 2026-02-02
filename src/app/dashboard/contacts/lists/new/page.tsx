'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
    ArrowLeft,
    Target,
    FolderOpen,
    Infinity,
    Send,
    Pencil,
    ArrowRight,
    Sparkles,
    AlertCircle,
    HelpCircle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { useSession } from 'next-auth/react';

export default function CreateListPage() {
    const router = useRouter();
    const { data: session } = useSession();
    const user = session?.user;
    const [listName, setListName] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleCreateList = async () => {
        if (!listName.trim()) {
            setError('Please enter a list name');
            return;
        }

        setLoading(true);
        setError('');

        try {
            const response = await fetch('/api/contact-lists', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ name: listName }),
            });

            const data = await response.json();
            if (data.success) {
                // Navigate to import page for this list
                router.push(`/dashboard/contacts/lists/${data.data.id}/import`);
            } else {
                setError(data.error || 'Failed to create list');
            }
        } catch (err) {
            console.error('Error creating list:', err);
            setError('Failed to create list');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-3xl mx-auto py-8 animate-fadeIn space-y-8">
            {/* Header with Gradient */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 p-8 sm:p-10 shadow-lg stagger-animate stagger-animate-1">
                <div className="relative z-10">
                    <Button
                        variant="ghost"
                        className="absolute top-0 right-0 text-white hover:bg-white/20"
                        onClick={() => router.push('/dashboard/contacts')}
                    >
                        <ArrowLeft className="h-4 w-4 mr-2" />
                        Back to Lists
                    </Button>
                    <h1 className="text-3xl font-bold text-white mb-3">
                        Create New List
                    </h1>
                    <p className="text-indigo-100 text-lg max-w-xl">
                        Organize your audience for targeted campaigns. Give your list a name to get started.
                    </p>
                </div>
                {/* Decorative Elements */}
                <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-white/10 rounded-full blur-3xl" />
                <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-64 h-64 bg-black/10 rounded-full blur-3xl" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {/* Main Creation Card */}
                <div className="md:col-span-2 space-y-6 stagger-animate stagger-animate-2">
                    <Card className="border-indigo-100 shadow-md overflow-hidden">
                        <div className="h-2 bg-gradient-to-r from-violet-500 to-blue-500" />
                        <CardContent className="p-8">
                            <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                                <Target className="h-5 w-5 text-indigo-600" />
                                List Details
                            </h2>

                            <div className="space-y-6">
                                <div>
                                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                                        List Name
                                    </label>
                                    <div className="relative group">
                                        <Input
                                            value={listName}
                                            onChange={(e) => setListName(e.target.value)}
                                            placeholder="e.g. Q1 SaaS Leads, Marketing Managers 2024..."
                                            className="pr-10 h-12 text-lg border-gray-200 focus:border-indigo-500 focus:ring-indigo-500 transition-all shadow-sm group-hover:border-indigo-300"
                                            autoFocus
                                        />
                                        <Pencil className="absolute right-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400 group-focus-within:text-indigo-500 transition-colors" />
                                    </div>
                                    <p className="text-sm text-gray-500 mt-2 flex items-center gap-2">
                                        <InfoIcon className="h-4 w-4" />
                                        Tip: Use specific names to easily find lists later.
                                    </p>
                                    {error && (
                                        <div className="flex items-center gap-2 mt-2 text-red-600 bg-red-50 p-2 rounded-md text-sm">
                                            <AlertCircle className="h-4 w-4" />
                                            {error}
                                        </div>
                                    )}
                                </div>

                                <div className="pt-4 flex justify-end">
                                    <Button
                                        onClick={handleCreateList}
                                        disabled={loading || !listName.trim()}
                                        className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg hover:shadow-indigo-200 transition-all h-11 px-8 text-base font-medium"
                                    >
                                        {loading ? (
                                            <>Creating...</>
                                        ) : (
                                            <>Create & Continue <ArrowRight className="ml-2 h-4 w-4" /></>
                                        )}
                                    </Button>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Quick Steps */}
                    <div className="bg-gray-50 rounded-xl p-6 border border-gray-100">
                        <h3 className="text-sm font-semibold text-gray-900 uppercase tracking-wider mb-4">What happens next?</h3>
                        <div className="space-y-4">
                            {[
                                { step: 1, text: "Upload your contacts via CSV or paste them directly" },
                                { step: 2, text: "Map your fields (Email, Name, etc.)" },
                                { step: 3, text: "Wait for validation and start your campaign" }
                            ].map((item) => (
                                <div key={item.step} className="flex items-start gap-3">
                                    <div className="h-6 w-6 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                                        {item.step}
                                    </div>
                                    <p className="text-sm text-gray-600">{item.text}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Sidebar Info */}
                <div className="space-y-6 stagger-animate stagger-animate-3">
                    <Card className="bg-gradient-to-br from-indigo-50 to-white border-indigo-100/50 shadow-sm">
                        <CardContent className="p-6">
                            <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
                                <Sparkles className="h-5 w-5 text-amber-500" />
                                Benefits of Lists
                            </h3>
                            <ul className="space-y-4">
                                {[
                                    { icon: Target, title: "Precision Targeting", desc: "Segment by industry or role" },
                                    { icon: FolderOpen, title: "Organized Data", desc: "Keep campaigns structured" },
                                    { icon: Send, title: "Ready to Launch", desc: "Direct integration with campaigns" }
                                ].map((item, i) => (
                                    <li key={i} className="flex gap-3">
                                        <div className="h-8 w-8 rounded-lg bg-white shadow-sm flex items-center justify-center shrink-0">
                                            <item.icon className="h-4 w-4 text-indigo-600" />
                                        </div>
                                        <div>
                                            <p className="font-semibold text-gray-900 text-sm">{item.title}</p>
                                            <p className="text-xs text-gray-500">{item.desc}</p>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </CardContent>
                    </Card>

                    <div className="bg-blue-50 rounded-xl p-4 border border-blue-100">
                        <div className="flex gap-3">
                            <HelpCircle className="h-5 w-5 text-blue-600 shrink-0" />
                            <div>
                                <h4 className="text-sm font-bold text-blue-900">Need Help?</h4>
                                <p className="text-xs text-blue-700 mt-1 mb-2">
                                    Unsure how to structure your lists? Check our guide.
                                </p>
                                <a href="mailto:support@bbrandify.io" className="text-xs font-semibold text-blue-600 hover:underline">
                                    Contact Support &rarr;
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function InfoIcon({ className }: { className?: string }) {
    return (
        <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
    );
}
