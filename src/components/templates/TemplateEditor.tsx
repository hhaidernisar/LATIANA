import React, { useState, useEffect, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { EmailTemplate } from '@prisma/client';
import { VariableInserter } from './VariableInserter';
import { X, Save, Eye } from 'lucide-react';

interface TemplateEditorProps {
    template?: EmailTemplate | null;
    onSave: (data: Partial<EmailTemplate>) => void;
    onCancel: () => void;
    onPreview: (data: { subject: string; body: string }) => void;
}

export function TemplateEditor({ template, onSave, onCancel, onPreview }: TemplateEditorProps) {
    const [name, setName] = useState(template?.name || '');
    const [subject, setSubject] = useState(template?.subject || '');
    const [body, setBody] = useState(template?.body || '');
    const [category, setCategory] = useState(template?.category || 'custom');

    // reset state when template changes
    useEffect(() => {
        if (template) {
            setName(template.name);
            setSubject(template.subject);
            setBody(template.body);
            setCategory(template.category || 'custom');
        } else {
            setName('');
            setSubject('');
            setBody('');
            setCategory('custom');
        }
    }, [template]);

    const handleSave = () => {
        onSave({
            name,
            subject,
            body,
            category
        });
    };

    const insertVariable = (variable: string, target: 'subject' | 'body') => {
        if (target === 'subject') {
            setSubject(prev => prev + ' ' + variable);
        } else {
            setBody(prev => prev + ' ' + variable);
        }
    };

    return (
        <div className="space-y-6 h-full flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
                <h2 className="text-xl font-bold text-gray-900">
                    {template ? 'Edit Template' : 'New Template'}
                </h2>
                <div className="flex items-center gap-2">
                    <Button variant="ghost" onClick={onCancel} size="sm">Cancel</Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onPreview({ subject, body })}
                        className="gap-2"
                    >
                        <Eye className="h-4 w-4" />
                        Preview
                    </Button>
                    <Button onClick={handleSave} className="bg-orange-600 hover:bg-orange-700 gap-2" size="sm">
                        <Save className="h-4 w-4" />
                        Save Template
                    </Button>
                </div>
            </div>

            <div className="space-y-4 flex-1 overflow-y-auto px-1">
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label htmlFor="tpl-name">Template Name</Label>
                        <Input
                            id="tpl-name"
                            placeholder="e.g. Initial Outreach - CEO"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="tpl-category">Category</Label>
                        <Input
                            id="tpl-category"
                            placeholder="e.g. cold-outreach"
                            value={category}
                            onChange={(e) => setCategory(e.target.value)}
                        />
                    </div>
                </div>

                <div className="space-y-2">
                    <div className="flex justify-between items-center">
                        <Label htmlFor="tpl-subject">Subject Line</Label>
                        <VariableInserter onInsert={(v) => insertVariable(v, 'subject')} />
                    </div>
                    <Input
                        id="tpl-subject"
                        placeholder="Subject line..."
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                        className="font-medium text-lg h-12"
                    />
                </div>

                <div className="space-y-2 flex-1 flex flex-col">
                    <div className="flex justify-between items-center">
                        <Label htmlFor="tpl-body">Email Body</Label>
                        <VariableInserter onInsert={(v) => insertVariable(v, 'body')} />
                    </div>
                    <Textarea
                        id="tpl-body"
                        placeholder="Hi {{firstName}}, ..."
                        value={body}
                        onChange={(e) => setBody(e.target.value)}
                        className="flex-1 min-h-[300px] font-sans text-base leading-relaxed p-4 resize-none focus-visible:ring-1"
                    />
                    <p className="text-xs text-gray-500 text-right">
                        Supports basic text. Use variables for personalization.
                    </p>
                </div>
            </div>
        </div>
    );
}
