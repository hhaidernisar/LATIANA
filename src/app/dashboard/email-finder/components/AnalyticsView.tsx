'use client';

import { useEmailFinder } from '../context/EmailFinderContext';
import styles from '../email-finder.module.css';
import { motion } from 'framer-motion';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
    PieChart, Pie, Cell
} from 'recharts';

interface AnalyticsViewProps {
    onBack: () => void;
}

export default function AnalyticsView({ onBack }: AnalyticsViewProps) {
    const { userData, processingStats } = useEmailFinder();

    // --- Prepare Data ---

    // 1. Department Distribution (Pie Chart)
    const deptMap = new Map<string, number>();
    userData.sessions.forEach(s => {
        s.results.forEach(r => {
            const dept = r.department || 'Other';
            deptMap.set(dept, (deptMap.get(dept) || 0) + 1);
        });
    });
    const deptData = Array.from(deptMap.entries())
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6); // Top 6

    // 2. Emails Found Over Time (Bar Chart) - Mocking dates for now as session dates might be sparse
    const activityData = userData.sessions.slice(0, 10).map(s => ({
        name: new Date(s.createdAt).toLocaleDateString(),
        emails: s.results.length,
        executives: s.stats.executives
    }));

    // Top Domains
    const topDomains = userData.sessions
        .flatMap(s => s.results)
        .reduce((acc, r) => {
            acc[r.domain] = (acc[r.domain] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);

    const topDomainsList = Object.entries(topDomains)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

    const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#3b82f6'];

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { staggerChildren: 0.1 } }
    };

    const itemVariants = {
        hidden: { y: 20, opacity: 0 },
        visible: { y: 0, opacity: 1 }
    };

    return (
        <motion.div
            className={styles.dashboardContainer}
            variants={containerVariants}
            initial="hidden"
            animate="visible"
        >
            <div className={styles.sectionHeader}>
                <h2 style={{ margin: 0, fontSize: '1.75rem' }}>📈 Analytics</h2>
            </div>

            {/* Top Stats Row */}
            <motion.div className={styles.statsGrid} variants={itemVariants}>
                <div className={styles.statCard}>
                    <div className={`${styles.statIcon} ${styles.iconPrimary}`}>📧</div>
                    <div className={styles.statValue}>{userData.totalEmailsFound}</div>
                    <div className={styles.statLabel}>Total Emails Found</div>
                </div>
                <div className={styles.statCard}>
                    <div className={`${styles.statIcon} ${styles.iconSuccess}`}>✅</div>
                    <div className={styles.statValue}>
                        {userData.totalEmailsFound > 0 ? Math.round((userData.totalEmailsFound / (userData.sessions.reduce((a, s) => a + s.stats.processed, 0) || 1)) * 100) : 0}%
                    </div>
                    <div className={styles.statLabel}>Success Rate</div>
                </div>
                <div className={styles.statCard}>
                    <div className={`${styles.statIcon} ${styles.iconWarning}`}>🔑</div>
                    <div className={styles.statValue}>{userData.apiKeys.reduce((a, k) => a + (k.requestCount || 0), 0)}</div>
                    <div className={styles.statLabel}>Total API Calls</div>
                </div>
                <div className={styles.statCard}>
                    <div className={`${styles.statIcon} ${styles.iconInfo}`}>⚡</div>
                    <div className={styles.statValue}>125</div>
                    <div className={styles.statLabel}>Avg. Speed/min</div>
                </div>
            </motion.div>

            {/* Charts Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '2rem', marginBottom: '2rem' }}>

                {/* Department Distribution */}
                <motion.div className={styles.dashboardCard} variants={itemVariants}>
                    <div className={styles.sectionHeader}>
                        <h3 style={{ margin: 0 }}>📊 Dept. Distribution</h3>
                    </div>
                    <div style={{ height: '300px' }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={deptData}
                                    cx="50%"
                                    cy="50%"
                                    labelLine={false}
                                    outerRadius={80}
                                    fill="#8884d8"
                                    dataKey="value"
                                    label={({ name, percent }) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}
                                >
                                    {deptData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length] || COLORS[0]} />
                                    ))}
                                </Pie>
                                <Tooltip />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </motion.div>

                {/* Activity History */}
                <motion.div className={styles.dashboardCard} variants={itemVariants}>
                    <div className={styles.sectionHeader}>
                        <h3 style={{ margin: 0 }}>📅 Search Activity</h3>
                    </div>
                    <div style={{ height: '300px' }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={activityData}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#9ca3af' }} />
                                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#9ca3af' }} />
                                <Tooltip cursor={{ fill: '#f9fafb' }} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }} />
                                <Bar dataKey="emails" fill="#6366f1" radius={[4, 4, 0, 0]} name="Emails" />
                                <Bar dataKey="executives" fill="#8b5cf6" radius={[4, 4, 0, 0]} name="Executives" />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </motion.div>
            </div>

            {/* Bottom Row - Top Domains & Key Performance */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '2rem' }}>

                {/* Top Domains */}
                <motion.div className={styles.dashboardCard} variants={itemVariants}>
                    <div className={styles.sectionHeader}>
                        <h3 style={{ margin: 0 }}>🏆 Top Domains</h3>
                    </div>
                    <div>
                        {topDomainsList.map((d, i) => (
                            <div key={d[0]} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 0', borderBottom: '1px solid #f3f4f6' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                    <span style={{ width: '24px', height: '24px', background: '#f3f4f6', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem', fontWeight: 600 }}>{i + 1}</span>
                                    <span style={{ fontWeight: 600 }}>{d[0]}</span>
                                </div>
                                <div style={{ fontWeight: 600, color: '#6366f1' }}>{d[1]} emails</div>
                            </div>
                        ))}
                        {topDomainsList.length === 0 && <p style={{ color: '#6b7280', textAlign: 'center', padding: '2rem' }}>No data available yet.</p>}
                    </div>
                </motion.div>

                {/* API Key Performance */}
                <motion.div className={styles.dashboardCard} variants={itemVariants}>
                    <div className={styles.sectionHeader}>
                        <h3 style={{ margin: 0 }}>🔑 Key Performance</h3>
                    </div>
                    <div>
                        {userData.apiKeys.slice(0, 5).map((k, i) => (
                            <div key={i} style={{ padding: '1rem 0', borderBottom: '1px solid #f3f4f6' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                    <span style={{ fontWeight: 600, fontFamily: 'monospace' }}>{k.key.slice(0, 10)}...</span>
                                    <span style={{ fontSize: '0.85rem', color: '#6b7280' }}>Reg: {new Date(k.addedAt).toLocaleDateString()}</span>
                                </div>
                                <div style={{ display: 'flex', width: '100%', height: '8px', background: '#f3f4f6', borderRadius: '4px', overflow: 'hidden' }}>
                                    <div style={{ width: `${(k.successCount / (k.requestCount || 1)) * 100}%`, background: '#10b981' }}></div>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.5rem', fontSize: '0.85rem' }}>
                                    <span>{k.successCount} Success</span>
                                    <span>{k.errorCount} Errors</span>
                                </div>
                            </div>
                        ))}
                        {userData.apiKeys.length === 0 && <p style={{ color: '#6b7280', textAlign: 'center', padding: '2rem' }}>No API keys added.</p>}
                    </div>
                </motion.div>
            </div>

        </motion.div>
    );
}
