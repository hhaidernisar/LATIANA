import React, { useState } from 'react';
import {
    Search,
    MoreVertical,
    Edit,
    Trash2,
    Copy,
    FileText,
    Calendar,
    Filter
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmailTemplate } from '@prisma/client';
import { formatDistanceToNow } from 'date-fns';
import { motion, AnimatePresence } from 'framer-motion';

interface TemplateListProps {
    templates: EmailTemplate[];
    onEdit: (template: EmailTemplate) => void;
    onDelete: (id: string) => void;
    onDuplicate: (template: EmailTemplate) => void;
}

export function TemplateList({ templates, onEdit, onDelete, onDuplicate }: TemplateListProps) {
    const [search, setSearch] = useState('');
    const [filterCategory, setFilterCategory] = useState<string>('all');

    const filteredTemplates = templates.filter(t => {
        const matchesSearch = t.name.toLowerCase().includes(search.toLowerCase()) ||
            t.subject.toLowerCase().includes(search.toLowerCase());
        const matchesCategory = filterCategory === 'all' || t.category === filterCategory;
        return matchesSearch && matchesCategory;
    });

    const categories = Array.from(new Set(templates.map(t => t.category || 'custom')));

    return (
        <div className="space-y-4">
            {/* Toolbar */}
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-white p-3 rounded-xl border border-gray-100 shadow-sm">
                <div className="relative w-full sm:w-72">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <Input
                        placeholder="Search templates..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="pl-9 h-9 bg-gray-50 border-gray-200 focus:bg-white transition-all"
                    />
                </div>
                <div className="flex gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
                    <Button
                        variant={filterCategory === 'all' ? 'secondary' : 'ghost'}
                        size="sm"
                        onClick={() => setFilterCategory('all')}
                        className="text-xs"
                    >
                        All
                    </Button>
                    {categories.map(cat => (
                        <Button
                            key={cat}
                            variant={filterCategory === cat ? 'secondary' : 'ghost'}
                            size="sm"
                            onClick={() => setFilterCategory(cat)}
                            className="text-xs capitalize whitespace-nowrap"
                        >
                            {cat}
                        </Button>
                    ))}
                </div>
            </div>

            {/* List */}
            <div className="grid grid-cols-1 gap-4">
                <AnimatePresence>
                    {filteredTemplates.map((template) => (
                        <motion.div
                            key={template.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            layout
                            className="group relative bg-white rounded-xl border border-gray-100 p-4 shadow-sm hover:shadow-md transition-all duration-200 hover:border-orange-100"
                        >
                            <div className="flex items-start gap-4">
                                <div className="h-10 w-10 rounded-lg bg-orange-50 flex items-center justify-center shrink-0 group-hover:bg-orange-100 transition-colors">
                                    <FileText className="h-5 w-5 text-orange-500" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between mb-1">
                                        <h3 className="font-semibold text-gray-900 truncate pr-4">{template.name}</h3>
                                        <div className="flex items-center gap-2">
                                            {template.category && (
                                                <Badge variant="outline" className="text-xs font-normal capitalize bg-gray-50 text-gray-500 border-gray-200">
                                                    {template.category}
                                                </Badge>
                                            )}
                                        </div>
                                    </div>
                                    <p className="text-sm text-gray-500 truncate mb-3">
                                        <span className="font-medium text-gray-700">Subject:</span> {template.subject || '(No subject)'}
                                    </p>
                                    <div className="flex items-center gap-4 text-xs text-gray-400">
                                        <span className="flex items-center gap-1">
                                            <Calendar className="h-3 w-3" />
                                            {formatDistanceToNow(new Date(template.createdAt), { addSuffix: true })}
                                        </span>
                                        {/* Future: Add usage stats here */}
                                    </div>
                                </div>
                                <div className="flex items-center">
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="ghost" size="icon" className="h-8 w-8 text-gray-400 hover:text-gray-600">
                                                <MoreVertical className="h-4 w-4" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            <DropdownMenuItem onClick={() => onEdit(template)}>
                                                <Edit className="h-4 w-4 mr-2" />
                                                Edit
                                            </DropdownMenuItem>
                                            <DropdownMenuItem onClick={() => onDuplicate(template)}>
                                                <Copy className="h-4 w-4 mr-2" />
                                                Duplicate
                                            </DropdownMenuItem>
                                            <DropdownMenuItem
                                                onClick={() => onDelete(template.id)}
                                                className="text-red-600 focus:text-red-700 focus:bg-red-50"
                                            >
                                                <Trash2 className="h-4 w-4 mr-2" />
                                                Delete
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </div>
                        </motion.div>
                    ))}
                </AnimatePresence>

                {filteredTemplates.length === 0 && (
                    <div className="text-center py-12 bg-gray-50 rounded-xl border-dashed border-2 border-gray-200">
                        <FileText className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                        <h3 className="text-lg font-medium text-gray-900">No templates found</h3>
                        <p className="text-gray-500 mt-1">Try adjusting your search or create a new template.</p>
                    </div>
                )}
            </div>
        </div>
    );
}
