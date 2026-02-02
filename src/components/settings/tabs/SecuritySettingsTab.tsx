'use client';

import React, { useState } from 'react';
import { Key, Shield, QrCode, Copy, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useSettings } from '@/hooks/useSettings';
import { SettingsFormField } from '../ui/SettingsFormField';
import { ConfirmationModal } from '../ui/ConfirmationModal';
import { checkPasswordStrength } from '@/lib/settings/validationSchemas';

export function SecuritySettingsTab() {
    const { settings, updateSettings } = useSettings('security');
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [show2FASetup, setShow2FASetup] = useState(false);
    const [passwordData, setPasswordData] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
    });

    const passwordStrength = checkPasswordStrength(passwordData.newPassword);

    const handle2FAToggle = async (enabled: boolean) => {
        if (enabled) {
            setShow2FASetup(true);
        } else {
            // Disable 2FA with confirmation
            updateSettings({ twoFactorEnabled: false, twoFactorSecret: undefined });
        }
    };

    return (
        <div className="space-y-6">
            {/* Password Section */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <Key className="h-5 w-5" />
                    Password
                </h3>

                <div className="space-y-4">
                    <SettingsFormField
                        label="Current Password"
                        type="password"
                        value={passwordData.currentPassword}
                        onChange={(v) => setPasswordData({ ...passwordData, currentPassword: v })}
                        placeholder="••••••••"
                        autoComplete="current-password"
                    />

                    <SettingsFormField
                        label="New Password"
                        type="password"
                        value={passwordData.newPassword}
                        onChange={(v) => setPasswordData({ ...passwordData, newPassword: v })}
                        placeholder="••••••••"
                        autoComplete="new-password"
                    />

                    {/* Password Strength Meter */}
                    {passwordData.newPassword && (
                        <div className="space-y-2">
                            <div className="flex items-center justify-between text-sm">
                                <span className="text-gray-600">Password strength</span>
                                <span className={`font-medium ${passwordStrength.score <= 1 ? 'text-red-600' :
                                        passwordStrength.score === 2 ? 'text-orange-600' :
                                            passwordStrength.score === 3 ? 'text-yellow-600' :
                                                'text-green-600'
                                    }`}>
                                    {passwordStrength.score <= 1 ? 'Weak' :
                                        passwordStrength.score === 2 ? 'Fair' :
                                            passwordStrength.score === 3 ? 'Good' :
                                                'Strong'}
                                </span>
                            </div>
                            <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                                <div
                                    className={`h-full transition-all ${passwordStrength.score <= 1 ? 'bg-red-500 w-1/4' :
                                            passwordStrength.score === 2 ? 'bg-orange-500 w-2/4' :
                                                passwordStrength.score === 3 ? 'bg-yellow-500 w-3/4' :
                                                    'bg-green-500 w-full'
                                        }`}
                                />
                            </div>
                            {passwordStrength.feedback.length > 0 && (
                                <ul className="text-xs text-gray-600 space-y-1">
                                    {passwordStrength.feedback.map((fb, i) => (
                                        <li key={i}>• {fb}</li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    )}

                    <SettingsFormField
                        label="Confirm New Password"
                        type="password"
                        value={passwordData.confirmPassword}
                        onChange={(v) => setPasswordData({ ...passwordData, confirmPassword: v })}
                        placeholder="••••••••"
                        autoComplete="new-password"
                        error={
                            passwordData.confirmPassword &&
                                passwordData.newPassword !== passwordData.confirmPassword
                                ? "Passwords don't match"
                                : undefined
                        }
                    />

                    <Button>
                        <Key className="h-4 w-4 mr-2" />
                        Update Password
                    </Button>
                </div>
            </div>

            {/* Two-Factor Authentication */}
            <div className="bg-white rounded-2xl border border-gray-200 p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    <Shield className="h-5 w-5" />
                    Two-Factor Authentication
                </h3>

                <div className="flex items-center justify-between p-4 rounded-2xl bg-gray-50">
                    <div>
                        <p className="font-medium text-gray-900">
                            Two-factor authentication
                        </p>
                        <p className="text-sm text-gray-500 mt-1">
                            Require a verification code when signing in
                        </p>
                    </div>
                    <Switch
                        checked={settings.twoFactorEnabled}
                        onCheckedChange={handle2FAToggle}
                        aria-label="Enable two-factor authentication"
                    />
                </div>

                {settings.twoFactorEnabled && settings.backupCodes && (
                    <div className="mt-4 p-4 rounded-2xl bg-green-50 border border-green-200">
                        <p className="text-sm font-medium text-green-900 mb-2">
                            2FA is enabled
                        </p>
                        <p className="text-xs text-green-700">
                            Your account is protected with two-factor authentication
                        </p>
                    </div>
                )}
            </div>

            {/* Danger Zone */}
            <div className="bg-white rounded-2xl border border-red-200 p-6">
                <h3 className="text-lg font-semibold text-red-600 mb-4">
                    Danger Zone
                </h3>

                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="font-medium text-gray-900">Delete Account</p>
                            <p className="text-sm text-gray-500 mt-1">
                                Permanently delete your account and all data
                            </p>
                        </div>
                        <Button
                            variant="destructive"
                            onClick={() => setShowDeleteConfirm(true)}
                        >
                            Delete Account
                        </Button>
                    </div>
                </div>
            </div>

            {/* Delete Confirmation Modal */}
            <ConfirmationModal
                isOpen={showDeleteConfirm}
                title="Delete Account"
                message="Are you sure you want to delete your account? This action cannot be undone and all your data will be permanently deleted."
                confirmText="Delete Account"
                cancelText="Cancel"
                variant="destructive"
                onConfirm={() => {
                    // TODO: Implement account deletion
                    console.log('Account deletion requested');
                    setShowDeleteConfirm(false);
                }}
                onCancel={() => setShowDeleteConfirm(false)}
            />

            {/* 2FA Setup Modal (placeholder) */}
            {show2FASetup && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
                    <div className="bg-white rounded-2xl shadow-xl max-w-md w-full mx-4 p-6">
                        <h3 className="text-xl font-semibold mb-4">Set Up Two-Factor Authentication</h3>
                        <div className="space-y-4">
                            <p className="text-sm text-gray-600">
                                Scan this QR code with your authenticator app
                            </p>
                            <div className="flex justify-center p-6 bg-gray-50 rounded-xl">
                                <QrCode className="h-32 w-32 text-gray-400" />
                                <p className="text-xs text-gray-500 mt-2">QR code placeholder</p>
                            </div>
                            <div className="flex gap-3">
                                <Button variant="outline" onClick={() => setShow2FASetup(false)}>
                                    Cancel
                                </Button>
                                <Button onClick={() => {
                                    updateSettings({ twoFactorEnabled: true });
                                    setShow2FASetup(false);
                                }}>
                                    Enable 2FA
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
