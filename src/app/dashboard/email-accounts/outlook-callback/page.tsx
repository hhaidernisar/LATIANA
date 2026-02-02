'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useToast } from "@/components/ui/use-toast";
import { Loader2 } from 'lucide-react';

export default function OutlookCallbackPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { data: session } = useSession();
    const user = session?.user;
    const { toast } = useToast();
    const processed = useRef(false);
    const [status, setStatus] = useState('Completing connection...');

    useEffect(() => {
        const code = searchParams.get('code');
        const state = searchParams.get('state');
        const error = searchParams.get('error');

        if (error) {
            toast({
                title: "Connection Failed",
                description: `Outlook denied access: ${error}`,
                variant: "destructive"
            });
            router.push('/dashboard/email-accounts');
            return;
        }

        if (!code || !state || !user || processed.current) return;

        processed.current = true; // Prevent double firing in React Strict Mode

        const completeConnection = async () => {
            try {
                // Determine API endpoint - reusing the generic outlook callback logic
                // Wait, we created /api/email-accounts/outlook/callback for the POST handler
                const response = await fetch('/api/email-accounts/outlook/callback', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ code, state }),
                });

                const data = await response.json();

                if (data.success) {
                    toast({
                        title: "Account Connected",
                        description: `Successfully connected ${data.data.email}`,
                    });
                    router.push('/dashboard/email-accounts');
                } else {
                    throw new Error(data.error || 'Failed to exchange tokens');
                }
            } catch (error: any) {
                console.error('Connection error:', error);
                toast({
                    title: "Connection Failed",
                    description: error.message || "An error occurred while connecting Outlook.",
                    variant: "destructive"
                });
                // Delay redirect so user sees the error
                setTimeout(() => router.push('/dashboard/email-accounts'), 2000);
            }
        };

        completeConnection();

    }, [searchParams, user, router, toast]);

    return (
        <div className="flex flex-col items-center justify-center min-h-[60vh]">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-600 mb-4" />
            <h2 className="text-xl font-semibold text-gray-900">{status}</h2>
            <p className="text-gray-500 mt-2">Please wait while we finalize the setup.</p>
        </div>
    );
}
