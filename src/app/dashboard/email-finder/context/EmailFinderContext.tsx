'use client';

import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { db } from '@/lib/firebase/config';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';

// --- Types based on the Script ---

export interface EmailResult {
    id: number | string;
    domain: string;
    email: string;
    firstName: string;
    lastName: string;
    position: string;
    seniority: string;
    department: string;
    type: string;
    confidence: number;
    phone: string;
    linkedin: string;
    twitter: string;
    foundAt: string;
}

export interface Session {
    id: number;
    name: string;
    createdAt: string;
    updatedAt: string;
    status: 'new' | 'in_progress' | 'paused' | 'completed';
    urls: string[];
    processedUrls: string[];
    failedUrls: string[];
    results: EmailResult[];
    stats: {
        totalUrls: number;
        processed: number;
        failed: number;
        totalEmails: number;
        executives: number;
    };
}

export interface ApiKey {
    key: string;
    hasError: boolean;
    markedBadAt: string | null;
    requestCount: number;
    successCount: number;
    errorCount: number;
    remaining: number | null;
    addedAt: string;
    lastUsed: string | null;
}

export interface Settings {
    concurrentRequests: number;
    requestDelay: number;
    maxRetries: number;
    skipDuplicates: boolean;
    smartRotation: boolean;
    autoPauseOnErrors: boolean;
}

export interface UserData {
    sessions: Session[];
    currentSessionId: number | null;
    apiKeys: ApiKey[];
    exclusionList: string[];
    templates: any[];
    settings: Settings;
    totalEmailsFound: number;
}

interface ProcessingStats {
    startTime: number | null;
    processed: number;
    failed: number;
    totalEmails: number;
    consecutiveErrors: number;
}

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface Toast {
    id: string;
    message: string;
    type: ToastType;
    duration?: number;
}


interface EmailFinderContextType {
    // State
    userData: UserData;
    currentSession: Session | null;
    isProcessing: boolean;
    isPaused: boolean;
    processingStats: ProcessingStats;
    urlQueue: string[];
    activeRequests: number;
    toasts: Toast[];

    // Actions - Session
    createNewSession: (name?: string) => void;
    loadSession: (sessionId: number) => void;
    saveCurrentSession: () => Promise<void>;
    deleteSession: (sessionId: number) => void;
    clearCurrentSessionResults: () => void;
    deleteResults: (ids: (string | number)[]) => void;

    // Actions - Data
    addApiKeys: (keys: string[]) => void;
    removeApiKey: (index: number) => void;
    updateSettings: (settings: Partial<Settings>) => void;
    addExclusions: (domains: string[]) => void;
    removeExclusion: (domain: string) => void;

    // Actions - Processing
    startProcessing: (urls: string[]) => void;
    pauseProcessing: () => void;
    resumeProcessing: () => void;
    stopProcessing: () => void;

    // Toast notifications
    showToast: (message: string, type: ToastType, duration?: number) => void;
    dismissToast: (id: string) => void;

    // Helpers
    downloadCSV: (session?: Session, execOnly?: boolean) => void;
}


const EmailFinderContext = createContext<EmailFinderContextType | undefined>(undefined);

const DEFAULT_SETTINGS: Settings = {
    concurrentRequests: 5,
    requestDelay: 100,
    maxRetries: 2,
    skipDuplicates: true,
    smartRotation: true,
    autoPauseOnErrors: true
};

const EXECUTIVE_KEYWORDS = [
    'ceo', 'cto', 'cfo', 'coo', 'cmo', 'cio', 'cso', 'cpo',
    'chief', 'president', 'vp', 'vice president', 'vice',
    'director', 'head', 'founder', 'owner', 'partner',
    'executive', 'chair', 'manager', 'gm', 'evp', 'svp', 'avp'
];

