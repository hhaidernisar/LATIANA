'use client';

import React from 'react';
import { Switch } from '@/components/ui/switch';
import { useSettings } from '@/hooks/useSettings';

interface NotificationItem {
    key: keyof import('@/lib/settings/types').NotificationSettings;
    label: string;
    description: string;
    category: 'campaign' | 'other';
}

const notificationItems: NotificationItem[] = [
    {
        key: 'emailReplies',
        label: 'New email replies',
        description: 'Get notified when someone replies to your campaigns',
        category: 'campaign',
    },
    {
        key: 'emailBounces',
        label: 'Email bounces',
        description: 'Alert when emails bounce or fail to deliver',
        category: 'campaign',
    },
    {
        key: 'campaignComplete',
        label: 'Campaign completed',
        description: 'When a campaign finishes sending',
        category: 'campaign',
    },
    {
        key: 'warmupReady',
        label: 'Warmup complete',
        description: 'When email accounts are ready to use',
        category: 'campaign',
    },
    {
        key: 'weeklyReport',
        label: 'Weekly summary report',
        description: 'Weekly performance digest delivered to your inbox',
        category: 'other',
    },
    {
        key: 'productUpdates',
        label: 'Product updates',
        description: 'New features and improvements',
        category: 'other',
    },
];

export function NotificationSettingsTab() {
    const { settings, updateSettings } = useSettings('notifications');

    const campaignNotifications = notificationItems.filter((item) => item.category === 'campaign');
    const otherNotifications = notificationItems.filter((item) => item.category === 'other');

    return (
        <div className="space-y-8">
            {/* Campaign Notifications */}
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <h3 className="font-medium text-gray-900">Campaign Notifications</h3>
                    <button
                        onClick={() => {
                            const allEnabled = campaignNotifications.every((item) => settings[item.key]);
                            const updates = campaignNotifications.reduce(
                                (acc, item) => ({ ...acc, [item.key]: !allEnabled }),
                                {}
                            );
                            updateSettings(updates);
                        }}
                        className="text-sm text-indigo-600 hover:text-indigo-700 font-medium"
                    >
                        {campaignNotifications.every((item) => settings[item.key])
                            ? 'Disable All'
                            : 'Enable All'}
                    </button>
                </div>
                <div className="space-y-3">
                    {campaignNotifications.map((item) => (
                        <NotificationToggle
                            key={item.key}
                            label={item.label}
                            description={item.description}
                            checked={settings[item.key]}
                            onChange={(checked) => updateSettings({ [item.key]: checked })}
                        />
                    ))}
                </div>
            </div>

            {/* Other Notifications */}
            <div className="space-y-4">
                <h3 className="font-medium text-gray-900">Other</h3>
                <div className="space-y-3">
                    {otherNotifications.map((item) => (
                        <NotificationToggle
                            key={item.key}
                            label={item.label}
                            description={item.description}
                            checked={settings[item.key]}
                            onChange={(checked) => updateSettings({ [item.key]: checked })}
                        />
                    ))}
                </div>
            </div>
        </div>
    );
}

interface NotificationToggleProps {
    label: string;
    description: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
}

function NotificationToggle({
    label,
    description,
    checked,
    onChange,
}: NotificationToggleProps) {
    return (
        <label className="flex items-center justify-between p-4 rounded-2xl bg-gray-50 hover:bg-gray-100 transition-colors cursor-pointer">
            <div className="flex-1">
                <span className="font-medium text-gray-900 block">{label}</span>
                <p className="text-sm text-gray-500 mt-1">{description}</p>
            </div>
            <Switch
                checked={checked}
                onCheckedChange={onChange}
                aria-label={label}
            />
        </label>
    );
}
