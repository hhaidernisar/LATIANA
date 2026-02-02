'use client';

import { useState, useRef, useEffect } from 'react';
import styles from '../email-finder.module.css';
import { useEmailFinder } from '../context/EmailFinderContext';

interface SearchViewProps {
    onBack: () => void;
    onSearchStarted: (domain: string) => void;
}

export default function SearchView({ onBack, onSearchStarted }: SearchViewProps) {
    const {
        startProcessing,
        stopProcessing,
        pauseProcessing,
        resumeProcessing,
        isProcessing,
        isPaused,
        processingStats,
        currentSession,
        urlQueue,
        activeRequests,
        createNewSession,
        saveCurrentSession
    } = useEmailFinder();

    const [domainInput, setDomainInput] = useState('');
    const [speed, setSpeed] = useState(0);

    // Calculate Speed (domains/min)
    useEffect(() => {
        if (!isProcessing || !processingStats.startTime) {
            setSpeed(0);
            return;
        }
        const interval = setInterval(() => {
            const elapsedMins = (Date.now() - (processingStats.startTime || Date.now())) / 60000;
            if (elapsedMins > 0) {
                setSpeed(Math.round(processingStats.processed / elapsedMins));
            }
        }, 1000);
        return () => clearInterval(interval);
    }, [isProcessing, processingStats]);

    // Update Input when loading a session with existing URLs
    useEffect(() => {
        if (currentSession && currentSession.urls.length > 0 && !isProcessing) {
            // If we are not processing, show all URLs to allow editing
            setDomainInput(currentSession.urls.join('\n'));
        }
    }, [currentSession]);

    const handleStart = () => {
        const domains = domainInput.split('\n').map(d => d.trim()).filter(d => d);
        if (domains.length === 0) {
            alert("Please enter at least one domain.");
            return;
        }
        startProcessing(domains);
    };

    const handleClean = () => {
        const cleaned = domainInput
            .split('\n')
            .map(d => d.trim().toLowerCase().replace('https://', '').replace('http://', '').replace('www.', '').split('/')[0])
            .filter(d => d && d.includes('.'));

        const unique = Array.from(new Set(cleaned));
        setDomainInput(unique.join('\n'));
    };

    const handleNewSearch = () => {
        if (isProcessing) {
            if (!confirm("Stop current search and start new?")) return;
            stopProcessing();
        }
        createNewSession();
        setDomainInput('');
    };

    // Derived Progress Stats
    const total = (currentSession?.stats?.totalUrls || 0) || (processingStats.processed + urlQueue.length + activeRequests);
    const processed = processingStats.processed;
    const failed = processingStats.failed; // or currentSession.failedUrls.length
    const emailsFound = processingStats.totalEmails;
    const executives = currentSession ? currentSession.results.filter(r =>
        ['ceo', 'founder', 'owner', 'partner', 'executive', 'director'].some(k => (r.position || '').toLowerCase().includes(k))
    ).length : 0;

    const progressPercent = total > 0 ? Math.round((processed / total) * 100) : 0;

    // Remaining Time Calculation
    const eta = speed > 0 ? Math.round((total - processed) / speed) + 'm' : 'Calculating...';

    // File Drop Logic
    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (ev) => {
                const text = ev.target?.result as string;
                // Robust parsing for domains regex
                const matches = text.match(/\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\b/gi);
                if (matches && matches.length > 0) {
                    const uniqueDomains = Array.from(new Set(matches)).join('\n');
                    setDomainInput(prev => {
                        const combined = prev + (prev ? '\n' : '') + uniqueDomains;
                        return Array.from(new Set(combined.split('\n').filter(Boolean))).join('\n');
                    });
                } else {
                    alert('No valid domains found in dropped file');
                }
            };
            reader.readAsText(file);
        }
    };

    return (
        <div style={{ animation: 'fadeIn 0.3s ease-out' }}>
            <div className={styles.sectionHeader}>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>🌐 Domain URLs</h2>

            </div>

            {/* Drop Zone */}
            <div
                className={styles.dropZone}
                onDragOver={e => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => document.getElementById('file-upload')?.click()}
                style={{ cursor: 'pointer' }}
            >
                <span className={styles.dropIcon}>📁</span>
                <h3 style={{ margin: '0 0 0.5rem 0', color: '#111' }}>Drop CSV/TXT file here or click to upload</h3>
                <p style={{ margin: 0, fontSize: '0.9rem' }}>Supports .csv, .txt files with domain names</p>
                <input
                    id="file-upload"
                    type="file"
                    accept=".csv,.txt"
                    style={{ display: 'none' }}
                    onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) {
                            const reader = new FileReader();
                            reader.onload = (ev) => {
                                const text = ev.target?.result as string;
                                // Robust CSV/Text parsing for domains
                                const matches = text.match(/\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\b/gi);
                                if (matches && matches.length > 0) {
                                    const uniqueDomains = Array.from(new Set(matches)).join('\n');
                                    setDomainInput(prev => {
                                        const combined = prev + (prev ? '\n' : '') + uniqueDomains;
                                        // Dedupe total
                                        return Array.from(new Set(combined.split('\n').filter(Boolean))).join('\n');
                                    });
                                } else {
                                    alert('No valid domains found in file');
                                }
                            };
                            reader.readAsText(file);
                            // Reset input value to allow re-uploading same file
                            e.target.value = '';
                        }
                    }}
                />
            </div>

            <div className={styles.divider}>OR</div>

            {/* Text Area */}
            <div className={styles.textAreaContainer}>
                <label className={styles.inputLabel}>Enter domains manually (one per line)</label>
                <textarea
                    className={styles.domainTextArea}
                    value={domainInput}
                    onChange={e => setDomainInput(e.target.value)}
                    placeholder="stripe.com&#10;google.com&#10;airbnb.com"
                />
            </div>

            {/* Control Bar */}
            <div className={styles.controlBar}>
                <button className={`${styles.controlBtn} ${styles.btnNewSearch}`} onClick={handleNewSearch}>
                    <span>🆕</span> New Search
                </button>
                <button className={`${styles.controlBtn} ${styles.btnClean}`} onClick={handleClean}>
                    <span>🧹</span> Clean URLs
                </button>

                {!isProcessing && (
                    <button className={`${styles.controlBtn} ${styles.btnStart}`} onClick={handleStart} disabled={!domainInput.trim()}>
                        <span>▶️</span> Start Processing
                    </button>
                )}

                {isProcessing && !isPaused && (
                    <button className={`${styles.controlBtn} ${styles.btnPause}`} onClick={pauseProcessing}>
                        <span>⏸️</span> Pause
                    </button>
                )}

                {isProcessing && isPaused && (
                    <button className={`${styles.controlBtn} ${styles.btnResume}`} onClick={resumeProcessing}>
                        <span>▶️</span> Resume
                    </button>
                )}

                <button className={`${styles.controlBtn} ${styles.btnStop}`} onClick={stopProcessing} disabled={!isProcessing}>
                    <span>⏹️</span> Stop
                </button>
            </div>

            {/* Progress Section */}
            <div className={styles.progressSection}>
                <div className={styles.progressHeader}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontSize: '1.5rem' }}>📊</span>
                        <h3 style={{ fontSize: '1.25rem', fontWeight: 700, margin: 0 }}>Progress</h3>
                    </div>
                    <span style={{ color: '#6b7280', fontWeight: 500 }}>{speed} domains/min</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.9rem', fontWeight: 500 }}>
                    <span>{progressPercent}% Complete</span>
                    <span>ETA: {eta}</span>
                </div>

                <div className={styles.progressBarContainer}>
                    <div className={styles.progressBarFill} style={{ width: `${progressPercent}%` }}></div>
                </div>

                <div className={styles.progressStatsGrid}>
                    <div className={styles.progressCard}>
                        <span className={`${styles.pStatValue} ${styles.valTotal}`}>{total}</span>
                        <span className={styles.pStatLabel}>Total URLs</span>
                    </div>
                    <div className={styles.progressCard}>
                        <span className={`${styles.pStatValue} ${styles.valProcessed}`}>{processed}</span>
                        <span className={styles.pStatLabel}>Processed</span>
                    </div>
                    <div className={styles.progressCard}>
                        <span className={`${styles.pStatValue} ${styles.valFailed}`}>{failed}</span>
                        <span className={styles.pStatLabel}>Failed/Retry</span>
                    </div>
                    <div className={styles.progressCard}>
                        <span className={`${styles.pStatValue} ${styles.valFound}`}>{emailsFound}</span>
                        <span className={styles.pStatLabel}>Emails Found</span>
                    </div>
                    <div className={styles.progressCard}>
                        <span className={`${styles.pStatValue} ${styles.valExec}`}>{executives}</span>
                        <span className={styles.pStatLabel}>Executives</span>
                    </div>
                </div>
            </div>
        </div>
    );
}
