'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useSession, signOut } from 'next-auth/react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
    ChevronLeft,
    ChevronRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const navigation = [
    { name: 'Dashboard', href: '/dashboard', iconClass: 'fi fi-rr-apps' },
    { name: 'Inbox', href: '/dashboard/inbox', iconClass: 'fi fi-rr-inbox' },
    { name: 'Email Accounts', href: '/dashboard/email-accounts', iconClass: 'fi fi-rr-envelope' },
    { name: 'Contacts', href: '/dashboard/contacts', iconClass: 'fi fi-rr-users' },
    { name: 'Campaigns', href: '/dashboard/campaigns', iconClass: 'fi fi-rr-megaphone' },
    { name: 'Warmup', href: '/dashboard/warmup', iconClass: 'fi fi-rr-flame' },
    { name: 'Templates', href: '/dashboard/templates', iconClass: 'fi fi-rr-document' },
    { name: 'Analytics', href: '/dashboard/analytics', iconClass: 'fi fi-rr-stats' },
    { name: 'Email Finder', href: '/dashboard/email-finder', iconClass: 'fi fi-rr-search' },
];

const bottomNavigation = [
    { name: 'Settings', href: '/dashboard/settings', iconClass: 'fi fi-rr-settings' },
];

// Define props interface
interface SidebarProps {
    collapsed: boolean;
    setCollapsed: (collapsed: boolean) => void;
}

