import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

/**
 * GET /api/hunter/sessions
 * List all Hunter.io sessions for the authenticated user's workspace
 * Query params: status (optional), limit (optional), offset (optional)
 */
export async function GET(request: NextRequest) {
    try {
        const authSession = await getServerSession(authOptions);
        if (!authSession || !authSession.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const workspaceId = (authSession.user as any).workspaceId || authSession.user.id;

        // Get query params
        const { searchParams } = new URL(request.url);
        const status = searchParams.get('status');
        const limit = parseInt(searchParams.get('limit') || '50');
        const offset = parseInt(searchParams.get('offset') || '0');

        // Build where clause
        const where: any = { workspaceId };
        if (status) {
            where.status = status;
        }

        // Fetch sessions
        const sessions = await prisma.hunterSession.findMany({
            where,
            include: {
                _count: {
                    select: { results: true }
                }
            },
            orderBy: { createdAt: 'desc' },
            take: limit,
            skip: offset
        });

        // Get total count
        const total = await prisma.hunterSession.count({ where });

        return NextResponse.json({
            sessions,
            total,
            limit,
            offset
        });
    } catch (error: any) {
        console.error('Error fetching Hunter sessions:', error);
        return NextResponse.json(
            { error: 'Internal server error', details: error.message },
            { status: 500 }
        );
    }
}

/**
 * POST /api/hunter/sessions
 * Create a new Hunter.io search session
 * Body: { name: string, urls?: string[] }
 */
export async function POST(request: NextRequest) {
    try {
        const authSession = await getServerSession(authOptions);
        if (!authSession || !authSession.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const workspaceId = (authSession.user as any).workspaceId || authSession.user.id;

        // Parse body
        const body = await request.json();
        const { name, urls = [] } = body;

        if (!name || typeof name !== 'string') {
            return NextResponse.json(
                { error: 'Session name is required' },
                { status: 400 }
            );
        }

        // Create session
        const session = await prisma.hunterSession.create({
            data: {
                workspaceId,
                name,
                urls,
                processedUrls: [],
                failedUrls: [],
                totalUrls: urls.length,
                status: 'new'
            },
            include: {
                _count: {
                    select: { results: true }
                }
            }
        });

        return NextResponse.json(session, { status: 201 });
    } catch (error: any) {
        console.error('Error creating Hunter session:', error);
        return NextResponse.json(
            { error: 'Internal server error', details: error.message },
            { status: 500 }
        );
    }
}
