import React from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Settings } from 'lucide-react';
import { EmailAccount } from '@/types';

interface WarmupSettingsDialogProps {
    isOpen: boolean;
    onClose: () => void;
    account: EmailAccount | null;
    settings: {
        targetVolume: number;
        scheduleStart: string;
        scheduleEnd: string;
    };
    onSettingsChange: (settings: { targetVolume: number; scheduleStart: string; scheduleEnd: string }) => void;
    onSave: () => void;
}

export function WarmupSettingsDialog({
    isOpen,
    onClose,
    account,
    settings,
    onSettingsChange,
    onSave
}: WarmupSettingsDialogProps) {
    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Settings className="h-5 w-5 text-gray-500" />
                        Warmup Settings
                    </DialogTitle>
                    <p className="text-sm text-gray-500">{account?.email}</p>
                </DialogHeader>
                <div className="space-y-6 py-4">
                    <div className="space-y-4">
                        <label className="text-sm font-medium text-gray-700">Daily Volume Cap</label>
                        <div className="flex gap-4 items-center">
                            <Input
                                type="number"
                                value={settings.targetVolume}
                                onChange={(e) => onSettingsChange({ ...settings, targetVolume: parseInt(e.target.value) || 0 })}
                                className="w-24"
                            />
                            <span className="text-sm text-gray-500">emails / day</span>
                        </div>
                        <p className="text-xs text-gray-500">The maximum number of warmup emails to send daily.</p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-gray-700">Start Time</label>
                            <Input
                                type="time"
                                value={settings.scheduleStart}
                                onChange={(e) => onSettingsChange({ ...settings, scheduleStart: e.target.value })}
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-sm font-medium text-gray-700">End Time</label>
                            <Input
                                type="time"
                                value={settings.scheduleEnd}
                                onChange={(e) => onSettingsChange({ ...settings, scheduleEnd: e.target.value })}
                            />
                        </div>
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={onClose}>Cancel</Button>
                    <Button onClick={onSave} className="bg-orange-600 hover:bg-orange-700">Save Changes</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
