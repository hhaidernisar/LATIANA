/**
 * Helper utilities for Hunter.io Pro exports
 * Supports CSV, Excel, PDF, JSON, and vCard formats
 */

export interface HunterResult {
    domain: string;
    email: string;
    firstName?: string;
    lastName?: string;
    position?: string;
    seniority?: string;
    department?: string;
    confidence?: number;
    phone?: string;
    linkedin?: string;
    twitter?: string;
    isExecutive?: boolean;
}

/**
 * Export results to CSV format
 */
export function exportToCSV(results: HunterResult[], columns: string[]): string {
    // Create header row
    const headers = columns.map(col =>
        col.charAt(0).toUpperCase() + col.slice(1).replace(/([A-Z])/g, ' $1')
    );

    // Create data rows
    const rows = results.map(result =>
        columns.map(col => {
            const value = result[col as keyof HunterResult];
            if (value === null || value === undefined) return '';

            // Escape quotes and wrap in quotes if contains comma or quote
            const stringValue = String(value);
            if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
                return `"${stringValue.replace(/"/g, '""')}"`;
            }
            return stringValue;
        })
    );

    // Combine into CSV
    return [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
}

/**
 * Download a file from the browser
 */
export function downloadFile(content: string | Blob, filename: string, mimeType: string = 'text/plain') {
    const blob = typeof content === 'string'
        ? new Blob([content], { type: mimeType })
        : content;

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

/**
 * Format column data for display
 */
export function formatColumnValue(value: any, column: string): string {
    if (value === null || value === undefined) return 'N/A';

    switch (column) {
        case 'confidence':
            return `${value}%`;
        case 'isExecutive':
            return value ? 'Yes' : 'No';
        case 'email':
        case 'linkedin':
        case 'twitter':
            return value;
        default:
            return String(value);
    }
}

/**
 * Get column display name
 */
export function getColumnDisplayName(column: string): string {
    const displayNames: Record<string, string> = {
        domain: 'Domain',
        email: 'Email',
        firstName: 'First Name',
        lastName: 'Last Name',
        position: 'Position',
        seniority: 'Seniority',
        department: 'Department',
        confidence: 'Confidence',
        phone: 'Phone',
        linkedin: 'LinkedIn',
        twitter: 'Twitter',
        isExecutive: 'Executive'
    };

    return displayNames[column] || column;
}

/**
 * Generate filename with timestamp
 */
export function generateFilename(prefix: string, extension: string): string {
    const timestamp = new Date().toISOString().split('T')[0];
    return `${prefix}_${timestamp}.${extension}`;
}
