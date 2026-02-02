'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    FileText,
    Plus,
    Search,
    Edit,
    Trash2,
    Copy,
    Info,
    Variable,
    MoreVertical,
    FolderOpen,
    Sparkles
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useSession } from 'next-auth/react';
import { Template } from '@/types';
import { toast } from 'sonner';

// Default contact fields
const defaultContactFields = [
    { key: 'firstName', label: 'First Name', value: '{{firstName}}' },
    { key: 'lastName', label: 'Last Name', value: '{{lastName}}' },
    { key: 'email', label: 'Email', value: '{{email}}' },
    { key: 'company', label: 'Company', value: '{{company}}' },
    { key: 'position', label: 'Job Title', value: '{{position}}' },
    { key: 'phone', label: 'Phone', value: '{{phone}}' },
    { key: 'website', label: 'Website', value: '{{website}}' },
    { key: 'linkedIn', label: 'LinkedIn', value: '{{linkedIn}}' },
    { key: 'location', label: 'Location', value: '{{location}}' },
    { key: 'industry', label: 'Industry', value: '{{industry}}' },
    { key: 'yourEmailName', label: 'Your Email Name', value: '{{yourEmailName}}' },
];

const CATEGORIES = [
    { value: 'outreach', label: 'Outreach' },
    { value: 'followup', label: 'Follow-up' },
    { value: 'introduction', label: 'Introduction' },
    { value: 'proposal', label: 'Proposal' },
    { value: 'custom', label: 'Custom' },
];

