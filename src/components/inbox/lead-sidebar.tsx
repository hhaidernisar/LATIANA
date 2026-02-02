
import React from 'react';
import {
    User,
    Building2,
    Link as LinkIcon,
    Phone,
    MapPin,
    Calendar,
    History,
    MoreHorizontal,
    ExternalLink
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

interface LeadSidebarProps {
    contact: any; // Type strictly later
    onStatusChange: (newStatus: string) => void;
    isLoading?: boolean;
}

export function LeadSidebar({ contact, onStatusChange, isLoading = false }: LeadSidebarProps) {
    if (!contact) {
        return (
            <div className="flex flex-col items-center justify-center h-full text-gray-400 p-6 text-center">
                <User className="h-12 w-12 mb-4 opacity-20" />
                <p>Select a conversation with a recognized contact to view details.</p>
            </div>
        );
    }

    const campaignContact = contact.campaignContacts?.[0];
    const currentStatus = campaignContact?.status || 'new';

    return (
        <div className="h-full flex flex-col bg-white border-l border-gray-200 w-full">
            {/* Header Profile */}
            <div className="p-6 border-b border-gray-100 flex flex-col items-center text-center">
                <Avatar className="h-20 w-20 mb-3 ring-4 ring-indigo-50">
                    <AvatarFallback className="text-2xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white">
                        {contact.firstName?.[0] || contact.email?.[0]?.toUpperCase()}
                    </AvatarFallback>
                </Avatar>

                <h2 className="text-lg font-bold text-gray-900">
                    {contact.firstName} {contact.lastName}
                </h2>
                <p className="text-sm text-gray-500 mb-4">{contact.email}</p>

                {/* Status Dropdown - The Deal Closer */}
                <div className="w-full">
                    <label className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1.5 block text-left">
                        Lead Status
                    </label>
                    <Select value={currentStatus} onValueChange={onStatusChange} disabled={isLoading}>
                        <SelectTrigger className={`w-full font-medium ${currentStatus === 'meeting_booked' ? 'bg-green-50 border-green-200 text-green-700' :
                                currentStatus === 'interested' ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : ''
                            }`}>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="new">New Lead</SelectItem>
                            <SelectItem value="interested">Interested ⭐</SelectItem>
                            <SelectItem value="meeting_booked">Meeting Booked 📅</SelectItem>
                            <SelectItem value="not_interested">Not Interested</SelectItem>
                            <SelectItem value="check_later">Check Later</SelectItem>
                            <SelectItem value="dnc">Do Not Contact</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>

            {/* Details Tabs */}
            <Tabs defaultValue="details" className="flex-1 flex flex-col min-h-0">
                <div className="px-4 pt-2">
                    <TabsList className="w-full grid grid-cols-2">
                        <TabsTrigger value="details">Details</TabsTrigger>
                        <TabsTrigger value="activity">Activity</TabsTrigger>
                    </TabsList>
                </div>

                <div className="flex-1 overflow-y-auto p-4 md:p-6 min-h-0">
                    <TabsContent value="details" className="mt-0 space-y-6">

                        {/* Work Info */}
                        <div className="space-y-3">
                            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Professional</h3>
                            <div className="space-y-3">
                                <div className="group">
                                    <label className="text-xs text-gray-500 mb-1 block">Job Title</label>
                                    <div className="flex items-center gap-2">
                                        <Building2 className="h-4 w-4 text-gray-400" />
                                        <Input
                                            value={contact.jobTitle || ''}
                                            readOnly
                                            className="h-8 bg-transparent border-transparent hover:border-gray-200 transition-all px-2 shadow-none -ml-2 font-medium text-gray-800"
                                            placeholder="-- "
                                        />
                                    </div>
                                </div>
                                <div className="group">
                                    <label className="text-xs text-gray-500 mb-1 block">Company</label>
                                    <div className="flex items-center gap-2">
                                        <Building2 className="h-4 w-4 text-gray-400" />
                                        <Input
                                            value={contact.company || ''}
                                            readOnly
                                            className="h-8 bg-transparent border-transparent hover:border-gray-200 transition-all px-2 shadow-none -ml-2 font-medium text-gray-800"
                                            placeholder="-- "
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <Separator />

                        {/* Socials */}
                        <div className="space-y-3">
                            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Social & Web</h3>
                            <div className="flex flex-col gap-2">
                                {contact.linkedinUrl && (
                                    <a href={contact.linkedinUrl} target="_blank" rel="noopener noreferrer"
                                        className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 text-sm text-gray-700 group transition-colors border border-transparent hover:border-gray-100">
                                        <div className="bg-[#0077b5] p-1 rounded">
                                            <LinkIcon className="h-3 w-3 text-white" />
                                        </div>
                                        <span className="flex-1 truncate">LinkedIn Profile</span>
                                        <ExternalLink className="h-3 w-3 text-gray-300 group-hover:text-gray-500" />
                                    </a>
                                )}
                                {contact.website && (
                                    <a href={contact.website} target="_blank" rel="noopener noreferrer"
                                        className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 text-sm text-gray-700 group transition-colors border border-transparent hover:border-gray-100">
                                        <div className="bg-gray-200 p-1 rounded">
                                            <LinkIcon className="h-3 w-3 text-gray-600" />
                                        </div>
                                        <span className="flex-1 truncate">Company Website</span>
                                        <ExternalLink className="h-3 w-3 text-gray-300 group-hover:text-gray-500" />
                                    </a>
                                )}
                                {!contact.linkedinUrl && !contact.website && (
                                    <p className="text-sm text-gray-400 italic px-2">No links available</p>
                                )}
                            </div>
                        </div>

                        <Separator />

                        {/* Contact Info */}
                        <div className="space-y-3">
                            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Contact Data</h3>
                            <div className="space-y-3">
                                <div>
                                    <label className="text-xs text-gray-500 mb-1 block">Phone</label>
                                    <div className="flex items-center gap-2">
                                        <Phone className="h-4 w-4 text-gray-400" />
                                        <span className="text-sm text-gray-700">{contact.phone || '--'}</span>
                                    </div>
                                </div>
                                <div>
                                    <label className="text-xs text-gray-500 mb-1 block">Location</label>
                                    <div className="flex items-center gap-2">
                                        <MapPin className="h-4 w-4 text-gray-400" />
                                        <span className="text-sm text-gray-700">{contact.location || '--'}</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                    </TabsContent>

                    <TabsContent value="activity" className="mt-0 h-full">
                        <div className="flex flex-col h-full items-center justify-center text-gray-400 text-sm space-y-2">
                            <History className="h-8 w-8 opacity-20" />
                            <p>Activity timeline coming soon.</p>
                            {/* Placeholder for timeline implementation later */}
                        </div>
                    </TabsContent>
                </div>
            </Tabs>
        </div>
    );
}
