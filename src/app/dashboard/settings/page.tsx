'use client';

import React, { useState, lazy, Suspense } from 'react';
import {
    User,
    Bell,
    Shield,
    Building2,
    Mail,
    Undo2,
    Redo2,
    RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SettingsProvider, SettingsContext } from '@/contexts/SettingsContext';
import { useSettings } from '@/hooks/useSettings';
import { useAutoSave } from '@/hooks/useAutoSave';
import { useKeyboardShortcuts, settingsShortcuts } from '@/hooks/useKeyboardShortcuts';
import { AutoSaveIndicator } from '@/components/settings/ui/AutoSaveIndicator';
import { ConfirmationModal } from '@/components/settings/ui/ConfirmationModal';
import { SettingsSearch } from '@/components/settings/SettingsSearch';

// Lazy load tab components for code splitting
const ProfileSettingsTab = lazy(() =>
    import('@/components/settings/tabs/ProfileSettingsTab').then(m => ({ default: m.ProfileSettingsTab }))
);
const NotificationSettingsTab = lazy(() =>
    import('@/components/settings/tabs/NotificationSettingsTab').then(m => ({ default: m.NotificationSettingsTab }))
);
const EmailSettingsTab = lazy(() =>
    import('@/components/settings/tabs/EmailSettingsTab').then(m => ({ default: m.EmailSettingsTab }))
);
const WorkspaceSettingsTab = lazy(() =>
    import('@/components/settings/tabs/WorkspaceSettingsTab').then(m => ({ default: m.WorkspaceSettingsTab }))
);
const SecuritySettingsTab = lazy(() =>
    import('@/components/settings/tabs/SecuritySettingsTab').then(m => ({ default: m.SecuritySettingsTab }))
);

