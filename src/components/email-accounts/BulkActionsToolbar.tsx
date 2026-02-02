import React, { memo, useState, useCallback } from 'react';
import { Flame, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { DEFAULT_WARMING_MAX_DAILY } from '@/types/emailAccount';

interface BulkActionsToolbarProps {
    selectedCount: number;
    onUpdateWarming: (maxDaily: number) => void;
    onActivate: () => void;
    onDeactivate: () => void;
    onDelete: () => void;
    onClearSelection: () => void;
}

/**
 * Toolbar for bulk actions on selected accounts
 */
export const BulkActionsToolbar = memo<BulkActionsToolbarProps>(({
    selectedCount,
    onUpdateWarming,
    onActivate,
    onDeactivate,
    onDelete,
    onClearSelection,
}) => {
    const [warmingValue, setWarmingValue] = useState(DEFAULT_WARMING_MAX_DAILY);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

    const handleUpdateWarming = useCallback(() => {
        onUpdateWarming(warmingValue);
    }, [warmingValue, onUpdateWarming]);

    const handleDelete = useCallback(() => {
        onDelete();
        setIsDeleteDialogOpen(false);
    }, [onDelete]);

    if (selectedCount === 0) {
        return null;
    }

    return (
        <>
            <div
                className="flex flex-col sm:flex-row items-center gap-4 p-4 bg-gradient-to-r from-indigo-50 to-purple-50 rounded-2xl border border-indigo-100 shadow-sm animate-in fade-in slide-in-from-top-2"
                role="toolbar"
                aria-label="Bulk actions toolbar"
            >
                {/* Selection Counter */}
                <div className="flex items-center gap-2">
                    <span
                        className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white"
                        aria-live="polite"
                    >
                        {selectedCount}
                    </span>
                    <span className="font-medium text-indigo-900">
                        Selected
                    </span>
                </div>

                {/* Divider */}
                <div className="h-8 w-px bg-indigo-200 hidden sm:block" aria-hidden="true" />

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-3">
                    {/* Warming Control */}
                    <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-indigo-100 shadow-sm">
                        <label
                            htmlFor="bulk-warming-input"
                            className="text-sm font-medium text-gray-600 flex items-center gap-1"
                        >
                            Warming:
                        </label>
                        <Input
                            id="bulk-warming-input"
                            type="number"
                            value={warmingValue}
                            onChange={e => setWarmingValue(parseInt(e.target.value) || 0)}
                            className="w-16 h-7 text-center border-gray-200 focus:ring-0 focus:border-indigo-500"
                            min={1}
                            max={50}
                            aria-label="Warming emails per day"
                        />
                        <span className="text-xs text-gray-400">/day</span>
                    </div>

                    <Button
                        size="sm"
                        className="bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"
                        onClick={handleUpdateWarming}
                        aria-label={`Enable warming for ${selectedCount} account(s)`}
                    >
                        <Flame className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                        Enable Warming
                    </Button>

                    {/* Activate/Deactivate */}
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={onActivate}
                        className="border-green-200 text-green-700 hover:bg-green-50"
                        aria-label={`Activate ${selectedCount} account(s)`}
                    >
                        Activate
                    </Button>

                    <Button
                        size="sm"
                        variant="outline"
                        onClick={onDeactivate}
                        className="border-amber-200 text-amber-700 hover:bg-amber-50"
                        aria-label={`Deactivate ${selectedCount} account(s)`}
                    >
                        Deactivate
                    </Button>
                </div>

                {/* Spacer */}
                <div className="flex-1" />

                {/* Delete Button */}
                <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setIsDeleteDialogOpen(true)}
                    className="shadow-sm hover:bg-red-600"
                    aria-label={`Delete ${selectedCount} account(s)`}
                >
                    <Trash2 className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                    Delete
                </Button>
            </div>

            {/* Delete Confirmation Dialog */}
            <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Email Accounts</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to delete {selectedCount} account(s)?
                            Accounts with active campaigns will be deactivated instead. This action cannot be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setIsDeleteDialogOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleDelete}
                            aria-label={`Confirm delete ${selectedCount} account(s)`}
                        >
                            Delete
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
});

BulkActionsToolbar.displayName = 'BulkActionsToolbar';
