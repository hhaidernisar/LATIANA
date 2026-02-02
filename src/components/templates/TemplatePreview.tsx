import React from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Smartphone, Monitor, X } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

interface TemplatePreviewProps {
    isOpen: boolean;
    onClose: () => void;
    data: { subject: string; body: string };
}

export function TemplatePreview({ isOpen, onClose, data }: TemplatePreviewProps) {
    // Mock data for preview
    const mockData = {
        firstName: 'John',
        lastName: 'Doe',
        company: 'Acme Inc',
        jobTitle: 'CMO',
        city: 'New York',
        industry: 'Tech',
        custom1: 'Custom Value 1',
        custom2: 'Custom Value 2',
    };

    const substitute = (text: string) => {
        let result = text || '';
        Object.entries(mockData).forEach(([key, value]) => {
            const regex = new RegExp(`{{${key}}}`, 'g');
            result = result.replace(regex, value);
        });
        // Highlight unreplaced variables
        result = result.replace(/{{(.*?)}}/g, '<span class="bg-yellow-100 text-yellow-800 px-1 rounded border border-yellow-200">{{$1}}</span>');
        return result;
    };

    const previewSubject = substitute(data.subject);
    const previewBody = substitute(data.body).replace(/\n/g, '<br/>');

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-[700px] h-[80vh] flex flex-col p-0 overflow-hidden gap-0">
                <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                    <DialogTitle className="text-gray-900">Email Preview</DialogTitle>
                    <div className="flex items-center gap-2">
                        <span className="text-xs text-gray-400 mr-2">Preview with mock data</span>
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClose}>
                            <X className="h-4 w-4" />
                        </Button>
                    </div>
                </div>

                <div className="flex-1 overflow-hidden bg-gray-100 p-8 flex items-center justify-center">
                    <Tabs defaultValue="desktop" className="w-full h-full flex flex-col items-center">
                        <TabsList className="grid w-40 grid-cols-2 mb-4 bg-white/50 backdrop-blur border border-white/20">
                            <TabsTrigger value="desktop"><Monitor className="h-4 w-4" /></TabsTrigger>
                            <TabsTrigger value="mobile"><Smartphone className="h-4 w-4" /></TabsTrigger>
                        </TabsList>

                        <TabsContent value="desktop" className="w-full max-w-2xl h-full flex-1 mt-0">
                            <div className="bg-white rounded-lg shadow-xl h-full border border-gray-200 overflow-hidden flex flex-col">
                                <div className="bg-gray-50 px-6 py-4 border-b border-gray-100">
                                    <div className="space-y-1">
                                        <div className="flex gap-2 text-sm text-gray-500">
                                            <span className="font-medium text-gray-700 w-12 shrink-0">To:</span>
                                            <span>John Doe &lt;john@acme.com&gt;</span>
                                        </div>
                                        <div className="flex gap-2 text-sm text-gray-500">
                                            <span className="font-medium text-gray-700 w-12 shrink-0">Subject:</span>
                                            <span className="text-gray-900 font-medium" dangerouslySetInnerHTML={{ __html: previewSubject }}></span>
                                        </div>
                                    </div>
                                </div>
                                <div className="p-8 overflow-y-auto flex-1 font-sans text-gray-800 leading-relaxed">
                                    <div dangerouslySetInnerHTML={{ __html: previewBody }} />
                                </div>
                            </div>
                        </TabsContent>

                        <TabsContent value="mobile" className="h-full mt-0">
                            <div className="w-[320px] bg-white rounded-[40px] shadow-2xl h-full border-[8px] border-gray-900 overflow-hidden flex flex-col mx-auto relative">
                                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-6 bg-gray-900 rounded-b-xl z-10"></div>
                                <div className="bg-gray-50 px-4 py-8 border-b border-gray-100 pt-10">
                                    <div className="space-y-2">
                                        <h3 className="font-bold text-gray-900" dangerouslySetInnerHTML={{ __html: previewSubject }}></h3>
                                        <div className="flex items-center gap-2">
                                            <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-xs">JD</div>
                                            <div className="flex flex-col text-xs">
                                                <span className="font-semibold text-gray-900">John Doe</span>
                                                <span className="text-gray-500">to me</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div className="p-4 overflow-y-auto flex-1 font-sans text-sm leading-relaxed text-gray-800">
                                    <div dangerouslySetInnerHTML={{ __html: previewBody }} />
                                </div>
                            </div>
                        </TabsContent>
                    </Tabs>
                </div>
            </DialogContent>
        </Dialog>
    );
}
