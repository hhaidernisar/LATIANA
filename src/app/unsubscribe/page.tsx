'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

function UnsubscribeContent() {
    const searchParams = useSearchParams();
    const contactId = searchParams.get('contact');
    const campaignId = searchParams.get('campaign');

    const [step, setStep] = useState<'confirm' | 'survery' | 'success' | 'error'>('confirm');
    const [reason, setReason] = useState<string>('');
    const [customReason, setCustomReason] = useState('');
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');

    const reasons = [
        "I never signed up for this mailing list",
        "The emails are not relevant to me",
        "I receive too many emails",
        "I am no longer interested",
        "The content looks like spam",
        "Other"
    ];

    const handleUnsubscribe = async () => {
        if (!contactId) return;
        setLoading(true);

        try {
            const finalReason = reason === 'Other' ? customReason : reason;

            const res = await fetch('/api/unsubscribe', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contactId,
                    campaignId,
                    reason: finalReason
                })
            });

            const data = await res.json();

            if (res.ok) {
                setStep('success');
            } else {
                setStep('error');
                setMessage(data.error || 'Failed to process request.');
            }
        } catch (err) {
            setStep('error');
            setMessage('Network error. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    if (!contactId) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
                <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 text-center text-red-500">
                    Invalid unsubscribe link.
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 font-sans text-gray-800">
            <div className="max-w-md w-full bg-white rounded-xl shadow-lg p-8 transform transition-all">

                {/* Header Icon */}
                <div className="mb-6 flex justify-center">
                    <div className={`p-4 rounded-full ${step === 'success' ? 'bg-green-100 text-green-600' : 'bg-blue-50 text-blue-600'}`}>
                        {step === 'success' ? (
                            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                        ) : (
                            <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                        )}
                    </div>
                </div>

                {step === 'confirm' && (
                    <div className="text-center">
                        <h2 className="text-2xl font-bold mb-2">Unsubscribe?</h2>
                        <p className="text-gray-500 mb-6">
                            We're sorry to see you go. Please confirm that you want to stop receiving emails from us.
                        </p>

                        <div className="space-y-3">
                            <button
                                onClick={() => setStep('survery')}
                                className="w-full py-3 px-4 bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg transition-colors focus:ring-4 focus:ring-red-200"
                            >
                                Yes, Unsubscribe Me
                            </button>
                            <button
                                onClick={() => window.history.back()}
                                className="w-full py-3 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium rounded-lg transition-colors"
                            >
                                No, Keep Me Subscribed
                            </button>
                        </div>
                    </div>
                )}

                {step === 'survery' && (
                    <div>
                        <h2 className="text-xl font-bold mb-4 text-center">Help us improve</h2>
                        <p className="text-sm text-gray-500 mb-6 text-center">
                            Please tell us why you are leaving (optional):
                        </p>

                        <div className="space-y-3 mb-6">
                            {reasons.map((r) => (
                                <label key={r} className={`flex items-center p-3 border rounded-lg cursor-pointer transition-all ${reason === r ? 'border-red-500 bg-red-50' : 'border-gray-200 hover:bg-gray-50'}`}>
                                    <input
                                        type="radio"
                                        name="reason"
                                        value={r}
                                        checked={reason === r}
                                        onChange={(e) => setReason(e.target.value)}
                                        className="h-4 w-4 text-red-600 focus:ring-red-500 border-gray-300"
                                    />
                                    <span className="ml-3 text-sm font-medium">{r}</span>
                                </label>
                            ))}

                            {reason === 'Other' && (
                                <textarea
                                    className="w-full p-3 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none mt-2"
                                    rows={3}
                                    placeholder="Please share your feedback..."
                                    value={customReason}
                                    onChange={(e) => setCustomReason(e.target.value)}
                                ></textarea>
                            )}
                        </div>

                        <button
                            onClick={handleUnsubscribe}
                            disabled={loading}
                            className={`w-full py-3 px-4 bg-red-600 text-white font-medium rounded-lg transition-all ${loading ? 'opacity-75 cursor-not-allowed' : 'hover:bg-red-700 shadow-md hover:shadow-lg'}`}
                        >
                            {loading ? 'Processing...' : 'Confirm Unsubscribe'}
                        </button>
                    </div>
                )}

                {step === 'success' && (
                    <div className="text-center">
                        <h2 className="text-2xl font-bold mb-2">Unsubscribed</h2>
                        <p className="text-gray-500 mb-6">
                            You have been successfully removed from our mailing list. You will verify this change affects all future campaigns.
                        </p>
                        <p className="text-xs text-gray-400">
                            Mistake? <a href="#" className="underline">Resubscribe</a>
                        </p>
                    </div>
                )}

                {step === 'error' && (
                    <div className="text-center">
                        <h2 className="text-xl font-bold text-red-600 mb-2">Error</h2>
                        <p className="text-gray-600 mb-6">{message}</p>
                        <button
                            onClick={() => setStep('confirm')}
                            className="text-red-600 font-medium hover:underline"
                        >
                            Try Again
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function UnsubscribePage() {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            <UnsubscribeContent />
        </Suspense>
    );
}
