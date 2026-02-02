'use client';

import { useState, useRef } from 'react';
import { useEmailFinder } from '../context/EmailFinderContext';
import styles from '../email-finder.module.css';

interface SettingsModalProps {
    onClose: () => void;
}

type Tab = 'api_keys' | 'processing' | 'exclusions' | 'notifications' | 'data';

export default function SettingsModal({ onClose }: SettingsModalProps) {
    const {
        userData,
        addApiKeys,
        removeApiKey,
        updateSettings,
        addExclusions,
        removeExclusion
    } = useEmailFinder();

    const [activeTab, setActiveTab] = useState<Tab>('api_keys');
    const [inputKeys, setInputKeys] = useState('');
    const [inputExclusions, setInputExclusions] = useState('');
    const [validating, setValidating] = useState(false);

    // API Keys Logic
    const activeKeysCount = userData.apiKeys.filter(k => !k.hasError).length;
    const errorKeysCount = userData.apiKeys.filter(k => k.hasError).length;
    const totalRequests = userData.apiKeys.reduce((acc, k) => acc + (k.requestCount || 0), 0);

    const handleAddKeys = () => {
        const keys = inputKeys.split('\n').map(k => k.trim()).filter(k => k.length > 10);
        if (keys.length > 0) {
            addApiKeys(keys);
            setInputKeys('');
        }
    };

    const handleValidateAll = async () => {
        setValidating(true);
        // Simulation of validation for now as actual validation would be slow in loop
        // In real app, this would call a batch validate endpoint or loop through keys
        setTimeout(() => setValidating(false), 2000);
    };

    const handleClearAllKeys = () => {
        if (confirm('Delete ALL API keys?')) {
            // Need a clear all function or loop remove
            // For now, loop remove reverse
            for (let i = userData.apiKeys.length - 1; i >= 0; i--) {
                removeApiKey(i);
            }
        }
    };

    // Processing Logic
    const handleSettingChange = (key: string, value: any) => {
        updateSettings({ [key]: value });
    };

    // Exclusions Logic
    const handleAddExclusions = () => {
        const domains = inputExclusions.split('\n')
            .map(d => d.trim().toLowerCase())
            .filter(d => d && !d.includes(' ') && d.includes('.'));

        if (domains.length > 0) {
            addExclusions(domains);
            setInputExclusions('');
        }
    };

    return (
        <div style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000
        }}>
            <div style={{
                background: 'white', borderRadius: '16px', width: '800px', maxWidth: '95vw',
                boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)', height: '650px', display: 'flex', flexDirection: 'column', overflow: 'hidden'
            }}>
                {/* Header */}
                <div style={{ padding: '1.25rem 1.5rem', borderBottom: '1px solid #f3f4f6', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontSize: '1.25rem' }}>⚙️</span>
                        <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0, color: '#1f2937' }}>Settings</h2>
                    </div>
                    <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.25rem', cursor: 'pointer', color: '#6b7280' }}>✕</button>
                </div>

                {/* Tabs */}
                <div style={{ padding: '1rem 1.5rem', background: '#f9fafb', borderBottom: '1px solid #e5e7eb', display: 'flex', gap: '0.5rem', overflowX: 'auto' }}>
                    <button
                        className={activeTab === 'api_keys' ? styles.tabActive : styles.tabInactive}
                        onClick={() => setActiveTab('api_keys')}
                    >
                        🔑 API Keys
                    </button>
                    <button
                        className={activeTab === 'processing' ? styles.tabActive : styles.tabInactive}
                        onClick={() => setActiveTab('processing')}
                    >
                        ⚡ Processing
                    </button>
                    <button
                        className={activeTab === 'exclusions' ? styles.tabActive : styles.tabInactive}
                        onClick={() => setActiveTab('exclusions')}
                    >
                        🚫 Exclusions
                    </button>
                    <button
                        className={activeTab === 'notifications' ? styles.tabActive : styles.tabInactive}
                        onClick={() => setActiveTab('notifications')}
                    >
                        🔔 Notifications
                    </button>
                    <button
                        className={activeTab === 'data' ? styles.tabActive : styles.tabInactive}
                        onClick={() => setActiveTab('data')}
                    >
                        💾 Data
                    </button>
                </div>

                {/* Content */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '1.5rem' }}>

                    {/* API KEYS TAB */}
                    {activeTab === 'api_keys' && (
                        <div>
                            {/* Stats */}
                            <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem' }}>
                                <div className={styles.statBox}>
                                    <div className={styles.statLabel}>Total Keys</div>
                                    <div className={styles.statVal}>{userData.apiKeys.length}</div>
                                </div>
                                <div className={styles.statBox} style={{ color: '#15803d', borderColor: '#bbf7d0', background: '#f0fdf4' }}>
                                    <div className={styles.statLabel} style={{ color: '#166534' }}>Active</div>
                                    <div className={styles.statVal}>{activeKeysCount}</div>
                                </div>
                                <div className={styles.statBox} style={{ color: '#b91c1c', borderColor: '#fecaca', background: '#fef2f2' }}>
                                    <div className={styles.statLabel} style={{ color: '#991b1b' }}>With Errors</div>
                                    <div className={styles.statVal}>{errorKeysCount}</div>
                                </div>
                                <div className={styles.statBox} style={{ color: '#1d4ed8', borderColor: '#bfdbfe', background: '#eff6ff' }}>
                                    <div className={styles.statLabel} style={{ color: '#1e40af' }}>Total Requests</div>
                                    <div className={styles.statVal}>{totalRequests}</div>
                                </div>
                            </div>

                            {/* Add Keys */}
                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.5rem', color: '#374151' }}>Add API Keys (one per line)</label>
                                <textarea
                                    value={inputKeys}
                                    onChange={(e) => setInputKeys(e.target.value)}
                                    placeholder="Paste your Hunter.io API keys here..."
                                    className={styles.textarea}
                                    style={{ height: '100px', fontFamily: 'monospace' }}
                                />
                            </div>

                            {/* Action Buttons */}
                            <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.5rem' }}>
                                <button
                                    className={styles.btnAdd}
                                    onClick={handleAddKeys}
                                    disabled={!inputKeys.trim()}
                                >
                                    + Add Keys
                                </button>
                                <button
                                    className={styles.btnValidate}
                                    onClick={handleValidateAll}
                                    disabled={validating || userData.apiKeys.length === 0}
                                >
                                    {validating ? 'Validating...' : '🔍 Validate All'}
                                </button>
                                <button className={styles.btnRotate}>
                                    🔄 Rotate Keys
                                </button>
                                <button
                                    className={styles.btnClear}
                                    onClick={handleClearAllKeys}
                                    disabled={userData.apiKeys.length === 0}
                                >
                                    🗑️ Clear All
                                </button>
                            </div>

                            {/* Key List */}
                            <div style={{ border: '1px solid #e5e7eb', borderRadius: '8px', overflow: 'hidden' }}>
                                {userData.apiKeys.length === 0 ? (
                                    <div style={{ padding: '2rem', textAlign: 'center', color: '#6b7280', background: '#f9fafb' }}>
                                        No API keys added.
                                    </div>
                                ) : (
                                    userData.apiKeys.map((key, idx) => (
                                        <div key={idx} style={{
                                            padding: '0.75rem 1rem',
                                            borderBottom: '1px solid #f3f4f6',
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            background: key.hasError ? '#fef2f2' : 'white'
                                        }}>
                                            <div>
                                                <div style={{ fontFamily: 'monospace', fontWeight: 600, color: '#374151' }}>
                                                    {key.key.length > 20 ? `${key.key.substring(0, 15)}...${key.key.substring(key.key.length - 8)}` : key.key}
                                                </div>
                                                <div style={{ fontSize: '0.75rem', color: '#6b7280', marginTop: '2px', display: 'flex', gap: '0.75rem' }}>
                                                    <span>✓ {key.successCount || 0}</span>
                                                    <span>✕ {key.errorCount || 0}</span>
                                                    <span>📊 {key.requestCount || 0}</span>
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                {key.hasError ? (
                                                    <span style={{ fontSize: '0.7rem', padding: '2px 6px', background: '#fee2e2', color: '#dc2626', borderRadius: '4px', fontWeight: 600 }}>BAD</span>
                                                ) : (
                                                    <span style={{ fontSize: '0.7rem', padding: '2px 6px', background: '#dcfce7', color: '#16a34a', borderRadius: '4px', fontWeight: 600 }}>ACTIVE</span>
                                                )}
                                                <button onClick={() => removeApiKey(idx)} style={{ border: 'none', background: 'none', cursor: 'pointer', opacity: 0.5 }}>
                                                    🗑️
                                                </button>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}

                    {/* PROCESSING TAB */}
                    {activeTab === 'processing' && (
                        <div style={{ maxWidth: '700px' }}>
                            {/* Request Delay */}
                            <div className={styles.settingCard}>
                                <div className={styles.settingInfo}>
                                    <div className={styles.settingTitle}>Request Delay</div>
                                    <div className={styles.settingDesc}>Delay between API requests (milliseconds)</div>
                                </div>
                                <div className={styles.settingControl}>
                                    <input
                                        type="number"
                                        value={userData.settings.requestDelay}
                                        onChange={(e) => handleSettingChange('requestDelay', parseInt(e.target.value))}
                                        className={styles.settingInput}
                                        style={{ width: '80px' }}
                                    />
                                </div>
                            </div>

                            {/* Max Retries */}
                            <div className={styles.settingCard}>
                                <div className={styles.settingInfo}>
                                    <div className={styles.settingTitle}>Max Retries</div>
                                    <div className={styles.settingDesc}>Maximum retry attempts for failed requests</div>
                                </div>
                                <div className={styles.settingControl}>
                                    <input
                                        type="number"
                                        value={userData.settings.maxRetries}
                                        onChange={(e) => handleSettingChange('maxRetries', parseInt(e.target.value))}
                                        className={styles.settingInput}
                                        style={{ width: '80px' }}
                                    />
                                </div>
                            </div>

                            {/* Auto-pause on Errors */}
                            <div className={styles.settingCard}>
                                <div className={styles.settingInfo}>
                                    <div className={styles.settingTitle}>Auto-pause on Errors</div>
                                    <div className={styles.settingDesc}>Pause processing after consecutive errors</div>
                                </div>
                                <div className={styles.settingControl}>
                                    <label className={styles.switch}>
                                        <input
                                            type="checkbox"
                                            checked={userData.settings.autoPauseOnErrors ?? true}
                                            onChange={(e) => handleSettingChange('autoPauseOnErrors', e.target.checked)}
                                        />
                                        <span className={styles.slider}></span>
                                    </label>
                                </div>
                            </div>

                            {/* Skip Duplicates */}
                            <div className={styles.settingCard}>
                                <div className={styles.settingInfo}>
                                    <div className={styles.settingTitle}>Skip Duplicates</div>
                                    <div className={styles.settingDesc}>Automatically skip already processed domains</div>
                                </div>
                                <div className={styles.settingControl}>
                                    <label className={styles.switch}>
                                        <input
                                            type="checkbox"
                                            checked={userData.settings.skipDuplicates}
                                            onChange={(e) => handleSettingChange('skipDuplicates', e.target.checked)}
                                        />
                                        <span className={styles.slider}></span>
                                    </label>
                                </div>
                            </div>

                            {/* Smart Key Rotation */}
                            <div className={styles.settingCard}>
                                <div className={styles.settingInfo}>
                                    <div className={styles.settingTitle}>Smart Key Rotation</div>
                                    <div className={styles.settingDesc}>Automatically rotate API keys for better performance</div>
                                </div>
                                <div className={styles.settingControl}>
                                    <label className={styles.switch}>
                                        <input
                                            type="checkbox"
                                            checked={userData.settings.smartRotation}
                                            onChange={(e) => handleSettingChange('smartRotation', e.target.checked)}
                                        />
                                        <span className={styles.slider}></span>
                                    </label>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* EXCLUSIONS TAB */}
                    {activeTab === 'exclusions' && (
                        <div>
                            <div style={{ marginBottom: '1.5rem' }}>
                                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.5rem', color: '#374151' }}>Add Excluded Domains (one per line)</label>
                                <div style={{ display: 'flex', gap: '0.5rem' }}>
                                    <textarea
                                        value={inputExclusions}
                                        onChange={(e) => setInputExclusions(e.target.value)}
                                        placeholder="gmail.com&#10;yahoo.com..."
                                        className={styles.textarea}
                                        style={{ height: '80px', flex: 1 }}
                                    />
                                    <button className={styles.secondaryBtn} onClick={handleAddExclusions} disabled={!inputExclusions.trim()}>Add</button>
                                </div>
                            </div>

                            <div>
                                <h3 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '0.75rem' }}>
                                    Active Exclusions ({userData.exclusionList.length})
                                </h3>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                                    {userData.exclusionList.map((domain, i) => (
                                        <span key={i} style={{
                                            background: '#f3f4f6', padding: '4px 10px', borderRadius: '20px',
                                            fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px',
                                            border: '1px solid #e5e7eb'
                                        }}>
                                            {domain}
                                            <button
                                                onClick={() => removeExclusion(domain)}
                                                style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#ef4444', fontSize: '0.9rem', fontWeight: 700 }}
                                            >✕</button>
                                        </span>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
