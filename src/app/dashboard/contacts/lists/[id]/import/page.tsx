'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
    ArrowLeft,
    Upload,
    FileText,
    Table,
    ArrowRight,
    CheckCircle2,
    AlertCircle,
    Link as LinkIcon,
    Download,
    HelpCircle,
    Info // Added Info icon
} from 'lucide-react';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useSession } from 'next-auth/react';
import Papa from 'papaparse';
import { toast } from '@/lib/toast';

interface FieldMapping {
    csvColumn: string;
    property: string;
    enabled: boolean;
    sampleData: string[];
}

const PROPERTY_OPTIONS = [
    { value: 'email', label: 'Email', required: true },
    { value: 'firstName', label: 'First Name' },
    { value: 'lastName', label: 'Last Name' },
    { value: 'company', label: 'Company' },
    { value: 'jobTitle', label: 'Position' },
    { value: 'phone', label: 'Phone' },
    { value: 'linkedin', label: 'LinkedIn' },
    { value: 'department', label: 'Department' },
    { value: 'domain', label: 'Domain' },
    { value: 'confidence', label: 'Confidence' },
    { value: 'seniority', label: 'Seniority' },
    { value: 'custom', label: 'Custom Field' },
];

export default function ImportContactsPage() {
    const router = useRouter();
    const params = useParams();
    const listId = params.id as string;
    const { data: session } = useSession();
    const user = session?.user;

    const [activeTab, setActiveTab] = useState('upload');
    const [csvData, setCsvData] = useState<Record<string, string>[]>([]);
    const [mappings, setMappings] = useState<FieldMapping[]>([]);
    const [pasteContent, setPasteContent] = useState('');
    const [googleSheetUrl, setGoogleSheetUrl] = useState('');
    const [importing, setImporting] = useState(false);
    const [importProgress, setImportProgress] = useState(0);
    const [importResult, setImportResult] = useState<{ created: number; duplicates: number; errors: number } | null>(null);
    const [listName, setListName] = useState('');
    const [skipDuplicates, setSkipDuplicates] = useState(true);
    const [validateEmails, setValidateEmails] = useState(false);
    const [fileName, setFileName] = useState('');

    // Fetch list details
    useEffect(() => {
        const fetchList = async () => {
            if (!user || !listId) return;
            try {
                const response = await fetch(`/api/contact-lists/${listId}`);
                const data = await response.json();
                if (data.success) {
                    setListName(data.data.name);
                }
            } catch (error) {
                console.error('Error fetching list:', error);
            }
        };
        fetchList();
    }, [user, listId]);

    const processCSV = useCallback((data: Record<string, string>[]) => {
        setCsvData(data);

        // Auto-map columns
        const headers = Object.keys(data[0] || {});
        const autoMappings: FieldMapping[] = headers.map(header => {
            const lower = header.toLowerCase();
            let property = 'custom';

            if (lower.includes('email')) property = 'email';
            else if (lower.includes('first') && lower.includes('name')) property = 'firstName';
            else if (lower.includes('last') && lower.includes('name')) property = 'lastName';
            else if (lower === 'name') property = 'firstName';
            else if (lower.includes('company') || lower.includes('organization')) property = 'company';
            else if (lower.includes('title') || lower.includes('position')) property = 'jobTitle';
            else if (lower.includes('phone')) property = 'phone';
            else if (lower.includes('linkedin')) property = 'linkedin';
            else if (lower.includes('department')) property = 'department';
            else if (lower.includes('domain')) property = 'domain';
            else if (lower.includes('confidence')) property = 'confidence';
            else if (lower.includes('seniority')) property = 'seniority';

            // Get sample data (first 3 values)
            const sampleData = data.slice(0, 3).map(row => row[header] || '').filter(Boolean);

            return {
                csvColumn: header,
                property,
                enabled: property !== 'custom',
                sampleData,
            };
        });

        setMappings(autoMappings);
    }, []);

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setFileName(file.name);

        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: (results) => {
                processCSV(results.data as Record<string, string>[]);
            },
            error: (error) => {
                console.error('CSV parse error:', error);
            },
        });
    };

    const handleFileDrop = (e: React.DragEvent) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (!file || !file.name.endsWith('.csv')) return;

        setFileName(file.name);

        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: (results) => {
                processCSV(results.data as Record<string, string>[]);
            },
        });
    };

    const handlePasteCSV = () => {
        Papa.parse(pasteContent, {
            header: true,
            skipEmptyLines: true,
            complete: (results) => {
                processCSV(results.data as Record<string, string>[]);
            },
        });
    };

    const handleGoogleSheets = async () => {
        // Extract sheet ID from URL and fetch via public CSV export
        const match = googleSheetUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
        if (!match) {
            toast.error('Invalid Google Sheets URL', 'Please check the URL and try again');
            return;
        }

        const sheetId = match[1];
        const csvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv`;

        try {
            const response = await fetch(csvUrl);
            const text = await response.text();

            Papa.parse(text, {
                header: true,
                skipEmptyLines: true,
                complete: (results) => {
                    processCSV(results.data as Record<string, string>[]);
                },
            });
        } catch (error) {
            console.error('Error fetching Google Sheet:', error);
            alert('Failed to fetch Google Sheet. Make sure it is publicly accessible.');
        }
    };

    const toggleMapping = (index: number) => {
        setMappings(prev => prev.map((m, i) =>
            i === index ? { ...m, enabled: !m.enabled } : m
        ));
    };

    const updateMappingProperty = (index: number, property: string) => {
        setMappings(prev => prev.map((m, i) =>
            i === index ? { ...m, property } : m
        ));
    };

    const handleImport = async () => {
        if (!user) return;

        setImporting(true);
        setImportProgress(0);

        try {

            // Build contact objects from CSV using mappings
            const enabledMappings = mappings.filter(m => m.enabled);
            const emailMapping = enabledMappings.find(m => m.property === 'email');

            if (!emailMapping) {
                toast.validationError('Email field required', 'Please map the Email column to continue');
                setImporting(false);
                return;
            }

            const contacts = csvData
                .filter(row => row[emailMapping.csvColumn])
                .map(row => {
                    const contact: Record<string, string | null> = {};
                    enabledMappings.forEach(mapping => {
                        contact[mapping.property] = row[mapping.csvColumn] || null;
                    });
                    return contact;
                });

            // Simulate progress
            const progressInterval = setInterval(() => {
                setImportProgress(prev => Math.min(prev + 10, 90));
            }, 200);

            const response = await fetch('/api/contacts', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    contacts,
                    source: 'csv_import',
                    listId,
                    skipDuplicates,
                    validateEmails,
                }),
            });

            clearInterval(progressInterval);
            setImportProgress(100);

            const data = await response.json();
            if (data.success) {
                setImportResult(data.results);
                // Navigate to list after short delay
                setTimeout(() => {
                    router.push(`/dashboard/contacts/lists/${listId}`);
                }, 2000);
            }
        } catch (error) {
            console.error('Import error:', error);
        } finally {
            setImporting(false);
        }
    };

    const selectedCount = mappings.filter(m => m.enabled).length;
    const totalCount = mappings.length;

    return (
        <div className="max-w-6xl mx-auto py-8 animate-fadeIn space-y-8">
            {/* Header */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 p-8 sm:p-10 shadow-lg stagger-animate stagger-animate-1">
                <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                        <Button
                            variant="ghost"
                            className="text-white hover:bg-white/20 mb-4 pl-0"
                            onClick={() => router.back()}
                        >
                            <ArrowLeft className="h-4 w-4 mr-2" />
                            Back to List
                        </Button>
                        <h1 className="text-3xl font-bold text-white mb-2 flex items-center gap-3">
                            <Upload className="h-8 w-8 text-indigo-200" />
                            Import Contacts
                        </h1>
                        <p className="text-indigo-100 text-lg max-w-2xl">
                            Add contacts to <span className="font-semibold text-white bg-white/10 px-2 py-0.5 rounded">{listName || 'your list'}</span>.
                            We support CSV files and direct input.
                        </p>
                    </div>
                    {/* Stats/Info Pill */}
                    <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-xl p-4 flex gap-6 text-white">
                        <div className="border-r border-white/20 pr-6">
                            <p className="text-xs text-indigo-200 uppercase font-semibold">Total Fields</p>
                            <p className="text-2xl font-bold">{totalCount}</p>
                        </div>
                        <div>
                            <p className="text-xs text-indigo-200 uppercase font-semibold">Required</p>
                            <p className="text-2xl font-bold flex items-center gap-2">
                                Email <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            </p>
                        </div>
                    </div>
                </div>
                {/* Decoration */}
                <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-white/10 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-64 h-64 bg-black/10 rounded-full blur-3xl pointer-events-none" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Main Content */}
                <div className="lg:col-span-2 space-y-6 stagger-animate stagger-animate-2">
                    <Card className="border-indigo-100 shadow-sm overflow-hidden">
                        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                            <div className="bg-gray-50/50 border-b border-gray-100 p-2">
                                <TabsList className="w-full bg-white p-1 rounded-lg border border-gray-200 h-auto grid grid-cols-3 gap-1">
                                    {[
                                        { id: 'upload', label: 'Upload File', icon: Upload },
                                        { id: 'paste', label: 'Paste CSV', icon: FileText },
                                        { id: 'google', label: 'Google Sheets', icon: Table }
                                    ].map(tab => (
                                        <TabsTrigger
                                            key={tab.id}
                                            value={tab.id}
                                            className="data-[state=active]:bg-indigo-50 data-[state=active]:text-indigo-700 data-[state=active]:border-indigo-200 border border-transparent py-2.5 rounded-md transition-all"
                                        >
                                            <tab.icon className="h-4 w-4 mr-2" />
                                            {tab.label}
                                        </TabsTrigger>
                                    ))}
                                </TabsList>
                            </div>

                            <CardContent className="p-6">
                                {/* Upload File Tab */}
                                <TabsContent value="upload" className="m-0 focus-visible:ring-0">
                                    <div
                                        className="relative group border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-xl p-12 text-center cursor-pointer hover:border-indigo-500 hover:bg-indigo-50/30 transition-all duration-300"
                                        onDrop={handleFileDrop}
                                        onDragOver={(e) => e.preventDefault()}
                                        onClick={() => document.getElementById('file-upload')?.click()}
                                    >
                                        <div className="absolute inset-0 bg-indigo-500/5 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl" />
                                        <div className="relative z-10">
                                            <div className="h-16 w-16 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm group-hover:scale-110 transition-transform">
                                                <Upload className="h-8 w-8" />
                                            </div>
                                            <h3 className="text-xl font-bold text-gray-900 mb-2">
                                                Drag & Drop your CSV
                                            </h3>
                                            <p className="text-gray-500 mb-6 max-w-sm mx-auto">
                                                Or click to browse from your computer. Supports .csv files up to 50MB.
                                            </p>
                                            <Button variant="outline" className="border-indigo-200 text-indigo-700 hover:bg-indigo-50 hover:text-indigo-800">
                                                Browse Files
                                            </Button>
                                            {fileName && (
                                                <div className="mt-6 inline-flex items-center gap-2 bg-emerald-50 text-emerald-700 px-4 py-2 rounded-full border border-emerald-100 animate-in fade-in slide-in-from-bottom-2">
                                                    <CheckCircle2 className="h-4 w-4" />
                                                    <span className="font-medium">{fileName}</span>
                                                </div>
                                            )}
                                        </div>
                                        <input
                                            type="file"
                                            id="file-upload"
                                            accept=".csv"
                                            onChange={handleFileUpload}
                                            className="hidden"
                                        />
                                    </div>
                                </TabsContent>

                                {/* Paste CSV Tab */}
                                <TabsContent value="paste" className="m-0 space-y-4 focus-visible:ring-0">
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <label className="text-sm font-medium text-gray-700">Paste CSV Data</label>
                                            <span className="text-xs text-gray-400">Header row required</span>
                                        </div>
                                        <textarea
                                            value={pasteContent}
                                            onChange={(e) => setPasteContent(e.target.value)}
                                            placeholder={`Email,First Name,Last Name\njohn@example.com,John,Doe`}
                                            className="w-full h-64 p-4 border border-gray-200 rounded-xl font-mono text-sm resize-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all bg-gray-50/50 focus:bg-white"
                                        />
                                        <Button
                                            onClick={handlePasteCSV}
                                            disabled={!pasteContent.trim()}
                                            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white"
                                        >
                                            Process Data
                                        </Button>
                                    </div>
                                </TabsContent>

                                {/* Google Sheets Tab */}
                                <TabsContent value="google" className="m-0 space-y-6 focus-visible:ring-0">
                                    <div className="bg-blue-50/50 rounded-xl p-6 border border-blue-100">
                                        <h3 className="font-bold text-gray-900 mb-2 flex items-center gap-2">
                                            <Table className="h-5 w-5 text-blue-600" />
                                            Import from Google Sheets
                                        </h3>
                                        <p className="text-sm text-gray-600 mb-6">
                                            Paste a public Google Sheet URL to import directly. Ensure the first row contains headers.
                                        </p>
                                        <div className="flex gap-2">
                                            <Input
                                                value={googleSheetUrl}
                                                onChange={(e) => setGoogleSheetUrl(e.target.value)}
                                                placeholder="https://docs.google.com/spreadsheets/d/..."
                                                className="flex-1 border-blue-200 focus:border-blue-500 focus:ring-blue-500"
                                            />
                                            <Button onClick={handleGoogleSheets} disabled={!googleSheetUrl.trim()} className="bg-blue-600 hover:bg-blue-700">
                                                Import
                                            </Button>
                                        </div>
                                    </div>

                                    <div className="bg-amber-50 rounded-lg p-4 border border-amber-100 flex gap-3 text-amber-800 text-sm">
                                        <Info className="h-5 w-5 shrink-0 text-amber-600" />
                                        <div>
                                            <p className="font-semibold mb-1">Important:</p>
                                            <p>Sheet must be accessible to "Anyone with the link" for direct import.</p>
                                        </div>
                                    </div>
                                </TabsContent>
                            </CardContent>
                        </Tabs>
                    </Card>

                    {/* Field Mapping Section */}
                    {csvData.length > 0 && (
                        <Card className="border-indigo-100 shadow-md animate-in slide-in-from-bottom-4 fade-in duration-500">
                            <div className="h-1 bg-gradient-to-r from-emerald-400 to-teal-500" />
                            <CardContent className="p-6">
                                <div className="flex items-center justify-between mb-6">
                                    <div>
                                        <h3 className="text-lg font-bold text-gray-900">Map Columns</h3>
                                        <p className="text-sm text-gray-500">
                                            Match your CSV columns to contact properties.
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm bg-indigo-50 text-indigo-700 px-3 py-1 rounded-full font-medium">
                                            {selectedCount} Selected
                                        </span>
                                    </div>
                                </div>

                                <div className="border border-gray-200 rounded-xl overflow-hidden shadow-sm">
                                    <table className="w-full">
                                        <thead className="bg-gray-50/80">
                                            <tr>
                                                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Include</th>
                                                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">CSV Column</th>
                                                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Map To</th>
                                                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Preview</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 bg-white">
                                            {mappings.map((mapping, index) => (
                                                <tr key={index} className="hover:bg-gray-50/50 transition-colors">
                                                    <td className="px-6 py-4">
                                                        <input
                                                            type="checkbox"
                                                            checked={mapping.enabled}
                                                            onChange={() => toggleMapping(index)}
                                                            disabled={mapping.property === 'email'}
                                                            className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 h-4 w-4 cursor-pointer"
                                                        />
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <span className={`font-medium ${mapping.property === 'email' ? 'text-indigo-600' : 'text-gray-700'}`}>
                                                            {mapping.csvColumn}
                                                        </span>
                                                        {mapping.property === 'email' && (
                                                            <span className="ml-2 text-[10px] bg-red-100 text-red-600 px-1.5 py-0.5 rounded font-bold uppercase tracking-wide">Req</span>
                                                        )}
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <div className="flex items-center gap-2 text-sm text-gray-600 bg-gray-100 px-2 py-1 rounded w-fit">
                                                            <ArrowRight className="h-3 w-3 text-gray-400" />
                                                            <span className="font-mono text-indigo-600">{'{' + mapping.property + '}'}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <div className="space-y-1">
                                                            {mapping.sampleData.slice(0, 2).map((sample, i) => (
                                                                <p key={i} className="text-xs text-gray-500 truncate max-w-[150px]">{sample}</p>
                                                            ))}
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                <div className="mt-8 flex flex-col md:flex-row gap-6 p-6 bg-gray-50/50 rounded-xl border border-gray-100">
                                    <div className="flex-1 space-y-4">
                                        <h4 className="font-semibold text-gray-900 text-sm uppercase tracking-wider">Import Options</h4>
                                        <label className="flex items-start gap-3 cursor-pointer group">
                                            <div className="relative flex items-center">
                                                <input
                                                    type="checkbox"
                                                    checked={skipDuplicates}
                                                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                                                    className="peer h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                                                />
                                            </div>
                                            <div>
                                                <span className="font-medium text-gray-900 block group-hover:text-indigo-600 transition-colors">Skip Duplicates</span>
                                                <span className="text-xs text-gray-500">Prevent adding contacts that already exist in this list</span>
                                            </div>
                                        </label>

                                        <label className="flex items-start gap-3 cursor-pointer group">
                                            <div className="relative flex items-center">
                                                <input
                                                    type="checkbox"
                                                    checked={validateEmails}
                                                    onChange={(e) => setValidateEmails(e.target.checked)}
                                                    className="peer h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                                                />
                                            </div>
                                            <div>
                                                <span className="font-medium text-gray-900 block group-hover:text-indigo-600 transition-colors">Start Validation</span>
                                                <span className="text-xs text-gray-500">Automatically check email validity after import</span>
                                            </div>
                                        </label>
                                    </div>

                                    <div className="flex items-center justify-center md:justify-end md:w-1/3">
                                        <Button
                                            size="lg"
                                            onClick={handleImport}
                                            disabled={importing || !mappings.some(m => m.property === 'email' && m.enabled)}
                                            className="w-full md:w-auto bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white shadow-lg shadow-indigo-200 h-12 text-base font-bold transition-all hover:scale-105 active:scale-95"
                                        >
                                            {importing ? (
                                                <>
                                                    <div className="animate-spin h-5 w-5 border-2 border-white border-t-transparent rounded-full mr-2" />
                                                    Processing {importProgress}%
                                                </>
                                            ) : (
                                                <>
                                                    Run Import
                                                    <ArrowRight className="h-5 w-5 ml-2" />
                                                </>
                                            )}
                                        </Button>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    )}
                </div>

                {/* Sidebar Guide */}
                <div className="space-y-6 stagger-animate stagger-animate-3">
                    <Card className="bg-white border-indigo-100 shadow-sm">
                        <CardContent className="p-6">
                            <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
                                <HelpCircle className="h-5 w-5 text-indigo-600" />
                                Formatting Guide
                            </h3>
                            <div className="space-y-4 text-sm">
                                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                                    <p className="font-semibold text-gray-700 mb-1">Headers</p>
                                    <p className="text-gray-500 text-xs">Ensure your first row contains column names (e.g., Email, First Name).</p>
                                </div>
                                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                                    <p className="font-semibold text-gray-700 mb-1">Required Fields</p>
                                    <p className="text-gray-500 text-xs">Only <span className="font-mono text-indigo-600">Email</span> is strictly required for import.</p>
                                </div>
                                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                                    <p className="font-semibold text-gray-700 mb-1">Limits</p>
                                    <p className="text-gray-500 text-xs">Max 50MB per file. Duplicate emails in the same file will be skipped.</p>
                                </div>
                            </div>
                            <Button variant="outline" className="w-full mt-4 text-indigo-600 border-indigo-200 hover:bg-indigo-50">
                                <Download className="h-4 w-4 mr-2" />
                                Download Template
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            </div>

            {/* Import Stats Overlay or Modal could go here */}
        </div>
    );
}
