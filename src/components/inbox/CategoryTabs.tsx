'use client';

import { Inbox, Tag, Users, Info } from 'lucide-react';

export type CategoryTab = 'primary' | 'promotions' | 'social' | 'updates';

interface CategoryTabsProps {
    activeTab: CategoryTab;
    onTabChange: (tab: CategoryTab) => void;
}

export default function CategoryTabs({ activeTab, onTabChange }: CategoryTabsProps) {
    const tabs = [
        { id: 'primary', label: 'Primary', icon: Inbox, color: 'text-gray-600', activeColor: 'text-blue-600', border: 'border-blue-600' },
        { id: 'promotions', label: 'Promotions', icon: Tag, color: 'text-gray-600', activeColor: 'text-blue-600', border: 'border-blue-600' },
        { id: 'social', label: 'Social', icon: Users, color: 'text-gray-600', activeColor: 'text-blue-600', border: 'border-blue-600' },
        { id: 'updates', label: 'Updates', icon: Info, color: 'text-gray-600', activeColor: 'text-blue-600', border: 'border-blue-600' },
    ] as const;

    return (
        <div className="flex border-b border-gray-200 bg-white sticky top-0 z-10">
            {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;

                return (
                    <button
                        key={tab.id}
                        onClick={() => onTabChange(tab.id as CategoryTab)}
                        className={`
                            flex-1 flex items-center justify-center gap-3 py-4 text-sm font-medium transition-all relative
                            hover:bg-gray-50
                            ${isActive ? `${tab.activeColor}` : 'text-gray-500'}
                        `}
                    >
                        <Icon className={`w-5 h-5 ${isActive ? tab.activeColor : 'text-gray-400'}`} />
                        <span className="hidden sm:inline">{tab.label}</span>

                        {/* Active Indicator */}
                        {isActive && (
                            <div className={`absolute bottom-0 left-4 right-4 h-0.5 rounded-t-full bg-blue-600`} />
                        )}
                    </button>
                );
            })}
        </div>
    );
}
