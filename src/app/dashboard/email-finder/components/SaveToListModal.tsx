'use client';

import { useState, useEffect } from 'react';
import styles from '../email-finder.module.css';
import { useEmailFinder, EmailResult } from '../context/EmailFinderContext';

interface SaveToListModalProps {
    onClose: () => void;
    resultsToSave: EmailResult[];
}

interface ContactList {
    id: string;
    name: string;
    contactCount: number;
}

export default function SaveToListModal({ onClose, resultsToSave }: SaveToListModalProps) {
    const { showToast } = useEmailFinder();
    const [lists, setLists] = useState<ContactList[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedListId, setSelectedListId] = useState('');
    const [isCreatingNew, setIsCreatingNew] = useState(false);
    const [newListName, setNewListName] = useState('');
    const [saving, setSaving] = useState(false);

    // Fetch Lists
    useEffect(() => {
        const fetchLists = async () => {
            console.log('[SaveToListModal] Fetching lists...');
            try {
                const res = await fetch('/api/contact-lists?pageSize=100', {
                    credentials: 'include'
                });
                const data = await res.json();
                console.log('[SaveToListModal] Fetch response:', data);
                if (data.success) {
                    setLists(data.data);
                } else {
                    console.error('[SaveToListModal] Fetch failed:', data.error);
                }
            } catch (error) {
                console.error('Failed to fetch lists', error);
            } finally {
                setLoading(false);
            }
        };
        fetchLists();
    }, []);

    const handleSave = async () => {
        if ((!selectedListId && !isCreatingNew) || (isCreatingNew && !newListName.trim())) return;

        setSaving(true);
        try {
            let targetListId = selectedListId;
            let targetListName = '';

            // Create new list if needed
            if (isCreatingNew) {
                const createRes = await fetch('/api/contact-lists', {
                    method: 'POST',
                    credentials: 'include',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: newListName })
                });
                const createData = await createRes.json();
                if (!createData.success) throw new Error(createData.error || 'Failed to create list');
                targetListId = createData.data.id;
                targetListName = newListName;
            } else {
                const selectedList = lists.find(l => l.id === selectedListId);
                targetListName = selectedList?.name || 'your list';
            }

            // Prepare contacts for bulk import
            const contacts = resultsToSave.map(r => ({
                email: r.email,
                firstName: r.firstName,
                lastName: r.lastName,
                company: r.domain,
                position: r.position,
                linkedin: r.linkedin,
                phone: r.phone,
                source: 'email_finder'
            }));

            // Save to contacts API
            const saveRes = await fetch('/api/contacts', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    listId: targetListId,
                    contacts: contacts,
                    skipDuplicates: true
                })
            });

            if (!saveRes.ok) throw new Error('Failed to save contacts');

            const saveData = await saveRes.json();
            const created = saveData.results?.created || 0;
            const updated = saveData.results?.updated || 0;
            const skipped = saveData.results?.skipped || 0;

            showToast(
                `✅ Saved to "${targetListName}"! ${created} new, ${updated} updated${skipped > 0 ? `, ${skipped} skipped (duplicates)` : ''}`,
                'success',
                6000
            );
            onClose();

        } catch (error) {
            console.error('Save failed:', error);
            showToast(
                '✗ Failed to save contacts. Please try again.',
                'error',
                5000
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className={styles.modalOverlay} onClick={onClose}>
            <div className={styles.modalContent} onClick={(e) => e.stopPropagation()}>
                <div className={styles.modalHeader}>
                    <h2>💾 Save to Contact List</h2>
                    <button onClick={onClose} className={styles.closeBtn}>×</button>
                </div>

                <div className={styles.modalBody}>
                    <p style={{ marginBottom: '1.5rem', color: '#6b7280' }}>
                        Save <strong style={{ color: '#ea580c' }}>{resultsToSave.length}</strong> contacts to a list
                    </p>

                    {loading ? (
                        <div style={{ padding: '2rem', textAlign: 'center', color: '#6b7280' }}>
                            Loading lists...
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            {!isCreatingNew ? (
                                <>
                                    <div>
                                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, color: '#374151', fontSize: '0.9rem' }}>
                                            Select a list
                                        </label>
                                        <select
                                            className={styles.settingsSelect}
                                            value={selectedListId}
                                            onChange={e => setSelectedListId(e.target.value)}
                                            disabled={saving}
                                        >
                                            <option value="">Choose a list...</option>
                                            {lists.map(list => (
                                                <option key={list.id} value={list.id}>
                                                    {list.name} ({list.contactCount} contacts)
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div style={{ textAlign: 'center', padding: '0.5rem 0' }}>
                                        <span style={{ fontSize: '0.85rem', color: '#9ca3af' }}>or</span>
                                    </div>

                                    <button
                                        className={styles.secondaryBtn}
                                        style={{ width: '100%', padding: '0.75rem' }}
                                        onClick={() => setIsCreatingNew(true)}
                                        disabled={saving}
                                    >
                                        + Create New List
                                    </button>
                                </>
                            ) : (
                                <div>
                                    <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 600, color: '#374151', fontSize: '0.9rem' }}>
                                        New List Name
                                    </label>
                                    <input
                                        type="text"
                                        className={styles.settingsInput}
                                        placeholder="e.g., CEO Outreach Q1"
                                        value={newListName}
                                        onChange={e => setNewListName(e.target.value)}
                                        autoFocus
                                    />
                                    <button
                                        style={{
                                            marginTop: '0.5rem',
                                            fontSize: '0.85rem',
                                            color: '#6b7280',
                                            background: 'none',
                                            border: 'none',
                                            cursor: 'pointer',
                                            textDecoration: 'underline'
                                        }}
                                        onClick={() => setIsCreatingNew(false)}
                                    >
                                        ← Back to list selection
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className={styles.modalFooter}>
                    <button className={styles.btnCancel} onClick={onClose} disabled={saving}>
                        Cancel
                    </button>
                    <button
                        className={styles.btnSave}
                        onClick={handleSave}
                        disabled={saving || (isCreatingNew ? !newListName.trim() : !selectedListId)}
                    >
                        {saving ? 'Saving...' : 'Save Contacts'}
                    </button>
                </div>
            </div>
        </div>
    );
}
