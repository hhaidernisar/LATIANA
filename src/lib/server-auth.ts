import { getServerSession } from 'next-auth';
import { NextRequest, NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth';
import { headers } from 'next/headers';


/**
 * Server-side authentication utilities for API routes
 */

export interface AuthenticatedUser {
    id: string;
    email: string;
    name?: string;
    workspaceId: string; // Made required
}

/**
 * Require authentication for API routes
 * Returns the authenticated user or throws an error
 */
export async function requireAuth(
    request?: NextRequest
): Promise<AuthenticatedUser> {
    // 1. NextAuth Session
    const session = await getServerSession(authOptions);

    if (!session || !session.user || !session.user.email) {
        throw new Error('Unauthorized');
    }

    return {
        id: (session.user as any).id || session.user.email,
        email: session.user.email,
        name: session.user.name || undefined,
        workspaceId: (session.user as any).workspaceId || (session.user as any).id, // Fallback to ID if workspaceId missing
    };
}

/**
 * Get authenticated user without throwing error
 * Returns null if not authenticated
 */
export async function getAuthUser(): Promise<AuthenticatedUser | null> {
    try {
        return await requireAuth();
    } catch {
        return null;
    }
}

/**
 * Middleware to handle authentication errors
 */
export function handleAuthError(error: any): NextResponse {
    if (error.message === 'Unauthorized') {
        return NextResponse.json(
            { error: 'Unauthorized', message: 'Authentication required' },
            { status: 401 }
        );
    }

    console.error('Auth error:', error);
    return NextResponse.json(
        { error: 'Internal Server Error', message: error.message },
        { status: 500 }
    );
}

/**
 * Check if user has workspace access
 */
export async function canAccessWorkspace(
    userId: string,
    workspaceId: string
): Promise<boolean> {
    // Check if user is accessing their own workspace
    // In the future this can be expanded to check team permissions/roles
    return userId === workspaceId;
}
