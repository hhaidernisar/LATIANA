'use client';

import React from 'react';
import { Sidebar } from '@/components/dashboard/Sidebar';
import { Header } from '@/components/dashboard/Header';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

import { ValidationProvider } from '@/contexts/ValidationContext';
import ValidationProgressWidget from '@/components/contacts/ValidationProgressWidget';

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const { data: session, status } = useSession();
    const user = session?.user;
    const loading = status === 'loading';
    const router = useRouter();
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

    useEffect(() => {
        if (!loading && !user) {
            router.push('/login');
        }
    }, [user, loading, router]);

    if (loading) {
        // ... (Skeleton code omitted for brevity as it is unchanged)
        return (
            <div className="min-h-screen bg-whiteout flex">
                {/* Sidebar Skeleton */}
                <div className="hidden lg:flex w-72 flex-col fixed inset-y-0 z-50 bg-white border-r border-gray-200">
                    <div className="p-6">
                        <Skeleton className="h-8 w-32" />
                    </div>
                    <div className="flex-1 px-4 space-y-4">
                        {[1, 2, 3, 4, 5].map((i) => (
                            <Skeleton key={i} className="h-10 w-full" />
                        ))}
                    </div>
                    <div className="p-4 border-t border-gray-200">
                        <div className="flex items-center gap-3">
                            <Skeleton className="h-10 w-10 rounded-full" />
                            <div className="space-y-2">
                                <Skeleton className="h-4 w-24" />
                                <Skeleton className="h-3 w-32" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Main Content Skeleton */}
                <div className="flex-1 lg:pl-72 transition-all duration-300">
                    {/* Header Skeleton */}
                    <header className="h-16 border-b border-gray-200 bg-white/50 backdrop-blur-xl px-8 flex items-center justify-between sticky top-0 z-40">
                        <Skeleton className="h-8 w-48" />
                        <div className="flex items-center gap-4">
                            <Skeleton className="h-9 w-9 rounded-full" />
                            <Skeleton className="h-9 w-9 rounded-full" />
                        </div>
                    </header>

                    {/* Page Content Skeleton */}
                    <main className="p-4 lg:p-8 space-y-6">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
                            <div className="space-y-2">
                                <Skeleton className="h-8 w-48" />
                                <Skeleton className="h-4 w-64" />
                            </div>
                            <Skeleton className="h-10 w-32" />
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            {[1, 2, 3].map((i) => (
                                <Skeleton key={i} className="h-32 rounded-xl" />
                            ))}
                        </div>
                        <Skeleton className="h-96 rounded-xl" />
                    </main>
                </div>
            </div>
        );
    }

    if (!user) {
        return null;
    }

    return (
        <ValidationProvider>
            <div className="min-h-screen bg-whiteout ">
                <Sidebar collapsed={sidebarCollapsed} setCollapsed={setSidebarCollapsed} />
                <div
                    className={`transition-all duration-300 ${sidebarCollapsed ? 'lg:pl-[80px]' : 'lg:pl-[280px]'
                        }`}
                >
                    <Header />
                    <main className="p-4 lg:p-8">{children}</main>
                    <ValidationProgressWidget />
                </div>
            </div>
        </ValidationProvider>
    );
}
