'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import styles from '../email-finder.module.css';
import SettingsModal from './SettingsModal';
import ToastNotification from './ToastNotification';

import { EmailFinderProvider, useEmailFinder } from '../context/EmailFinderContext';

// Dynamic Imports for Tab Content
const DashboardView = dynamic(() => import('./DashboardView'), {
    ssr: false,
    loading: () => <div className="p-8 text-center text-gray-500">Loading Dashboard...</div>
});
const SearchView = dynamic(() => import('./SearchView'), {
    ssr: false,
    loading: () => <div className="p-8 text-center text-gray-500">Loading Search...</div>
});
const ResultsView = dynamic(() => import('./ResultsView'), {
    ssr: false,
    loading: () => <div className="p-8 text-center text-gray-500">Loading Results...</div>
});

function EmailFinderContent() {
    const {
        userData,
        currentSession,
        processingStats,
        isProcessing,
        createNewSession,
        updateSettings,
        downloadCSV,
        toasts,
        dismissToast
    } = useEmailFinder();

    const [currentView, setCurrentView] = useState<'dashboard' | 'search' | 'results'>('dashboard');
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);

    // Track which views have been visited to lazy load them but keep them alive
    const [visitedViews, setVisitedViews] = useState<Set<string>>(new Set(['dashboard']));

    const handleViewChange = (view: 'dashboard' | 'search' | 'results') => {
        setCurrentView(view);
        setVisitedViews(prev => {
            const newSet = new Set(prev);
            newSet.add(view);
            return newSet;
        });
    };

    // Deriving Stats for Dashboard
    const stats = {
        totalEmails: userData.sessions.reduce((acc, s) => acc + s.results.length, 0),
        executivesFound: userData.sessions.reduce((acc, s) => acc + s.stats.executives, 0),
        domainsSearched: userData.sessions.reduce((acc, s) => acc + s.processedUrls.length, 0),
        activeKeys: userData.apiKeys.filter(k => !k.hasError).length,
        successRate: processingStats.totalEmails > 0 ?
            Math.round((processingStats.totalEmails / (processingStats.processed || 1)) * 100) : 0
    };

    // Activity Log needs to be derived or stored in Context too, using a simple derived one for now
    const logs: any[] = []; // TODO: Add logs to context

    const handleQuickAction = (action: string) => {
        if (action === 'new_search') {
            createNewSession();
            handleViewChange('search');
        }
        if (action === 'export') {
            downloadCSV();
        }
        if (action === 'manage_keys') setIsSettingsOpen(true);
    };

    return (
        <div className={styles.clientContainer}>
            {/* Integrated Navigation Bar */}
            <div className={styles.navContainer}>
                <button
                    className={`${styles.navBtn} ${currentView === 'dashboard' ? styles.navBtnActive : ''}`}
                    onClick={() => handleViewChange('dashboard')}
                >
                    📊 Dashboard
                </button>
                <button
                    className={`${styles.navBtn} ${currentView === 'search' ? styles.navBtnActive : ''}`}
                    onClick={() => handleViewChange('search')}
                >
                    🔍 Search
                </button>
                <button
                    className={`${styles.navBtn} ${currentView === 'results' ? styles.navBtnActive : ''}`}
                    onClick={() => handleViewChange('results')}
                >
                    📧 Results
                </button>

            </div>

            {/* Views - Persisted using display: none to keep state */}
            {/* Only render if visited at least once */}

            {visitedViews.has('dashboard') && (
                <div style={{ display: currentView === 'dashboard' ? 'block' : 'none' }}>
                    <DashboardView
                        stats={stats}
                        logs={logs}
                        onAction={handleQuickAction}
                    />
                </div>
            )}

            {visitedViews.has('search') && (
                <div style={{ display: currentView === 'search' ? 'block' : 'none' }}>
                    <SearchView
                        onBack={() => handleViewChange('dashboard')}
                        onSearchStarted={(d) => handleViewChange('results')}
                    />
                </div>
            )}

            {visitedViews.has('results') && (
                <div style={{ display: currentView === 'results' ? 'block' : 'none' }}>
                    <ResultsView
                        onBack={() => handleViewChange('search')}
                    />
                </div>
            )}

            {isSettingsOpen && (
                <SettingsModal onClose={() => setIsSettingsOpen(false)} />
            )}

            {/* Toast Notifications */}
            <ToastNotification toasts={toasts} onDismiss={dismissToast} />
        </div>
    );
}

export default function EmailFinderClient() {
    return (
        <EmailFinderProvider>
            <EmailFinderContent />
        </EmailFinderProvider>
    );
}
