'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { ContactList } from '@/types';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Loader2, ArrowRight, Upload } from 'lucide-react';

export default function GlobalImportPage() {
    const router = useRouter();

    const [lists, setLists] = useState<ContactList[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedListId, setSelectedListId] = useState<string>('');

    useEffect(() => {
        const fetchLists = async () => {
            // Removed firebaseUser check
            try {
                // Removed token generation
                const response = await fetch('/api/contact-lists', {
                    // Removed Authorization header
                });
                const data = await response.json();
                if (data.success) {
                    setLists(data.data);
                }
            } catch (error) {
                console.error('Error fetching lists:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchLists();
    }, []); // Removed firebaseUser dependency

    const handleContinue = () => {
        if (selectedListId) {
            router.push(`/dashboard/contacts/lists/${selectedListId}/import`);
        }
    };

    if (loading) {
        return (
            <div className="flex h-[50vh] items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
            </div>
        );
    }

    return (
        <div className="max-w-2xl mx-auto py-12 animate-fadeIn">
            <Card className="border-indigo-100 shadow-lg">
                <CardHeader className="text-center pb-8 border-b border-gray-100 bg-gray-50/50">
                    <div className="mx-auto h-16 w-16 bg-indigo-100 rounded-full flex items-center justify-center mb-4 text-indigo-600">
                        <Upload className="h-8 w-8" />
                    </div>
                    <CardTitle className="text-2xl font-bold text-gray-900">Import Contacts</CardTitle>
                    <CardDescription className="text-lg mt-2">
                        Select a list to import your contacts into
                    </CardDescription>
                </CardHeader>
                <CardContent className="p-8 space-y-6">
                    <div className="space-y-4">
                        <label className="text-sm font-medium text-gray-700">Target Contact List</label>
                        <Select value={selectedListId} onValueChange={setSelectedListId}>
                            <SelectTrigger className="h-12 border-gray-200 focus:ring-indigo-500">
                                <SelectValue placeholder="Select a list..." />
                            </SelectTrigger>
                            <SelectContent>
                                {lists.map((list) => (
                                    <SelectItem key={list.id} value={list.id}>
                                        {list.name} ({list.contactCount} contacts)
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="pt-4">
                        <Button
                            onClick={handleContinue}
                            disabled={!selectedListId}
                            className="w-full h-12 text-lg bg-indigo-600 hover:bg-indigo-700 text-white"
                        >
                            Continue to Import
                            <ArrowRight className="ml-2 h-5 w-5" />
                        </Button>
                    </div>

                    <div className="text-center pt-4">
                        <p className="text-sm text-gray-500">
                            Don't have a list?{' '}
                            <button
                                onClick={() => router.push('/dashboard/contacts/lists/new')}
                                className="text-indigo-600 font-medium hover:underline"
                            >
                                Create a new one
                            </button>
                        </p>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
