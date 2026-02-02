'use client';

import { useState } from 'react';
import { useEmailFinder } from '../context/EmailFinderContext';
import styles from '../email-finder.module.css';
import SaveToListModal from './SaveToListModal';

interface ResultsViewProps {
    onBack: () => void;
}

export default function ResultsView({ onBack }: ResultsViewProps) {
    const { currentSession, saveCurrentSession, clearCurrentSessionResults, deleteResults } = useEmailFinder();
    const results = currentSession?.results || [];

    // Local State for filtering
    const [searchTerm, setSearchTerm] = useState('');
    const [filterSeniority, setFilterSeniority] = useState('');
    const [filterDept, setFilterDept] = useState('');
    const [filterConf, setFilterConf] = useState('');
    const [executivesOnly, setExecutivesOnly] = useState(false);
    const [selectedIds, setSelectedIds] = useState<Set<string | number>>(new Set());
    const [showSaveModal, setShowSaveModal] = useState(false);

    // Derived Data
    const filteredResults = results.filter(r => {
        const matchesSearch =
            r.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            r.domain?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            (r.firstName + ' ' + r.lastName).toLowerCase().includes(searchTerm.toLowerCase());

        const matchesSeniority = !filterSeniority || r.seniority?.toLowerCase() === filterSeniority.toLowerCase();
        const matchesDept = !filterDept || r.department?.toLowerCase() === filterDept.toLowerCase();
        const matchesConf = !filterConf || (r.confidence >= parseInt(filterConf));
        const matchesExec = executivesOnly
            ? ['ceo', 'founder', 'owner', 'partner', 'executive', 'director', 'vp', 'chief', 'head of', 'president'].some(k => r.position?.toLowerCase().includes(k))
            : true;

        return matchesSearch && matchesSeniority && matchesDept && matchesConf && matchesExec;
    });

    const handleSelectAll = () => {
        if (selectedIds.size === filteredResults.length && filteredResults.length > 0) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(filteredResults.map(r => r.id)));
        }
    };



    const toggleSelection = (id: string | number) => {
        const newSet = new Set(selectedIds);
        if (newSet.has(id)) newSet.delete(id);
        else newSet.add(id);
        setSelectedIds(newSet);
    };

    const handleDeleteResult = (id: string | number) => {
        deleteResults([id]);
        if (selectedIds.has(id)) {
            const newSet = new Set(selectedIds);
            newSet.delete(id);
            setSelectedIds(newSet);
        }
    };

    const handleDeleteSelected = () => {
        if (selectedIds.size === 0) return;
        if (confirm(`Delete ${selectedIds.size} selected results?`)) {
            deleteResults(Array.from(selectedIds));
            setSelectedIds(new Set());
        }
    };

    const handleExportCSV = (selectedOnly = false) => {
        const dataToExport = selectedOnly
            ? results.filter(r => selectedIds.has(r.id))
            : results;

        if (dataToExport.length === 0) return;

        const headers = ['Domain', 'Email', 'First Name', 'Last Name', 'Position', 'Seniority', 'Department', 'Confidence'];
        const rows = dataToExport.map(r => [
            r.domain, r.email, r.firstName, r.lastName, r.position, r.seniority, r.department, r.confidence
        ].map(v => `"${(v || '').toString().replace(/"/g, '""')}"`).join(','));

        const csv = [headers.join(','), ...rows].join('\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `email_results_${new Date().toISOString().split('T')[0]}${selectedOnly ? '_selected' : ''}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className={styles.resultsContainer}>
            {/* Header */}
            <div className={styles.resultsHeader}>
                <div className={styles.resultsTitle}>
                    <span className={styles.resultsDot}>●</span>
                    <h2>Results</h2>
                    <span className={styles.resultsBadge}>{results.length}</span>
                </div>
                <div className={styles.resultsActions}>
                    <button
                        className={styles.btnSaveHistory} // Reusing class for now, or rename to btnSaveList if CSS allows
                        onClick={() => setShowSaveModal(true)}
                        title="Save results to a contact list"
                        disabled={results.length === 0}
                    >
                        💾 Save to List
                    </button>
                    <button
                        className={styles.btnResetAll}
                        onClick={() => { if (confirm('Are you sure you want to delete ALL results? This cannot be undone.')) clearCurrentSessionResults(); }}
                        title="Delete all results"
                    >
                        🗑️ Reset All
                    </button>

                    <button className={styles.btnExport} onClick={() => handleExportCSV(false)}>
                        📥 Export
                    </button>
                </div>
            </div>

            {/* Filter Bar */}
            <div className={styles.resultsFilterBar}>
                <input
                    type="text"
                    className={styles.resultsSearchInput}
                    placeholder="Search emails, domains, name"
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                />

                <select
                    className={styles.resultsSelect}
                    value={filterSeniority}
                    onChange={e => setFilterSeniority(e.target.value)}
                >
                    <option value="">All Seniority</option>
                    <option value="executive">Executive</option>
                    <option value="senior">Senior</option>
                    <option value="director">Director</option>
                    <option value="manager">Manager</option>
                    <option value="junior">Junior</option>
                </select>

                <select
                    className={styles.resultsSelect}
                    value={filterDept}
                    onChange={e => setFilterDept(e.target.value)}
                >
                    <option value="">All Departments</option>
                    <option value="management">Management</option>
                    <option value="sales">Sales</option>
                    <option value="marketing">Marketing</option>
                    <option value="support">Support</option>
                    <option value="communication">Communication</option>
                    <option value="engineering">Engineering</option>
                    <option value="hr">HR</option>
                </select>

                <select
                    className={styles.resultsSelect}
                    value={filterConf}
                    onChange={e => setFilterConf(e.target.value)}
                >
                    <option value="">All Confidence</option>
                    <option value="90">90%+</option>
                    <option value="80">80%+</option>
                    <option value="70">70%+</option>
                    <option value="50">50%+</option>
                </select>

                <label className={styles.executivesCheckbox}>
                    <input
                        type="checkbox"
                        checked={executivesOnly}
                        onChange={e => setExecutivesOnly(e.target.checked)}
                    />
                    <span>Executives Only</span>
                </label>
            </div>

            {/* Bulk Actions */}
            <div className={styles.bulkActionsBar}>
                <button
                    className={styles.btnSelectAll}
                    onClick={handleSelectAll}
                >
                    {selectedIds.size === filteredResults.length && filteredResults.length > 0 ? '☑️ Deselect All' : '☑️ Select All'}
                </button>


                <button
                    className={styles.btnDeleteSelected}
                    disabled={selectedIds.size === 0}
                    onClick={handleDeleteSelected}
                >
                    🗑️ Delete Selected
                </button>
                <button
                    className={styles.btnExportSelected}
                    disabled={selectedIds.size === 0}
                    onClick={() => handleExportCSV(true)}
                >
                    📥 Export Selected
                </button>
                <button className={styles.btnAddTag} disabled={selectedIds.size === 0}>
                    🏷️ Add Tag
                </button>
            </div>

            {/* Table */}
            <div className={styles.resultsTableContainer}>
                <table className={styles.resultsTable}>
                    <thead>
                        <tr>
                            <th style={{ width: '40px' }}>
                                <input
                                    type="checkbox"
                                    className={styles.rowCheckbox}
                                    checked={filteredResults.length > 0 && selectedIds.size === filteredResults.length}
                                    onChange={handleSelectAll}
                                />
                            </th>
                            <th>DOMAIN</th>
                            <th>EMAIL</th>
                            <th>NAME</th>
                            <th>POSITION</th>
                            <th>SENIORITY</th>
                            <th>DEPT</th>
                            <th>CONF</th>
                            <th>ACTION</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredResults.length === 0 && (
                            <tr>
                                <td colSpan={9} className={styles.emptyTableCell}>
                                    {results.length === 0
                                        ? 'No results yet. Start a search to find emails.'
                                        : 'No results match your filters.'}
                                </td>
                            </tr>
                        )}
                        {filteredResults.map((r) => (
                            <tr key={r.id} className={selectedIds.has(r.id) ? styles.selectedRow : ''}>
                                <td>
                                    <input
                                        type="checkbox"
                                        className={styles.rowCheckbox}
                                        checked={selectedIds.has(r.id)}
                                        onChange={() => toggleSelection(r.id)}
                                    />
                                </td>
                                <td className={styles.domainCell}>{r.domain}</td>
                                <td className={styles.emailCell}>
                                    <a href={`mailto:${r.email}`}>{r.email}</a>
                                </td>
                                <td className={styles.nameCell}>
                                    {r.firstName || r.lastName ? `${r.firstName || ''} ${r.lastName || ''}`.trim() : '-'}
                                </td>
                                <td className={styles.positionCell}>{r.position || '-'}</td>
                                <td className={styles.seniorityCell}>{r.seniority || '-'}</td>
                                <td className={styles.deptCell}>{r.department || '-'}</td>
                                <td className={styles.confCell}>
                                    <span className={
                                        r.confidence >= 80 ? styles.confHigh :
                                            r.confidence >= 50 ? styles.confMedium :
                                                styles.confLow
                                    }>
                                        {r.confidence}%
                                    </span>
                                </td>
                                <td className={styles.actionCell}>
                                    <button
                                        className={styles.deleteRowBtn}
                                        onClick={() => handleDeleteResult(r.id)}
                                        title="Delete"
                                    >
                                        🗑️
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {showSaveModal && (
                <SaveToListModal
                    onClose={() => setShowSaveModal(false)}
                    resultsToSave={results.filter(r => selectedIds.size > 0 ? selectedIds.has(r.id) : true)}
                />
            )}
        </div>
    );
}