export default function TemplatesPage() {
    const { data: session } = useSession();
    const user = session?.user;
    const [templates, setTemplates] = useState<Template[]>([]);
    const [loading, setLoading] = useState(true);

    // Editor State
    const [isEditorOpen, setIsEditorOpen] = useState(false);
    const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
    const [formData, setFormData] = useState({
        name: '',
        subject: '',
        body: '',
        category: 'outreach'
    });
    const [formLoading, setFormLoading] = useState(false);

    // Variable Insertion State
    const [variablesDropdownOpen, setVariablesDropdownOpen] = useState<string | null>(null);
    const variablesRef = useRef<HTMLDivElement>(null);

    // Delete Dialog
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [templateToDelete, setTemplateToDelete] = useState<Template | null>(null);

    // Filter
    const [searchQuery, setSearchQuery] = useState('');

    const fetchTemplates = useCallback(async () => {
        if (!user) return;
        try {
            const response = await fetch('/api/templates');
            const data = await response.json();
            if (data.success) {
                setTemplates(data.data);
            }
        } catch (error) {
            console.error('Error fetching templates:', error);
            toast.error('Failed to load templates');
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        fetchTemplates();
    }, [fetchTemplates]);

    // Close variable dropdown on click outside
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (variablesRef.current && !variablesRef.current.contains(event.target as Node)) {
                setVariablesDropdownOpen(null);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

    const openEditor = (template?: Template) => {
        if (template) {
            setEditingTemplate(template);
            setFormData({
                name: template.name,
                subject: template.subject,
                body: template.body,
                category: template.category || 'outreach'
            });
        } else {
            setEditingTemplate(null);
            setFormData({
                name: '',
                subject: '',
                body: '',
                category: 'outreach'
            });
        }
        setIsEditorOpen(true);
    };

    const handleSave = async () => {
        if (!formData.name || !formData.body) {
            toast.error('Please fill in template name and body');
            return;
        }

        setFormLoading(true);
        try {
            const method = editingTemplate ? 'PUT' : 'POST';
            const body = editingTemplate ? { ...formData, id: editingTemplate.id } : formData;

            const response = await fetch('/api/templates', {
                method,
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body),
            });

            const result = await response.json();
            if (result.success) {
                toast.success(editingTemplate ? 'Template updated' : 'Template created');
                setIsEditorOpen(false);
                fetchTemplates();
            } else {
                toast.error(result.error || 'Failed to save template');
            }
        } catch (error) {
            console.error('Error saving template:', error);
            toast.error('An error occurred');
        } finally {
            setFormLoading(false);
        }
    };

    const promptDelete = (template: Template) => {
        setTemplateToDelete(template);
        setIsDeleteOpen(true);
    };

    const handleDelete = async () => {
        if (!templateToDelete) return;
        try {
            const response = await fetch(`/api/templates?id=${templateToDelete.id}`, {
                method: 'DELETE',
            });
            if (response.ok) {
                toast.success('Template deleted');
                fetchTemplates();
                setIsDeleteOpen(false);
                setTemplateToDelete(null);
            } else {
                toast.error('Failed to delete template');
            }
        } catch (error) {
            toast.error('Failed to delete template');
        }
    };

    const handleDuplicate = async (template: Template) => {
        try {
            const response = await fetch('/api/templates', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    name: `${template.name} (Copy)`,
                    subject: template.subject,
                    body: template.body,
                    category: template.category
                }),
            });
            if (response.ok) {
                toast.success('Template duplicated');
                fetchTemplates();
            }
        } catch (error) {
            toast.error('Failed to duplicate');
        }
    };

    const insertVariable = (field: 'subject' | 'body', variable: string) => {
        const value = formData[field];
        // Simple append for now, ideally insert at cursor position but that requires ref to input
        // Since we are using simple state binding, we just append or use a better text editor in future
        setFormData(prev => ({
            ...prev,
            [field]: prev[field] + variable
        }));
        setVariablesDropdownOpen(null);
        toast.info('Variable added to end of text (cursor support coming soon)');
    };

    const filteredTemplates = templates.filter(t =>
        t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.subject.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-8 animate-fadeIn h-full flex flex-col">
            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-gray-900">Email Templates</h1>
                    <p className="text-gray-500 mt-2">Manage your outreach templates and snippets.</p>
                </div>
                <Button onClick={() => openEditor()} className="bg-indigo-600 hover:bg-indigo-700">
                    <Plus className="h-4 w-4 mr-2" />
                    New Template
                </Button>
            </div>

            {/* Search and Filters */}
            <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                    placeholder="Search templates..."
                    className="pl-10 max-w-md"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />
            </div>

            {/* Templates Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredTemplates.map((template) => (
                    <Card key={template.id} className="hover:shadow-md transition-shadow cursor-pointer group flex flex-col h-full" onClick={() => openEditor(template)}>
                        <CardHeader className="pb-2">
                            <div className="flex justify-between items-start">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <Badge variant="secondary" className="text-xs font-normal">
                                            {template.category || 'General'}
                                        </Badge>
                                    </div>
                                    <CardTitle className="text-lg line-clamp-1 group-hover:text-indigo-600 transition-colors">
                                        {template.name}
                                    </CardTitle>
                                </div>
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-8 w-8 -mt-2 -mr-2 text-gray-400 group-hover:text-gray-600" onClick={(e) => e.stopPropagation()}>
                                            <MoreVertical className="h-4 w-4" />
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        <DropdownMenuItem onClick={(e) => { e.stopPropagation(); handleDuplicate(template); }}>
                                            <Copy className="h-4 w-4 mr-2" /> Duplicate
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onClick={(e) => { e.stopPropagation(); promptDelete(template); }} className="text-red-600">
                                            <Trash2 className="h-4 w-4 mr-2" /> Delete
                                        </DropdownMenuItem>
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-2 flex-grow">
                            <p className="text-sm font-medium text-gray-700 line-clamp-1">Subject: {template.subject}</p>
                            <p className="text-sm text-gray-500 line-clamp-3">{template.body}</p>
                        </CardContent>
                        <CardFooter className="pt-2 border-t border-gray-100 mt-auto text-xs text-gray-400 flex justify-between">
                            <span>Used {template.usageCount || 0} times</span>
                            {/* <span>Created {new Date(template.createdAt).toLocaleDateString()}</span> */}
                        </CardFooter>
                    </Card>
                ))}
            </div>

            {filteredTemplates.length === 0 && !loading && (
                <div className="text-center py-12 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                    <FileText className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                    <h3 className="text-lg font-medium text-gray-900">No templates found</h3>
                    <p className="text-gray-500 mt-1">Get started by creating your first email template.</p>
                </div>
            )}

            {/* Editor Dialog */}
            <Dialog open={isEditorOpen} onOpenChange={(open) => { if (!open && !formLoading) setIsEditorOpen(false); }}>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{editingTemplate ? 'Edit Template' : 'Create Template'}</DialogTitle>
                        <DialogDescription>
                            Create personalized email templates with dynamic variables.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Template Name</label>
                                <Input
                                    placeholder="e.g., Initial Outreach - CEO"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium">Category</label>
                                <Select
                                    value={formData.category}
                                    onValueChange={(val) => setFormData({ ...formData, category: val })}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select category" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {CATEGORIES.map(c => (
                                            <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        <div className="space-y-2">
                            <div className="flex items-center justify-between mb-1 relative">
                                <div className="flex flex-col gap-1">
                                    <label className="text-sm font-medium">Subject Line</label>
                                    <span className="text-xs text-gray-500">Optional for follow-up templates</span>
                                </div>
                                <div className="relative">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-8 text-xs"
                                        onClick={() => setVariablesDropdownOpen(variablesDropdownOpen === 'subject' ? null : 'subject')}
                                    >
                                        <Variable className="h-3 w-3 mr-1" />
                                        Variables
                                    </Button>

                                    {variablesDropdownOpen === 'subject' && (
                                        <div
                                            ref={variablesRef}
                                            className="absolute right-0 top-full mt-1 w-64 bg-white rounded-lg shadow-lg border border-gray-200 z-50 overflow-hidden"
                                        >
                                            <div className="p-2 max-h-60 overflow-y-auto space-y-1">
                                                {defaultContactFields.map((field) => (
                                                    <button
                                                        key={field.key}
                                                        className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100 rounded-md transition-colors flex items-center justify-between group"
                                                        onClick={() => insertVariable('subject', field.value)}
                                                    >
                                                        <span className="text-gray-700">{field.label}</span>
                                                        <span className="text-xs text-gray-400 font-mono group-hover:text-indigo-500">
                                                            {field.value}
                                                        </span>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                            <Input
                                placeholder="e.g., Quick question for {{firstName}}"
                                value={formData.subject}
                                onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                            />
                        </div>

                        <div className="space-y-2">
                            <div className="flex items-center justify-between mb-1 relative">
                                <label className="text-sm font-medium">Email Body</label>
                                <div className="relative">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-8 text-xs"
                                        onClick={() => setVariablesDropdownOpen(variablesDropdownOpen === 'body' ? null : 'body')}
                                    >
                                        <Variable className="h-3 w-3 mr-1" />
                                        Variables
                                    </Button>

                                    {variablesDropdownOpen === 'body' && (
                                        <div
                                            ref={variablesRef}
                                            className="absolute right-0 top-full mt-1 w-64 bg-white rounded-lg shadow-lg border border-gray-200 z-50 overflow-hidden"
                                        >
                                            <div className="p-2 max-h-60 overflow-y-auto space-y-1">
                                                {defaultContactFields.map((field) => (
                                                    <button
                                                        key={field.key}
                                                        className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100 rounded-md transition-colors flex items-center justify-between group"
                                                        onClick={() => insertVariable('body', field.value)}
                                                    >
                                                        <span className="text-gray-700">{field.label}</span>
                                                        <span className="text-xs text-gray-400 font-mono group-hover:text-indigo-500">
                                                            {field.value}
                                                        </span>
                                                    </button>
                                                ))}
                                            </div>
                                            <div className="p-3 bg-gray-50 border-t border-gray-100">
                                                <div className="flex items-start gap-2 text-xs text-blue-600 bg-blue-50 p-2 rounded border border-blue-100">
                                                    <Info className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
                                                    <div>
                                                        <span className="font-semibold block mb-0.5">Spintax Supported</span>
                                                        Use type {"{Hello|Hi|Hey}"} to vary your greeting.
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                            <Textarea
                                placeholder="Hi {{firstName}},&#10;&#10;I came across {{company}} and..."
                                value={formData.body}
                                onChange={(e) => setFormData({ ...formData, body: e.target.value })}
                                rows={12}
                                className="font-mono text-sm"
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsEditorOpen(false)} disabled={formLoading}>
                            Cancel
                        </Button>
                        <Button onClick={handleSave} loading={formLoading}>
                            {editingTemplate ? 'Save Changes' : 'Create Template'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation Dialog */}
            <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Template</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete &quot;{templateToDelete?.name}&quot;? This action cannot be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setIsDeleteOpen(false)}>
                            Cancel
                        </Button>
                        <Button variant="destructive" onClick={handleDelete}>
                            Delete Template
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
