'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSession, signOut } from 'next-auth/react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const pageTitle: Record<string, string> = {
    '/dashboard': 'Dashboard',
    '/dashboard/email-accounts': 'Email Accounts',
    '/dashboard/contacts': 'Contacts',
    '/dashboard/campaigns': 'Campaigns',
    '/dashboard/warmup': 'Email Warmup',
    '/dashboard/inbox': 'Inbox',
    '/dashboard/templates': 'Templates',
    '/dashboard/analytics': 'Analytics',
    '/dashboard/settings': 'Settings',
    '/dashboard/security': 'Security',
};

export function Header() {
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


    const title = pageTitle[pathname] || 'Dashboard';

    return (
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 lg:px-8">
            <div className="flex items-center gap-4">
                <h1 className="text-xl font-semibold text-primary hidden sm:block">
                    {title}
                </h1>
            </div>

            <div className="flex items-center gap-3">
                <div id="header-actions" />
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="relative h-10 w-10 rounded-full ring-2 ring-white shadow-sm p-0 overflow-hidden hover:opacity-90 transition-opacity">
                            <Avatar className="h-full w-full">
                                <AvatarImage src={user?.image || ''} alt={user?.name || ''} />
                                <AvatarFallback className="bg-gradient-to-br from-gray-100 to-gray-200 text-gray-700">
                                    {getInitials(user?.name ?? null)}
                                </AvatarFallback>
                            </Avatar>
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-56 bg-white" align="end" forceMount>
                        <div className="flex items-center justify-start gap-2 p-2">
                            <div className="flex flex-col space-y-1 leading-none">
                                <p className="font-medium">
                                    {user?.name}
                                </p>
                                {user?.email && (
                                    <p className="w-[200px] truncate text-sm text-gray-500">
                                        {user.email}
                                    </p>
                                )}
                            </div>
                        </div>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-red-600 focus:text-red-600 cursor-pointer" onClick={() => signOut()}>
                            <LogOut className="mr-2 h-4 w-4" />
                            <span>Log out</span>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </header>
    );
}
