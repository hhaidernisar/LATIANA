import React from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { GripVertical, AlertCircle, RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';

interface DashboardWidgetProps {
    id: string;
    title: string | React.ReactNode;
    children: React.ReactNode;
    className?: string;
    loading?: boolean;
    error?: Error | null;
    onRetry?: () => void;
    onRemove?: () => void;
    minHeight?: string;
    action?: React.ReactNode;
    isDraggable?: boolean;
}

export const DashboardWidget = ({
    id,
    title,
    children,
    className,
    loading = false,
    error = null,
    onRetry,
    onRemove,
    minHeight = 'min-h-[200px]',
    action,
    isDraggable = true,
}: DashboardWidgetProps) => {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({ id, disabled: !isDraggable });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 50 : 1,
    };

    return (
        <div ref={setNodeRef} style={style} className={cn('h-full', className)}>
            <Card className={cn("h-full flex flex-col overflow-hidden transition-all duration-200", isDragging && "shadow-xl ring-2 ring-indigo-500/50 opacity-80 scale-[1.02]")}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 px-4 pt-4">
                    <div className="flex items-center gap-2 overflow-hidden">
                        {isDraggable && (
                            <div
                                {...attributes}
                                {...listeners}
                                className="cursor-grab active:cursor-grabbing text-gray-400 hover:text-gray-600 p-1 rounded-md hover:bg-gray-100 transition-colors"
                            >
                                <GripVertical className="h-4 w-4" />
                            </div>
                        )}
                        <CardTitle className="text-base font-medium truncate">
                            {title}
                        </CardTitle>
                    </div>
                    <div className="flex items-center gap-1">
                        {action}
                        {onRemove && (
                            <Button variant="ghost" size="icon" className="h-7 w-7 text-gray-400 hover:text-red-500 hover:bg-red-50" onClick={onRemove}>
                                <X className="h-4 w-4" />
                            </Button>
                        )}
                    </div>
                </CardHeader>
                <CardContent className="flex-1 p-4">
                    <AnimatePresence mode="wait">
                        {loading ? (
                            <motion.div
                                key="loading"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className={cn("w-full flex items-center justify-center", minHeight)}
                            >
                                <div className="space-y-4 w-full">
                                    <Skeleton className="h-4 w-3/4" />
                                    <Skeleton className="h-32 w-full rounded-lg" />
                                    <Skeleton className="h-4 w-1/2" />
                                </div>
                            </motion.div>
                        ) : error ? (
                            <motion.div
                                key="error"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className={cn("w-full flex flex-col items-center justify-center text-center p-4 bg-red-50/50 rounded-lg border border-dashed border-red-200", minHeight)}
                            >
                                <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center marginBottom-3">
                                    <AlertCircle className="h-5 w-5 text-red-500" />
                                </div>
                                <h3 className="text-sm font-medium text-red-800 mt-2">Failed to load data</h3>
                                <p className="text-xs text-red-600 mt-1 max-w-[200px]">{error.message || 'Unknown error occurred'}</p>
                                {onRetry && (
                                    <Button size="sm" variant="outline" className="mt-3 text-xs border-red-200 text-red-700 hover:bg-red-50" onClick={onRetry}>
                                        <RefreshCw className="h-3 w-3 mr-1" /> Retry
                                    </Button>
                                )}
                            </motion.div>
                        ) : (
                            <div className="h-full w-full animate-fadeIn">
                                {children}
                            </div>
                        )}
                    </AnimatePresence>
                </CardContent>
            </Card>
        </div>
    );
};
