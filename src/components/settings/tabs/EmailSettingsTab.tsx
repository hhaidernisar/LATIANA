'use client';

import React from 'react';
import { useSettings } from '@/hooks/useSettings';
import { SettingsFormField } from '../ui/SettingsFormField';

export function EmailSettingsTab() {
    const { settings, updateSettings } = useSettings('email');

    return (
        <div className="space-y-6">
            <SettingsFormField
                label="Custom Tracking Domain"
                value={settings.trackingDomain || ''}
                onChange={(value) => updateSettings({ trackingDomain: value })}
                placeholder="track.yourdomain.com"
                helperText="Set up a custom domain for better deliverability and branding"
            />

            <SettingsFormField
                label="Unsubscribe Text"
                value={settings.unsubscribeText || ''}
                onChange={(value) => updateSettings({ unsubscribeText: value })}
                helperText="Default text for unsubscribe links in your emails"
                required
            />

            <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">
                    Default Email Signature
                </label>
                <textarea
                    className="w-full min-h-[150px] px-4 py-3 rounded-2xl border border-gray-300 bg-white text-gray-900 resize-y focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                    placeholder="Best regards,&#10;Your Name&#10;Title | Company&#10;email@example.com"
                    value={settings.defaultSignature || ''}
                    onChange={(e) => updateSettings({ defaultSignature: e.target.value })}
                    aria-label="Default email signature"
                />
                <p className="text-sm text-gray-500">
                    This signature will be automatically added to your campaign emails
                </p>
            </div>

            <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200">
                <h4 className="font-medium text-blue-900 mb-2">Pro Tip</h4>
                <p className="text-sm text-blue-700">
                    Use a custom tracking domain to improve email deliverability and avoid spam filters.
                    Make sure to set up DNS records for your custom domain.
                </p>
            </div>
        </div>
    );
}
