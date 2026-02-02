'use client';

import React from 'react';
import { useSettings } from '@/hooks/useSettings';
import { SettingsFormField } from '../ui/SettingsFormField';

export function WorkspaceSettingsTab() {
    const { settings, updateSettings } = useSettings('workspace');

    return (
        <div className="space-y-6">
            <SettingsFormField
                label="Workspace Name"
                value={settings.workspaceName}
                onChange={(value) => updateSettings({ workspaceName: value })}
                placeholder="My Company"
                helperText="This name will be displayed across your workspace"
                required
            />

            <div className="p-6 rounded-2xl bg-amber-50 border border-amber-200">
                <h3 className="font-medium text-amber-900 mb-2">
                    Team Collaboration (Coming Soon)
                </h3>
                <p className="text-sm text-amber-700 mb-4">
                    Invite team members, manage roles, and collaborate on campaigns.
                    This feature is currently in development.
                </p>
                <ul className="space-y-2 text-sm text-amber-700">
                    <li className="flex items-start gap-2">
                        <span className="text-amber-500 mt-0.5">•</span>
                        <span>Invite unlimited team members</span>
                    </li>
                    <li className="flex items-start gap-2">
                        <span className="text-amber-500 mt-0.5">•</span>
                        <span>Role-based access control (Admin, Member, Viewer)</span>
                    </li>
                    <li className="flex items-start gap-2">
                        <span className="text-amber-500 mt-0.5">•</span>
                        <span>Shared campaigns and templates</span>
                    </li>
                    <li className="flex items-start gap-2">
                        <span className="text-amber-500 mt-0.5">•</span>
                        <span>Activity audit logs</span>
                    </li>
                </ul>
            </div>
        </div>
    );
}
