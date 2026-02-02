'use client';

import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { Settings } from 'lucide-react';
import styles from '../email-finder.module.css';
import SettingsModal from './SettingsModal';

interface DashboardViewProps {
    stats: any;
    logs: any[];
    onAction: (action: string) => void;
}

export default function DashboardView({ stats, logs, onAction }: DashboardViewProps) {
    const containerVariants = {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { staggerChildren: 0.1 } }
    };

    const itemVariants = {
        hidden: { y: 20, opacity: 0 },
        visible: { y: 0, opacity: 1 }
    };

    const [showKeyManager, setShowKeyManager] = useState(false);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        return () => setMounted(false);
    }, []);

    // Use actual logs from props only
    const activityLogs = logs || [];

    const SettingsButton = (
        <button
            onClick={() => setShowKeyManager(true)}
            className="flex items-center justify-center w-10 h-10 rounded-full text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors mr-2"
            title="Email Finder Settings"
        >
            <Settings className="w-5 h-5" />
        </button>
    );

    return (
        <motion.div
            className={styles.dashboardContainer}
            variants={containerVariants}
            initial="hidden"
            animate="visible"
        >
            {showKeyManager && <SettingsModal onClose={() => setShowKeyManager(false)} />}
            {mounted && document.getElementById('header-actions') && createPortal(SettingsButton, document.getElementById('header-actions')!)}

            {/* Welcome Banner */}
            <motion.div className={styles.welcomeBanner} variants={itemVariants} style={{ position: 'relative' }}>
                <div className={styles.bannerContent}>
                    <h1>Welcome back! 👋</h1>
                    <p>Ready to find some emails today?</p>
                </div>

                <div className={styles.bannerStat}>
                    <span className={styles.bigStat}>{stats.totalEmails || 0}</span>
                    <span className={styles.statLabel}>Emails found today</span>
                </div>
            </motion.div>

            {/* Quick Stats Grid */}
            <motion.div className={styles.statsGrid} variants={itemVariants}>
                <div className={styles.statCard}>
                    <div className={styles.iconBox}>
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="12" cy="12" r="10" />
                            <circle cx="12" cy="12" r="3" />
                        </svg>
                    </div>
                    <div className={styles.statInfo}>
                        <div className={styles.statValue}>{stats.totalEmails || 0}</div>
                        <div className={styles.statLabel}>Total Emails</div>
                    </div>
                </div>
                <div className={styles.statCard}>
                    <div className={styles.iconBox}>
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="3" y="3" width="7" height="18" rx="1" />
                            <rect x="14" y="9" width="7" height="12" rx="1" />
                        </svg>
                    </div>
                    <div className={styles.statInfo}>
                        <div className={styles.statValue}>{stats.executivesFound || 0}</div>
                        <div className={styles.statLabel}>Executives</div>
                    </div>
                </div>
                <div className={styles.statCard}>
                    <div className={styles.iconBox}>
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="12" cy="12" r="10" />
                            <line x1="2" y1="12" x2="22" y2="12" />
                            <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                        </svg>
                    </div>
                    <div className={styles.statInfo}>
                        <div className={styles.statValue}>{stats.domainsSearched || 0}</div>
                        <div className={styles.statLabel}>Domains Searched</div>
                    </div>
                </div>
                <div className={styles.statCard}>
                    <div className={styles.iconBox}>
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
                        </svg>
                    </div>
                    <div className={styles.statInfo}>
                        <div className={styles.statValue}>{stats.activeKeys || 0}</div>
                        <div className={styles.statLabel}>Active API Keys</div>
                    </div>
                </div>
                <div className={styles.statCard}>
                    <div className={styles.iconBox}>
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="3" y="3" width="18" height="18" rx="2" />
                            <rect x="7" y="7" width="3" height="9" />
                            <rect x="14" y="7" width="3" height="9" />
                        </svg>
                    </div>
                    <div className={styles.statInfo}>
                        <div className={styles.statValue}>{stats.successRate || 100}%</div>
                        <div className={styles.statLabel}>Success Rate</div>
                    </div>
                </div>
            </motion.div>

            {/* Quick Actions */}
            <motion.div className={styles.section} variants={itemVariants}>
                <div className={styles.sectionHeader}>
                    <h3 className={styles.sectionTitle}>Quick Actions</h3>
                </div>
                <div className={styles.actionButtons}>
                    <button
                        className={`${styles.actionBtn} ${styles.primaryBtn}`}
                        onClick={() => onAction('new_search')}
                    >
                        <span>✦</span> New Search
                    </button>
                    <button
                        className={`${styles.actionBtn} ${styles.successBtn}`}
                        onClick={() => onAction('export')}
                    >
                        <span>📥</span> Export Results
                    </button>
                    <button
                        className={`${styles.actionBtn} ${styles.secondaryBtn}`}
                        onClick={() => onAction('manage_keys')}
                    >
                        <span>🔑</span> Manage API Keys
                    </button>
                </div>
            </motion.div>

            {/* Recent Activity */}
            <motion.div className={styles.section} variants={itemVariants}>
                <div className={styles.sectionHeader}>
                    <h3 className={styles.sectionTitleActivity}>
                        <span>📁</span> Recent Activity
                    </h3>
                    <button className={styles.clearBtn}>Clear</button>
                </div>
                <div className={styles.logConsole}>
                    {activityLogs.length === 0 ? (
                        <div className={styles.logEntry}>
                            <span className={styles.log_info}>[System] Ready to start processing...</span>
                        </div>
                    ) : (
                        activityLogs.map((log, i) => (
                            <div key={i} className={styles.logEntry}>
                                <span className={styles.timestamp}>[{log.timestamp}]</span>
                                {' '}
                                <span className={log.type === 'error' ? styles.log_error : styles.log_warning}>✕</span>
                                {' '}
                                <span className={log.type === 'error' ? styles.log_error : styles.log_warning}>
                                    {log.domain}:
                                </span>
                                {' '}
                                <span className={styles.log_info}>{log.message}</span>
                            </div>
                        ))
                    )}
                </div>
            </motion.div>
        </motion.div>
    );
}
