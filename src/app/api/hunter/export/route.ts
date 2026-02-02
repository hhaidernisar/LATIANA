import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

/**
 * POST /api/hunter/export
 * Export Hunter.io results in various formats
 * Body: {
 *   sessionId: string,
 *   format: 'csv' | 'xlsx' | 'pdf' | 'json' | 'vcf',
 *   columns?: string[],  // Optional: select specific columns
 *   executiveOnly?: boolean  // Optional: export only executives
 * }
 */
export async function POST(request: NextRequest) {
    try {
        const authSession = await getServerSession(authOptions);
        if (!authSession || !authSession.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const workspaceId = (authSession.user as any).workspaceId || authSession.user.id;

        // Parse body
        const body = await request.json();
        const { sessionId, format, columns, executiveOnly = false } = body;

        if (!sessionId || !format) {
            return NextResponse.json(
                { error: 'sessionId and format are required' },
                { status: 400 }
            );
        }

        // Validate format
        const validFormats = ['csv', 'xlsx', 'pdf', 'json', 'vcf'];
        if (!validFormats.includes(format)) {
            return NextResponse.json(
                { error: `Invalid format. Must be one of: ${validFormats.join(', ')}` },
                { status: 400 }
            );
        }

        // Fetch session with results
        const session = await prisma.hunterSession.findUnique({
            where: { id: sessionId },
            include: {
                results: {
                    where: executiveOnly ? { isExecutive: true } : undefined,
                    orderBy: { createdAt: 'desc' }
                }
            }
        });

        if (!session) {
            return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }

        // Verify workspace ownership
        if (session.workspaceId !== workspaceId) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        const results = session.results;

        if (results.length === 0) {
            return NextResponse.json(
                { error: 'No results to export' },
                { status: 400 }
            );
        }

        // Default columns if not specified
        const selectedColumns = columns || [
            'domain', 'email', 'firstName', 'lastName',
            'position', 'seniority', 'department', 'confidence'
        ];

        // Generate export based on format
        let fileContent: any;
        let contentType: string;
        let filename: string;
        const timestamp = new Date().toISOString().split('T')[0];

        switch (format) {
            case 'csv':
                const csvData = exportToCSV(results, selectedColumns);
                fileContent = csvData;
                contentType = 'text/csv';
                filename = `hunter_export_${timestamp}.csv`;
                break;

            case 'xlsx':
                const excelBuffer = exportToExcel(results, selectedColumns, session.name);
                fileContent = excelBuffer;
                contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
                filename = `hunter_export_${timestamp}.xlsx`;
                break;

            case 'pdf':
                const pdfBuffer = await exportToPDF(results, selectedColumns, session.name);
                fileContent = pdfBuffer;
                contentType = 'application/pdf';
                filename = `hunter_export_${timestamp}.pdf`;
                break;

            case 'json':
                const jsonData = exportToJSON(results, selectedColumns);
                fileContent = jsonData;
                contentType = 'application/json';
                filename = `hunter_export_${timestamp}.json`;
                break;

            case 'vcf':
                const vcfData = exportToVCard(results);
                fileContent = vcfData;
                contentType = 'text/vcard';
                filename = `hunter_contacts_${timestamp}.vcf`;
                break;

            default:
                return NextResponse.json({ error: 'Unsupported format' }, { status: 400 });
        }

        // Return file as download
        return new NextResponse(fileContent, {
            headers: {
                'Content-Type': contentType,
                'Content-Disposition': `attachment; filename="${filename}"`,
            },
        });
    } catch (error: any) {
        console.error('Error exporting Hunter data:', error);
        return NextResponse.json(
            { error: 'Internal server error', details: error.message },
            { status: 500 }
        );
    }
}

// Helper Functions

function exportToCSV(results: any[], columns: string[]): string {
    // Create header row
    const headers = columns.map(col => col.charAt(0).toUpperCase() + col.slice(1));

    // Create data rows
    const rows = results.map(result =>
        columns.map(col => {
            const value = result[col];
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

function exportToExcel(results: any[], columns: string[], sessionName: string): Buffer {
    // Prepare data
    const worksheetData = [
        // Header row
        columns.map(col => col.charAt(0).toUpperCase() + col.slice(1)),
        // Data rows
        ...results.map(result => columns.map(col => result[col] || ''))
    ];

    // Create workbook and worksheet
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);

    // Set column widths
    const columnWidths = columns.map(() => ({ wch: 15 }));
    worksheet['!cols'] = columnWidths;

    // Add worksheet to workbook
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Hunter Results');

    // Generate buffer
    const excelBuffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    return excelBuffer;
}

async function exportToPDF(results: any[], columns: string[], sessionName: string): Promise<Buffer> {
    const doc = new jsPDF();

    // Add title
    doc.setFontSize(16);
    doc.text(`Hunter.io Export - ${sessionName}`, 14, 15);

    doc.setFontSize(10);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 22);
    doc.text(`Total Results: ${results.length}`, 14, 27);

    // Prepare table data
    const headers = columns.map(col => col.charAt(0).toUpperCase() + col.slice(1));
    const rows = results.map(result => columns.map(col => result[col] || ''));

    // Add table
    autoTable(doc, {
        head: [headers],
        body: rows,
        startY: 32,
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [99, 102, 241], textColor: 255 },
        alternateRowStyles: { fillColor: [245, 247, 250] },
    });

    // Return as buffer
    return Buffer.from(doc.output('arraybuffer'));
}

function exportToJSON(results: any[], columns: string[]): string {
    // Filter results to only include selected columns
    const filteredResults = results.map(result => {
        const filtered: any = {};
        columns.forEach(col => {
            filtered[col] = result[col];
        });
        return filtered;
    });

    return JSON.stringify({
        exportDate: new Date().toISOString(),
        totalResults: results.length,
        results: filteredResults
    }, null, 2);
}

function exportToVCard(results: any[]): string {
    // Generate vCard for each result
    const vcards = results.map(result => {
        const lines: string[] = [];

        lines.push('BEGIN:VCARD');
        lines.push('VERSION:3.0');

        // Name
        if (result.firstName || result.lastName) {
            lines.push(`FN:${result.firstName || ''} ${result.lastName || ''}`.trim());
            lines.push(`N:${result.lastName || ''};${result.firstName || ''};;;`);
        }

        // Email
        if (result.email) {
            lines.push(`EMAIL;TYPE=INTERNET:${result.email}`);
        }

        // Organization
        if (result.domain) {
            lines.push(`ORG:${result.domain}`);
        }

        // Title
        if (result.position) {
            lines.push(`TITLE:${result.position}`);
        }

        // Phone
        if (result.phone) {
            lines.push(`TEL;TYPE=WORK:${result.phone}`);
        }

        // LinkedIn
        if (result.linkedin) {
            lines.push(`URL;TYPE=LinkedIn:${result.linkedin}`);
        }

        lines.push('END:VCARD');

        return lines.join('\r\n');
    });

    return vcards.join('\r\n\r\n');
}