export function Sidebar({ collapsed, setCollapsed }: SidebarProps) {
    // Removed local collapsed state, kept mobileOpen
    const [mobileOpen, setMobileOpen] = useState(false);
    const pathname = usePathname();
    const { data: session } = useSession();
    const user = session?.user;

    const getInitials = (name: string | null) => {
        if (!name) return 'U';
        return name
            .split(' ')
            .map((n) => n[0])
            .join('')
            .toUpperCase()
            .slice(0, 2);
    };

    const SidebarContent = () => (
        <>
            <div className="flex h-16 items-center justify-between px-4 border-b border-gray-100/50">
                <AnimatePresence>
                    {!collapsed && (
                        <motion.div
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -10 }}
                            transition={{ duration: 0.2 }}
                        >
                            <Link href="/dashboard" className="flex items-center gap-2">
                                <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-orange-500 to-orange-600 flex items-center justify-center shadow-lg shadow-orange-500/20 ring-1 ring-orange-500/10">
                                    <i className="fi fi-rr-envelope text-white text-lg flex items-center justify-center" />
                                </div>
                                <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-orange-600 to-orange-500">
                                    EmailFlow
                                </span>
                            </Link>
                        </motion.div>
                    )}
                </AnimatePresence>
                <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setCollapsed(!collapsed)}
                    className="hidden lg:flex p-2 rounded-xl hover:bg-orange-50 text-gray-400 hover:text-orange-600 transition-colors border border-transparent hover:border-orange-100"
                >
                    {collapsed ? (
                        <i className="fi fi-rr-angle-small-right text-lg flex items-center justify-center" />
                    ) : (
                        <i className="fi fi-rr-angle-small-left text-lg flex items-center justify-center" />
                    )}
                </motion.button>
            </div>

            {/* Navigation */}
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
                {navigation.map((item, index) => {
                    // Special handling for Dashboard - only exact match
                    const isActive = item.href === '/dashboard'
                        ? pathname === '/dashboard'
                        : pathname === item.href || pathname.startsWith(item.href + '/');
                    return (
                        <React.Fragment key={item.name}>
                            <Link
                                key={item.name}
                                href={item.href}
                                className="relative block"
                            >
                                <motion.div
                                    className={cn(
                                        'relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors z-10',
                                        isActive
                                            ? 'text-white'
                                            : 'text-gray-600 hover:text-gray-900'
                                    )}
                                >
                                    {isActive && (
                                        <motion.div
                                            layoutId="activeTab"
                                            className="absolute inset-0 bg-gradient-to-r from-orange-500 to-orange-600 rounded-xl shadow-md shadow-orange-500/20"
                                            initial={false}
                                            transition={{
                                                type: "spring",
                                                stiffness: 500,
                                                damping: 30
                                            }}
                                        />
                                    )}
                                    {!isActive && (
                                        <div className="absolute inset-0 rounded-xl hover:bg-gray-100 transition-colors -z-10" />
                                    )}
                                    <span className="relative z-10 flex items-center gap-3">
                                        <i className={cn(item.iconClass, 'text-lg flex items-center justify-center', collapsed && 'mx-auto')} />
                                        <AnimatePresence mode="wait">
                                            {!collapsed && (
                                                <motion.span
                                                    initial={{ opacity: 0, width: 0 }}
                                                    animate={{ opacity: 1, width: "auto" }}
                                                    exit={{ opacity: 0, width: 0 }}
                                                    transition={{ duration: 0.2 }}
                                                    className="whitespace-nowrap overflow-hidden"
                                                >
                                                    {item.name}
                                                </motion.span>
                                            )}
                                        </AnimatePresence>
                                    </span>
                                </motion.div>
                            </Link>
                            {/* Add divider after Dashboard */}
                            {index === 0 && !collapsed && (
                                <motion.div
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    className="my-3 mx-3 border-t border-gray-100"
                                />
                            )}
                        </React.Fragment>
                    );
                })}
            </nav>

            {/* Bottom Navigation */}
            <div className="px-3 py-4 border-t border-gray-100/50 space-y-1">
                {bottomNavigation.map((item) => {
                    const isActive = pathname === item.href;
                    return (
                        <Link
                            key={item.name}
                            href={item.href}
                            className={cn(
                                'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group',
                                isActive
                                    ? 'bg-gray-100 text-gray-900 font-semibold'
                                    : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                            )}
                        >
                            <i className={cn(item.iconClass, 'text-lg flex items-center justify-center transition-transform group-hover:scale-110', collapsed && 'mx-auto')} />
                            <AnimatePresence>
                                {!collapsed && (
                                    <motion.span
                                        initial={{ opacity: 0, width: 0 }}
                                        animate={{ opacity: 1, width: "auto" }}
                                        exit={{ opacity: 0, width: 0 }}
                                        className="whitespace-nowrap overflow-hidden"
                                    >
                                        {item.name}
                                    </motion.span>
                                )}
                            </AnimatePresence>
                        </Link>
                    );
                })}
            </div>


        </>
    );

    return (
        <>
            {/* Mobile Menu Button - Using standard button to prevent issues */}
            <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden fixed top-4 left-4 z-50 p-2 rounded-2xl bg-white shadow-lg border border-gray-100 text-gray-600 active:scale-95 transition-transform"
            >
                <i className="fi fi-rr-menu-burger text-lg flex items-center justify-center" />
            </button>

            {/* Mobile Overlay */}
            <AnimatePresence>
                {mobileOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="lg:hidden fixed inset-0 z-40 bg-gray-900/20 backdrop-blur-sm"
                        onClick={() => setMobileOpen(false)}
                    />
                )}
            </AnimatePresence>

            {/* Mobile Sidebar */}
            <motion.aside
                initial={{ x: "-100%" }}
                animate={{ x: mobileOpen ? 0 : "-100%" }}
                transition={{ type: "spring", damping: 25, stiffness: 200 }}
                className="lg:hidden fixed inset-y-0 left-0 z-50 w-72 bg-white/95 backdrop-blur-xl border-r border-gray-100 flex flex-col shadow-2xl"
            >
                <SidebarContent />
            </motion.aside>

            {/* Desktop Sidebar - Fixed Layout for smoother transitions */}
            <motion.aside
                initial={false}
                animate={{
                    width: collapsed ? 80 : 280,
                }}
                transition={{
                    type: "spring",
                    stiffness: 300,
                    damping: 30
                }}
                className="hidden lg:flex fixed inset-y-0 left-0 z-40 bg-white/80 backdrop-blur-xl shadow-sm border-r border-gray-100/50 flex-col h-screen"
            >
                <SidebarContent />
            </motion.aside>
        </>
    );
}
