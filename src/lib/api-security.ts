import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { headers } from 'next/headers';


type RequestUser = {
    id: string;
    email?: string | null;
    name?: string | null;
    image?: string | null;
    role?: string;
};

// ... (skipping unchanged parts)

/**
 * Utility functions for API route security
 */

/**
 * Get authenticated user from session
 * @returns User session or null if not authenticated
 */
export async function getAuthenticatedUser() {
    const session = await getServerSession(authOptions);
    return session?.user || null;
}

/**
 * Get user's workspace ID
 * @param userId - User ID
 * @returns Workspace ID or null
 */
export async function getUserWorkspace(userId: string): Promise<string | null> {
    // We are now using implicit workspaces (userId = workspaceId)
    // But keeping this function structure for compatibility if we revert or expand
    return userId;
}

/**
 * Verify user has access to a workspace
 * @param userId - User ID
 * @param workspaceId - Workspace ID to check
 * @returns true if user has access
 */
export async function verifyWorkspaceAccess(
    userId: string,
    workspaceId: string
): Promise<boolean> {
    return userId === workspaceId;
}

/**
 * Require authentication for API route
 * Returns error response if not authenticated
 */
export async function requireAuth() {
    let user: RequestUser | null = null;

    // 1. NextAuth Session
    const session = await getServerSession(authOptions);

    if (session?.user?.email) {
        return {
            error: null,
            user: {
                id: (session.user as any).id || session.user.email,
                email: session.user.email,
                name: session.user.name || undefined,
                image: session.user.image || null,
                role: (session.user as any).role || 'SDR',
            },
            workspaceId: (session.user as any).workspaceId || (session.user as any).id || session.user.email,
        };
    }

    // 2. Try API Key (Integration/Zapier/n8n)
    try {
        const headersList = await headers();
        const apiKey = headersList.get('X-API-Key');

        if (apiKey) {
            const integration = await prisma.integration.findFirst({
                where: { apiKey, isActive: true },
                select: { workspaceId: true, name: true }
            });

            if (integration) {
                // Return authentication as a "System/Integration" user
                // We fake a user object or make 'user' optional in the return type?
                // RequestUser requires 'id'. Let's use the integration ID or a placeholder.
                // We'll use "integration" as the ID prefix to avoid collision.

                // Wait, we need the integration ID. 
                const fullIntegration = await prisma.integration.findFirst({
                    where: { apiKey, isActive: true },
                    select: { id: true, workspaceId: true, name: true }
                });

                if (fullIntegration) {
                    return {
                        error: null,
                        user: {
                            id: `integration:${fullIntegration.id}`,
                            email: `integration+${fullIntegration.id}@system.local`,
                            name: fullIntegration.name,
                            image: null,
                            role: 'ADMIN' // Integrations usually have high privileges
                        },
                        workspaceId: fullIntegration.workspaceId
                    };
                }
            }
        }
    } catch (e) {
        console.error('API Key auth error:', e);
    }

    // 3. Fallback to NextAuth Session (Legacy/Dev)
    if (!user) {
        const session = await getAuthenticatedUser();
        if (session && session.email) {
            return {
                error: null,
                user: {
                    id: (session as any).id || session.email,
                    email: session.email,
                    name: session.name || undefined,
                    image: session.image || null,
                    role: (session as any).role || 'SDR',
                },
                workspaceId: (session as any).id || session.email,
            };
        }
    }

    return {
        error: NextResponse.json(
            { error: 'Unauthorized', message: 'You must be logged in to access this resource' },
            { status: 401 }
        ),
        user: null,
        workspaceId: null,
    };
}

/**
 * Verify resource belongs to user's workspace
 * @param resourceWorkspaceId - Workspace ID of the resource
 * @param userWorkspaceId - User's workspace ID
 * @returns Error response or null
 */
export function verifyResourceAccess(
    resourceWorkspaceId: string,
    userWorkspaceId: string
): NextResponse | null {
    if (resourceWorkspaceId !== userWorkspaceId) {
        return NextResponse.json(
            {
                error: 'Forbidden',
                message: 'You do not have access to this resource',
            },
            { status: 403 }
        );
    }

    return null;
}

/**
 * Sanitize input to prevent XSS and injection attacks
 * @param input - Input string
 * @returns Sanitized string
 */
export function sanitizeInput(input: string): string {
    if (typeof input !== 'string') return '';

    return input
        .replace(/[<>]/g, '') // Remove < and >
        .trim()
        .slice(0, 10000); // Limit length
}

/**
 * Validate email address format
 * @param email - Email address
 * @returns true if valid
 */
export function isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

/**
 * Validate UUID format
 * @param id - UUID string
 * @returns true if valid UUID
 */
export function isValidUUID(id: string): boolean {
    const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(id);
}

/**
 * Create error response with consistent format
 */
export function createErrorResponse(
    message: string,
    status: number = 400,
    additionalData?: Record<string, any>
): NextResponse {
    return NextResponse.json(
        {
            error: true,
            message,
            ...additionalData,
        },
        { status }
    );
}

/**
 * Create success response with consistent format
 */
export function createSuccessResponse<T>(
    data: T,
    message?: string,
    status: number = 200
): NextResponse {
    return NextResponse.json(
        {
            success: true,
            ...(message && { message }),
            data,
        },
        { status }
    );
}
