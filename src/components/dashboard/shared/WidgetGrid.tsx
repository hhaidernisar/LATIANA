import React, { useState, useEffect } from 'react';
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    DragOverlay,
    defaultDropAnimationSideEffects,
    DragEndEvent,
    DragStartEvent,
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    rectSortingStrategy,
} from '@dnd-kit/sortable';
import { motion } from 'framer-motion';

interface WidgetGridProps {
    items: string[];
    onOrderChange: (items: string[]) => void;
    renderItem: (id: string) => React.ReactNode;
    className?: string;
    cols?: { sm?: number; md?: number; lg?: number; xl?: number };
}

export const WidgetGrid = ({
    items,
    onOrderChange,
    renderItem,
    className = "",
    cols = { sm: 1, md: 2, lg: 3, xl: 4 }
}: WidgetGridProps) => {
    const [activeId, setActiveId] = useState<string | null>(null);

    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 8, // Require 8px movement before drag starts to prevent accidental drags on clicks
            },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const handleDragStart = (event: DragStartEvent) => {
        setActiveId(event.active.id as string);
    };

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;

        if (over && active.id !== over.id) {
            const oldIndex = items.indexOf(active.id as string);
            const newIndex = items.indexOf(over.id as string);
            onOrderChange(arrayMove(items, oldIndex, newIndex));
        }

        setActiveId(null);
    };

    const dropAnimation = {
        sideEffects: defaultDropAnimationSideEffects({
            styles: {
                active: {
                    opacity: '0.5',
                },
            },
        }),
    };

    // Responsive grid classes based on props
    // Using style for simple responsive grid, assuming Tailwind grid-cols classes are passed via className or we construct them
    // For simplicity, we'll rely on the parent providing correct grid classes or default to a reasonable responsive grid
    const defaultGridClasses = "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6";

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
        >
            <SortableContext items={items} strategy={rectSortingStrategy}>
                <div className={`${defaultGridClasses} ${className}`}>
                    {items.map((id) => (
                        <div key={id} className="h-full">
                            {renderItem(id)}
                        </div>
                    ))}
                </div>
            </SortableContext>
            <DragOverlay dropAnimation={dropAnimation}>
                {activeId ? (
                    <div className="h-full opacity-90 scale-105 cursor-grabbing">
                        {renderItem(activeId)}
                    </div>
                ) : null}
            </DragOverlay>
        </DndContext>
    );
};
