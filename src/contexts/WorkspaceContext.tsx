'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { Workspace } from '@/types';

interface WorkspaceContextType {
    workspace: Workspace | null;
    workspaceId: string | null;
    loading: boolean;
    setWorkspaceId: (id: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(undefined);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
    const { data: session, status } = useSession();
    const user = session?.user;
    const authLoading = status === 'loading';
    const [workspace, setWorkspace] = useState<Workspace | null>(null);
    const [workspaceId, setWorkspaceId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (authLoading) return;

        if (!user) {
            setWorkspace(null);
            setWorkspaceId(null);
            setLoading(false);
            return;
        }

        // Implicit workspace from user ID
        // In the future this can fetch from an API: /api/workspaces/current
        const defaultWorkspaceId = workspaceId || user.id;

        // Mock workspace object based on User or fetch from API
        // For now, mirroring the AuthContext logic implies strict 1:1 user-workspace
        setWorkspace({
            id: defaultWorkspaceId,
            name: `${user.name || 'User'}'s Workspace`,
            ownerId: user.id,
            createdAt: (user as any).createdAt || new Date(),
            updatedAt: (user as any).updatedAt || new Date(),
        });
        setWorkspaceId(defaultWorkspaceId);
        setLoading(false);
    }, [user, authLoading, workspaceId]);

    return (
        <WorkspaceContext.Provider
            value={{
                workspace,
                workspaceId,
                loading,
                setWorkspaceId,
            }}
        >
            {children}
        </WorkspaceContext.Provider>
    );
}

export function useWorkspace() {
    const context = useContext(WorkspaceContext);
    if (context === undefined) {
        throw new Error('useWorkspace must be used within a WorkspaceProvider');
    }
    return context;
}