export function EmailFinderProvider({ children }: { children: React.ReactNode }) {
    const { data: session } = useSession();
    const user = session?.user;

    // Core State
    const [userData, setUserData] = useState<UserData>({
        sessions: [],
        currentSessionId: null,
        apiKeys: [],
        exclusionList: [],
        templates: [],
        settings: DEFAULT_SETTINGS,
        totalEmailsFound: 0
    });

    const [currentSession, setCurrentSession] = useState<Session | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const [processingStats, setProcessingStats] = useState<ProcessingStats>({ startTime: null, processed: 0, failed: 0, totalEmails: 0, consecutiveErrors: 0 });
    const [urlQueue, setUrlQueue] = useState<string[]>([]);
    const [activeRequests, setActiveRequests] = useState(0);
    const [toasts, setToasts] = useState<Toast[]>([]);

    // Refs for processing loop to access latest state

    const stateRef = useRef({
        userData,
        currentSession,
        isProcessing,
        isPaused,
        urlQueue,
        activeRequests,
        processingStats
    });

    useEffect(() => {
        stateRef.current = { userData, currentSession, isProcessing, isPaused, urlQueue, activeRequests, processingStats };
    }, [userData, currentSession, isProcessing, isPaused, urlQueue, activeRequests, processingStats]);

    // Load Data on Mount
    useEffect(() => {
        if (!user) return;
        const load = async () => {
            try {
                const docRef = doc(db, 'userData', user.id);
                const snap = await getDoc(docRef);
                if (snap.exists()) {
                    const data = snap.data() as Partial<UserData>;
                    const loadedData = {
                        sessions: data.sessions || [],
                        currentSessionId: data.currentSessionId || null,
                        apiKeys: data.apiKeys || [],
                        exclusionList: data.exclusionList || [],
                        templates: data.templates || [],
                        settings: { ...DEFAULT_SETTINGS, ...data.settings },
                        totalEmailsFound: data.totalEmailsFound || 0
                    };
                    setUserData(loadedData);

                    if (loadedData.currentSessionId) {
                        const session = loadedData.sessions.find(s => s.id === loadedData.currentSessionId);
                        if (session) setCurrentSession(session);
                    }
                }
            } catch (error) {
                console.error('Failed to load user data:', error);
            }
        };
        load();
    }, [user]);

    // Save Data (Debounced)
    const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const saveData = useCallback(async () => {
        if (!user) return;
        try {
            await setDoc(doc(db, 'userData', user.id), {
                ...stateRef.current.userData,
                sessions: stateRef.current.userData.sessions.map(s => s.id === stateRef.current.currentSession?.id ? stateRef.current.currentSession : s),
                currentSessionId: stateRef.current.currentSession ? stateRef.current.currentSession.id : null,
                lastUpdated: serverTimestamp()
            }, { merge: true });
        } catch (error) {
            console.error('Failed to save data:', error);
        }
    }, [user]);

    const triggerSave = useCallback(() => {
        if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = setTimeout(saveData, 2000);
    }, [saveData]);

    // --- Session Logic ---

    const createNewSession = (name?: string) => {
        const session: Session = {
            id: Date.now(),
            name: name || `Search ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            status: 'new',
            urls: [],
            processedUrls: [],
            failedUrls: [],
            results: [],
            stats: { totalUrls: 0, processed: 0, failed: 0, totalEmails: 0, executives: 0 }
        };

        setUserData(prev => {
            const newData = { ...prev, sessions: [session, ...prev.sessions], currentSessionId: session.id };
            return newData;
        });
        setCurrentSession(session);
        triggerSave();
    };

    const loadSession = (sessionId: number) => {
        const session = userData.sessions.find(s => s.id === sessionId);
        if (session) {
            setCurrentSession(session);
            setUserData(prev => ({ ...prev, currentSessionId: sessionId }));
            triggerSave();
        }
    };

    const deleteSession = (sessionId: number) => {
        setUserData(prev => {
            const newSessions = prev.sessions.filter(s => s.id !== sessionId);
            const newId = prev.currentSessionId === sessionId ? (newSessions[0]?.id || null) : prev.currentSessionId;
            return { ...prev, sessions: newSessions, currentSessionId: newId };
        });
        if (currentSession?.id === sessionId) {
            setCurrentSession(null);
        }
        triggerSave();
    };

    // --- Toast Notification Functions ---

    const showToast = (message: string, type: ToastType, duration?: number) => {
        const id = `toast-${Date.now()}-${Math.random()}`;
        const newToast: Toast = { id, message, type, duration };
        setToasts(prev => [...prev, newToast]);
    };

    const dismissToast = (id: string) => {
        setToasts(prev => prev.filter(toast => toast.id !== id));
    };

    // --- Processing Logic ---


    const getNextKey = (): ApiKey | null => {
        const keys = stateRef.current.userData.apiKeys.filter(k => !k.hasError);
        if (keys.length === 0) return null;

        if (stateRef.current.userData.settings.smartRotation) {
            // Pick key with least requests or highest success rate
            // For now, simpler: pick one that hasn't been used recently?
            // Let's sort by usage count ascending to balance load
            const sorted = [...keys].sort((a, b) => (a.requestCount || 0) - (b.requestCount || 0));
            // Add some randomness among top 3
            const candidatePool = sorted.slice(0, 3);
            return candidatePool[Math.floor(Math.random() * candidatePool.length)];
        }

        // Simple rotation
        const index = Math.floor(Math.random() * keys.length);
        return keys[index];
    };

    const isExecutive = (result: Partial<EmailResult>) => {
        const pos = (result.position || '').toLowerCase();
        const sen = (result.seniority || '').toLowerCase();
        return EXECUTIVE_KEYWORDS.some(kw => pos.includes(kw) || sen.includes('executive') || sen.includes('senior'));
    };

    const validateApiKey = async (key: string): Promise<boolean> => {
        try {
            const res = await fetch(`/api/hunter/account?api_key=${key}`);
            const data = await res.json();
            return res.ok && !!data.data;
        } catch {
            return false;
        }
    };

    const processSingleDomain = async (domain: string, retryCount = 0) => {
        const apiKey = getNextKey();

        if (!apiKey) {
            // No keys available
            setProcessingStats(prev => ({ ...prev, failed: prev.failed + 1 }));
            setCurrentSession(prev => prev ? { ...prev, failedUrls: [...prev.failedUrls, domain] } : null);
            return;
        }

        try {
            // Call our Next.js API Proxy
            const response = await fetch(`/api/hunter/domain-search?domain=${domain}&api_key=${apiKey.key}`);
            const data = await response.json();

            // Handle Rate Limits (429)
            if (response.status === 429) {
                const newKeyList = stateRef.current.userData.apiKeys.map(k =>
                    k.key === apiKey.key ? { ...k, errorCount: (k.errorCount || 0) + 1 } : k
                );
                setUserData(prev => ({ ...prev, apiKeys: newKeyList }));

                if (retryCount < (stateRef.current.userData.settings.maxRetries || 2)) {
                    // Retry with backoff
                    await new Promise(r => setTimeout(r, 2000 * (retryCount + 1)));
                    return processSingleDomain(domain, retryCount + 1);
                } else {
                    throw new Error('Rate limited');
                }
            }

            // Handle Auth Errors (401)
            if (response.status === 401) {
                const newKeyList = stateRef.current.userData.apiKeys.map(k =>
                    k.key === apiKey.key ? { ...k, hasError: true, markedBadAt: new Date().toISOString() } : k
                );
                setUserData(prev => ({ ...prev, apiKeys: newKeyList }));

                // Retry immediately with different key
                if (retryCount < (stateRef.current.userData.settings.maxRetries || 2)) {
                    return processSingleDomain(domain, retryCount + 1);
                }
                throw new Error('Auth failed');
            }

            if (!response.ok) throw new Error(data.error || 'API Error');

            // Success - Process Results
            const emails = data.data?.emails || [];

            // Update Key Stats
            const newKeyList = stateRef.current.userData.apiKeys.map(k =>
                k.key === apiKey.key ? {
                    ...k,
                    successCount: (k.successCount || 0) + 1,
                    requestCount: (k.requestCount || 0) + 1,
                    lastUsed: new Date().toISOString(),
                    errorCount: 0
                } : k
            );
            setUserData(prev => ({ ...prev, apiKeys: newKeyList }));

            // Map Results
            let newResults: EmailResult[] = emails.map((e: any) => ({
                id: Date.now() + Math.random(),
                domain,
                email: e.value,
                firstName: e.first_name || '',
                lastName: e.last_name || '',
                position: e.position || '',
                seniority: e.seniority || '',
                department: e.department || '',
                type: e.type || '',
                confidence: e.confidence || 0,
                phone: e.phone_number || '',
                linkedin: e.linkedin || '',
                twitter: e.twitter || '',
                foundAt: new Date().toISOString()
            }));

            // Update Session
            setCurrentSession(prev => {
                if (!prev) return null;

                // Filter out duplicate emails that might already exist in the session results
                const existingEmails = new Set(prev.results.map(r => r.email.toLowerCase()));
                const uniqueNewResults = newResults.filter(r => !existingEmails.has(r.email.toLowerCase()));

                if (uniqueNewResults.length === 0 && newResults.length > 0) {
                    console.log(`[EmailFinder] Skipped ${newResults.length} duplicate emails for ${domain}`);
                }

                const updatedResults = [...prev.results, ...uniqueNewResults];
                const execCount = updatedResults.filter(isExecutive).length;
                return {
                    ...prev,
                    results: updatedResults,
                    processedUrls: [...prev.processedUrls, domain],
                    stats: {
                        ...prev.stats,
                        processed: prev.stats.processed + 1,
                        totalEmails: updatedResults.length,
                        executives: execCount
                    }
                };
            });

            // Update Global Stats (Only count unique added emails)
            // We need to calculate unique count outside setCurrentSession to update stats correctly,
            // but for simplicity/safety we can approximate or recalculate.
            // Better: use the filtered length. Since we can't easily access 'prev' of session inside 'setProcessingStats' perfectly in sync
            // without complex logic, we will rely on checking current state ref or just accept slight potential race in stats 
            // OR better: we do the filtering before calling setCurrentSession using stateRef (but that might be stale).
            // ACTUALLY, for stats, let's just increment by newResults.length for "found" but users might prefer "unique found".
            // Let's refine:

            // To properly update stats with unique count, we'll need to re-derive unique count. 
            // A simple approach is just assuming newResults are mostly unique to this domain key, 
            // but if we are really strict about global uniqueness:
            const alreadyKnownEmails = new Set(stateRef.current.currentSession?.results.map(r => r.email.toLowerCase()) || []);
            const reallyUniqueCount = newResults.filter(r => !alreadyKnownEmails.has(r.email.toLowerCase())).length;

            setProcessingStats(prev => ({
                ...prev,
                processed: prev.processed + 1,
                totalEmails: prev.totalEmails + reallyUniqueCount,
                consecutiveErrors: 0
            }));

        } catch (error) {
            console.error(`Error processing ${domain}:`, error);

            // Update Key Error Stats if not a rate limit logic above
            // (Simplified for brevity, usually check error type)

            if (retryCount < (stateRef.current.userData.settings.maxRetries || 2)) {
                await new Promise(r => setTimeout(r, 2000));
                return processSingleDomain(domain, retryCount + 1);
            }

            // Failure handling
            setCurrentSession(prev => prev ? { ...prev, failedUrls: [...prev.failedUrls, domain] } : null);

            // Check for Auto-Pause
            // Since setProcessingStats is async, we calculate based on prev in setter
            setProcessingStats(prev => {
                const newConsecutive = prev.consecutiveErrors + 1;
                if (stateRef.current.userData.settings.autoPauseOnErrors && newConsecutive >= 5) {
                    setIsPaused(true);
                    // could allow notify UI here
                }
                return { ...prev, failed: prev.failed + 1, consecutiveErrors: newConsecutive };
            });
        }
    };

    const startProcessing = (urls: string[]) => {
        if (!currentSession) createNewSession();

        // Filter exclusions AND duplicates in current session
        const processedSet = new Set(stateRef.current.currentSession?.processedUrls || []);
        const uniqueUrls = Array.from(new Set(urls));
        const filtered = uniqueUrls.filter(u =>
            !stateRef.current.userData.exclusionList.includes(u) &&
            !processedSet.has(u)
        );

        // Calculate skipped domains
        const skippedCount = uniqueUrls.length - filtered.length;
        const skippedDomains = uniqueUrls.filter(u => !filtered.includes(u));

        if (filtered.length === 0 && urls.length > 0) {
            showToast(
                `All ${urls.length} domain(s) have already been processed or are excluded.`,
                'warning'
            );
            setIsProcessing(false);
            return;
        }

        // Show notification about skipped domains
        if (skippedCount > 0) {
            const domainList = skippedDomains.slice(0, 3).join(', ');
            const moreText = skippedCount > 3 ? ` and ${skippedCount - 3} more` : '';
            showToast(
                `Skipped ${skippedCount} duplicate/excluded domain(s): ${domainList}${moreText}`,
                'warning',
                5000
            );
        }

        setUrlQueue(filtered);
        setIsProcessing(true);
        setIsPaused(false);
        setProcessingStats({ startTime: Date.now(), processed: 0, failed: 0, totalEmails: 0, consecutiveErrors: 0 });

        // Show start notification
        showToast(
            `🚀 Email search started for ${filtered.length} domain(s)`,
            'info'
        );


        // Start loop
        processQueue();
    };

    const processQueue = async () => {
        // Simple polling loop for processing
        // In a real app, use a more robust queue/worker system
        const interval = setInterval(() => {
            const state = stateRef.current;
            if (!state.isProcessing || state.isPaused) {
                if (!state.isProcessing) clearInterval(interval);
                return;
            }

            if (state.urlQueue.length > 0 && state.activeRequests < state.userData.settings.concurrentRequests) {
                const nextDomain = state.urlQueue[0];
                setUrlQueue(q => q.slice(1));
                setActiveRequests(r => r + 1);

                processSingleDomain(nextDomain).finally(() => {
                    setActiveRequests(r => r - 1);
                });
            } else if (state.urlQueue.length === 0 && state.activeRequests === 0) {
                setIsProcessing(false);
                clearInterval(interval);

                // Show completion toast
                const stats = state.processingStats;
                showToast(
                    `✅ Search completed! Found ${stats.totalEmails} emails from ${stats.processed} domains`,
                    'success',
                    6000
                );

                triggerSave(); // Final save
            }
        }, 500);
    };

    // --- Helpers ---

    return (
        <EmailFinderContext.Provider value={{
            userData, currentSession, isProcessing, isPaused, processingStats, urlQueue, activeRequests,
            toasts,
            createNewSession, loadSession, saveCurrentSession: saveData, deleteSession,
            clearCurrentSessionResults: () => {
                if (!currentSession) return;

                const updatedSession = {
                    ...currentSession,
                    results: [],
                    stats: { ...currentSession.stats, totalEmails: 0, executives: 0 }
                };

                setCurrentSession(updatedSession);

                // Sync with UserData immediately
                setUserData(p => ({
                    ...p,
                    sessions: p.sessions.map(s => s.id === currentSession.id ? updatedSession : s)
                }));

                triggerSave();
            },
            deleteResults: (ids: (string | number)[]) => {
                if (!currentSession) return;

                // 1. Update Current Session
                setCurrentSession(prev => {
                    if (!prev) return null;
                    // Use loose equality (String(id)) to match both numbers and strings safely
                    const idsToDelete = new Set(ids.map(String));
                    const newResults = prev.results.filter(r => !idsToDelete.has(String(r.id)));
                    const execCount = newResults.filter(isExecutive).length;

                    const updatedSession = {
                        ...prev,
                        results: newResults,
                        stats: { ...prev.stats, totalEmails: newResults.length, executives: execCount }
                    };

                    // 2. Also Update UserData Sessions synchronously to keep Dashboard in sync
                    setUserData(p => ({
                        ...p,
                        sessions: p.sessions.map(s => s.id === prev.id ? updatedSession : s)
                    }));

                    return updatedSession;
                });

                triggerSave();
            },
            addApiKeys: (keys) => {
                // Check for duplicates
                const newKeys = keys.filter(k => !stateRef.current.userData.apiKeys.some(existing => existing.key === k));
                if (newKeys.length === 0) return;

                setUserData(p => ({
                    ...p,
                    apiKeys: [...p.apiKeys, ...newKeys.map(k => ({
                        key: k,
                        hasError: false,
                        markedBadAt: null,
                        requestCount: 0,
                        successCount: 0,
                        errorCount: 0,
                        remaining: null,
                        addedAt: new Date().toISOString(),
                        lastUsed: null
                    } as ApiKey))]
                }));
                triggerSave();
            },
            removeApiKey: (i) => {
                setUserData(p => {
                    const k = [...p.apiKeys];
                    k.splice(i, 1);
                    return { ...p, apiKeys: k };
                });
                triggerSave();
            },
            updateSettings: (s) => {
                setUserData(p => ({ ...p, settings: { ...p.settings, ...s } }));
                triggerSave();
            },
            addExclusions: (d) => {
                setUserData(p => ({ ...p, exclusionList: [...p.exclusionList, ...d] }));
                triggerSave();
            },
            removeExclusion: (d) => {
                setUserData(p => ({ ...p, exclusionList: p.exclusionList.filter(e => e !== d) }));
                triggerSave();
            },
            startProcessing,
            pauseProcessing: () => {
                setIsPaused(true);
                showToast('⏸ Search paused', 'info');
            },
            resumeProcessing: () => {
                setIsPaused(false);
                showToast('▶ Search resumed', 'info');
            },
            stopProcessing: () => {
                setIsProcessing(false);
                setUrlQueue([]);
                showToast('⏹ Search stopped', 'warning');
            },
            showToast,
            dismissToast,
            downloadCSV: (session = currentSession || undefined, execOnly = false) => {
                const targetSession = session || currentSession;
                if (!targetSession || !targetSession.results.length) {
                    alert('No results to export');
                    return;
                }

                let data = targetSession.results;
                if (execOnly) data = data.filter(isExecutive);

                if (data.length === 0) {
                    alert('No data matches filter');
                    return;
                }

                const headers = ['Domain', 'Email', 'First Name', 'Last Name', 'Position', 'Seniority', 'Department', 'Confidence', 'Phone', 'LinkedIn'];
                const rows = data.map(r => [
                    r.domain, r.email, r.firstName, r.lastName, r.position, r.seniority, r.department, r.confidence, r.phone, r.linkedin
                ].map(v => `"${(v || '').toString().replace(/"/g, '""')}"`).join(','));

                const csvContent = [headers.join(','), ...rows].join('\n');

                // Add BOM for Excel compatibility
                const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.setAttribute('download', `email_export_${targetSession.name.replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().slice(0, 10)}.csv`);
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            }
        }}>
            {children}
        </EmailFinderContext.Provider>
    );
}

export function useEmailFinder() {
    const context = useContext(EmailFinderContext);
    if (context === undefined) throw new Error('useEmailFinder must be used within Provider');
    return context;
}

