'use client';

import { useEffect, useState, Suspense, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, XCircle, Loader2 } from 'lucide-react';

function CallbackContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
    const [message, setMessage] = useState('Connecting your Gmail account...');

    const processedRef = useRef(false);

    useEffect(() => {
        const handleCallback = async () => {
            if (processedRef.current) return;
            processedRef.current = true;

            const code = searchParams.get('code');
            const state = searchParams.get('state');
            const error = searchParams.get('error');

            if (error) {
                setStatus('error');
                setMessage('Authorization was cancelled or failed.');
                return;
            }

            if (!code || !state) {
                setStatus('error');
                setMessage('Invalid callback parameters.');
                return;
            }

            try {
                const response = await fetch('/api/email-accounts/google', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code, state }),
                });

                const data = await response.json();

                if (data.success) {
                    setStatus('success');
                    setMessage(`Successfully connected ${data.data.email}!`);
                    setTimeout(() => {
                        router.push('/dashboard/email-accounts');
                    }, 2000);
                } else {
                    setStatus('error');
                    setMessage(data.details || data.error || 'Failed to connect account.');
                }
            } catch (err) {
                console.error('OAuth callback error:', err);
                setStatus('error');
                setMessage('An error occurred while connecting your account.');
            }
        };

        handleCallback();
    }, [searchParams, router]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 ">
            <div className="bg-white rounded-xl shadow-lg p-8 max-w-md w-full mx-4 text-center">
                {status === 'loading' && (
                    <>
                        <Loader2 className="h-12 w-12 text-indigo-500 animate-spin mx-auto mb-4" />
                        <h2 className="text-xl font-semibold text-gray-900 mb-2">
                            Connecting Account
                        </h2>
                    </>
                )}
                {status === 'success' && (
                    <>
                        <div className="h-16 w-16 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-4">
                            <CheckCircle2 className="h-8 w-8 text-emerald-500" />
                        </div>
                        <h2 className="text-xl font-semibold text-gray-900 mb-2">
                            Success!
                        </h2>
                    </>
                )}
                {status === 'error' && (
                    <>
                        <div className="h-16 w-16 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
                            <XCircle className="h-8 w-8 text-red-500" />
                        </div>
                        <h2 className="text-xl font-semibold text-gray-900 mb-2">
                            Connection Failed
                        </h2>
                    </>
                )}
                <p className="text-gray-600 ">{message}</p>
                {status === 'error' && (
                    <button
                        onClick={() => router.push('/dashboard/email-accounts')}
                        className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-2xl hover:bg-indigo-700 transition-colors"
                    >
                        Back to Email Accounts
                    </button>
                )}
            </div>
        </div>
    );
}

export default function GoogleOAuthCallback() {
    return (
        <Suspense fallback={
            <div className="min-h-screen flex items-center justify-center bg-gray-50 ">
                <Loader2 className="h-12 w-12 text-indigo-500 animate-spin" />
            </div>
        }>
            <CallbackContent />
        </Suspense>
    );
}