function SettingsPageContent() {
    const [activeTab, setActiveTab] = useState('profile');
    const [showResetConfirm, setShowResetConfirm] = useState(false);
    const [showShortcutsHelp, setShowShortcutsHelp] = useState(false);

    const context = React.useContext(SettingsContext);
    if (!context) throw new Error('SettingsContext not found');

    const {
        settings,
        isDirty,
        saveNow,
        resetSettings,
        undo,
        redo,
        canUndo,
        canRedo,
    } = context;

    // Auto-save functionality
    const autoSave = useAutoSave({
        data: settings,
        onSave: async (data) => {
            await saveNow();
        },
        delay: 2000,
        enabled: true,
    });

    // Keyboard shortcuts
    const shortcuts = [
        settingsShortcuts.save(() => autoSave.saveNow()),
        settingsShortcuts.undo(() => {
            if (canUndo) undo();
        }),
        settingsShortcuts.redo(() => {
            if (canRedo) redo();
        }),
        settingsShortcuts.search(() => {
            // Focus is handled by SettingsSearch component
        }),
        settingsShortcuts.help(() => setShowShortcutsHelp(true)),
    ];

    useKeyboardShortcuts({ shortcuts, enabled: true });

    const handleReset = () => {
        resetSettings();
        setShowResetConfirm(false);
    };

    return (
        <div className="space-y-6 animate-fadeIn">
            {/* Header */}
            <div className="flex items-start justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
                    <p className="text-gray-500 mt-1">
                        Manage your account and application preferences
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    {/* Auto-save indicator */}
                    <AutoSaveIndicator
                        status={autoSave.status}
                        lastSaved={autoSave.lastSaved}
                        error={autoSave.error}
                        onRetry={autoSave.retry}
                    />

                    {/* Undo/Redo */}
                    <div className="flex gap-1">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => undo()}
                            disabled={!canUndo}
                            title="Undo (Ctrl+Z)"
                        >
                            <Undo2 className="h-4 w-4" />
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => redo()}
                            disabled={!canRedo}
                            title="Redo (Ctrl+Y)"
                        >
                            <Redo2 className="h-4 w-4" />
                        </Button>
                    </div>

                    {/* Reset button */}
                    {isDirty && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setShowResetConfirm(true)}
                        >
                            <RotateCcw className="h-4 w-4 mr-2" />
                            Reset
                        </Button>
                    )}

                    {/* Help button */}
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowShortcutsHelp(true)}
                        title="Show keyboard shortcuts (?)"
                    >
                        ?
                    </Button>
                </div>
            </div>

            {/* Search */}
            <SettingsSearch onResultClick={(section) => setActiveTab(section)} />

            {/* Settings Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
                <TabsList className="flex flex-wrap gap-1 h-auto bg-gray-100 p-1 rounded-2xl">
                    <TabsTrigger value="profile" className="flex items-center gap-2">
                        <User className="h-4 w-4" />
                        Profile
                    </TabsTrigger>
                    <TabsTrigger value="notifications" className="flex items-center gap-2">
                        <Bell className="h-4 w-4" />
                        Notifications
                    </TabsTrigger>
                    <TabsTrigger value="email" className="flex items-center gap-2">
                        <Mail className="h-4 w-4" />
                        Email
                    </TabsTrigger>
                    <TabsTrigger value="workspace" className="flex items-center gap-2">
                        <Building2 className="h-4 w-4" />
                        Workspace
                    </TabsTrigger>
                    <TabsTrigger value="security" className="flex items-center gap-2">
                        <Shield className="h-4 w-4" />
                        Security
                    </TabsTrigger>
                </TabsList>

                {/* Tab Content with Lazy Loading */}
                <Suspense fallback={<LoadingCard />}>
                    <TabsContent value="profile">
                        <Card>
                            <CardContent className="p-6">
                                <ProfileSettingsTab />
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="notifications">
                        <Card>
                            <CardContent className="p-6">
                                <NotificationSettingsTab />
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="email">
                        <Card>
                            <CardContent className="p-6">
                                <EmailSettingsTab />
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="workspace">
                        <Card>
                            <CardContent className="p-6">
                                <WorkspaceSettingsTab />
                            </CardContent>
                        </Card>
                    </TabsContent>

                    <TabsContent value="security">
                        <SecuritySettingsTab />
                    </TabsContent>
                </Suspense>
            </Tabs>

            {/* Reset Confirmation Modal */}
            <ConfirmationModal
                isOpen={showResetConfirm}
                title="Reset Settings"
                message="Are you sure you want to reset all unsaved changes? This action cannot be undone."
                confirmText="Reset"
                cancelText="Cancel"
                variant="destructive"
                onConfirm={handleReset}
                onCancel={() => setShowResetConfirm(false)}
            />

            {/* Keyboard Shortcuts Help */}
            <ConfirmationModal
                isOpen={showShortcutsHelp}
                title="Keyboard Shortcuts"
                message={
                    <div className="space-y-3 text-left">
                        <div className="flex justify-between items-center">
                            <span className="text-gray-700">Save settings</span>
                            <kbd className="px-2 py-1 rounded bg-gray-100 text-sm font-mono">
                                {navigator.platform.includes('Mac') ? '⌘S' : 'Ctrl+S'}
                            </kbd>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-gray-700">Undo</span>
                            <kbd className="px-2 py-1 rounded bg-gray-100 text-sm font-mono">
                                {navigator.platform.includes('Mac') ? '⌘Z' : 'Ctrl+Z'}
                            </kbd>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-gray-700">Redo</span>
                            <kbd className="px-2 py-1 rounded bg-gray-100 text-sm font-mono">
                                {navigator.platform.includes('Mac') ? '⌘Y' : 'Ctrl+Y'}
                            </kbd>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-gray-700">Search settings</span>
                            <kbd className="px-2 py-1 rounded bg-gray-100 text-sm font-mono">
                                {navigator.platform.includes('Mac') ? '⌘K' : 'Ctrl+K'}
                            </kbd>
                        </div>
                        <div className="flex justify-between items-center">
                            <span className="text-gray-700">Show this help</span>
                            <kbd className="px-2 py-1 rounded bg-gray-100 text-sm font-mono">?</kbd>
                        </div>
                    </div> as any
                }
                confirmText="Got it"
                cancelText=""
                onConfirm={() => setShowShortcutsHelp(false)}
                onCancel={() => setShowShortcutsHelp(false)}
            />
        </div>
    );
}

function LoadingCard() {
    return (
        <Card>
            <CardContent className="p-6">
                <div className="space-y-4">
                    <div className="h-8 bg-gray-200 rounded animate-pulse" />
                    <div className="h-32 bg-gray-200 rounded animate-pulse" />
                </div>
            </CardContent>
        </Card>
    );
}

export default function SettingsPage() {
    return (
        <SettingsProvider>
            <SettingsPageContent />
        </SettingsProvider>
    );
}
