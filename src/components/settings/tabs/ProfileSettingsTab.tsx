'use client';

import React from 'react';
import { Camera, Globe } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useSettings } from '@/hooks/useSettings';
import { useSession } from 'next-auth/react';
import { SettingsFormField } from '../ui/SettingsFormField';

export function ProfileSettingsTab() {
    const { settings, updateSettings } = useSettings('profile');
    const { data: session } = useSession();
    const user = session?.user;

    return (
        <div className="space-y-6">
            {/* Avatar */}
            <div className="flex items-center gap-6">
                <Avatar className="h-20 w-20">
                    <AvatarImage src={settings.avatarUrl || user?.image || ''} />
                    <AvatarFallback className="text-2xl bg-gradient-to-br from-indigo-500 to-purple-500 text-white">
                        {settings.name?.[0]?.toUpperCase() || 'U'}
                    </AvatarFallback>
                </Avatar>
                <div>
                    <Button variant="outline" size="sm">
                        <Camera className="h-4 w-4 mr-2" />
                        Change Photo
                    </Button>
                    <p className="text-xs text-gray-500 mt-2">
                        JPG, PNG or GIF. Max 2MB.
                    </p>
                </div>
            </div>

            {/* Form */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <SettingsFormField
                    label="Full Name"
                    value={settings.name}
                    onChange={(value) => updateSettings({ name: value })}
                    required
                    placeholder="John Doe"
                />

                <SettingsFormField
                    label="Email Address"
                    type="email"
                    value={settings.email}
                    onChange={() => { }}
                    disabled
                    helperText="Email cannot be changed"
                />

                <div className="space-y-2">
                    <label className="block text-sm font-medium text-gray-700">
                        Timezone
                    </label>
                    <Select
                        value={settings.timezone}
                        onValueChange={(v) => updateSettings({ timezone: v })}
                    >
                        <SelectTrigger>
                            <Globe className="h-4 w-4 mr-2" />
                            <SelectValue placeholder="Timezone" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="America/New_York">Eastern Time (ET)</SelectItem>
                            <SelectItem value="America/Chicago">Central Time (CT)</SelectItem>
                            <SelectItem value="America/Denver">Mountain Time (MT)</SelectItem>
                            <SelectItem value="America/Los_Angeles">Pacific Time (PT)</SelectItem>
                            <SelectItem value="Europe/London">GMT (London)</SelectItem>
                            <SelectItem value="Europe/Paris">CET (Paris)</SelectItem>
                            <SelectItem value="Asia/Tokyo">JST (Tokyo)</SelectItem>
                            <SelectItem value="Asia/Dubai">GST (Dubai)</SelectItem>
                            <SelectItem value="Australia/Sydney">AEDT (Sydney)</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
            </div>
        </div>
    );
}
