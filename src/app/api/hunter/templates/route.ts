import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

/**
 * GET /api/hunter/templates
 * List all Hunter.io domain templates for the authenticated user's workspace
 */
export async function GET(request: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const workspaceId = (session.user as any).workspaceId || session.user.id;

        // Fetch templates
        const templates = await prisma.hunterTemplate.findMany({
            where: { workspaceId },
            orderBy: { createdAt: 'desc' }
        });

        return NextResponse.json({ templates });
    } catch (error: any) {
        console.error('Error fetching Hunter templates:', error);
        return NextResponse.json(
            { error: 'Internal server error', details: error.message },
            { status: 500 }
        );
    }
}

/**
 * POST /api/hunter/templates
 * Create a new Hunter.io domain template
 * Body: { name: string, domains: string[] }
 */
export async function POST(request: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const workspaceId = (session.user as any).workspaceId || session.user.id;

        // Parse body
        const body = await request.json();
        const { name, domains } = body;

        if (!name || typeof name !== 'string') {
            return NextResponse.json(
                { error: 'Template name is required' },
                { status: 400 }
            );
        }

        if (!domains || !Array.isArray(domains) || domains.length === 0) {
            return NextResponse.json(
                { error: 'Domains array is required' },
                { status: 400 }
            );
        }

        // Validate domains
        const validDomains = domains.filter(d => typeof d === 'string' && d.trim().length > 0);

        if (validDomains.length === 0) {
            return NextResponse.json(
                { error: 'No valid domains provided' },
                { status: 400 }
            );
        }

        // Create template
        const template = await prisma.hunterTemplate.create({
            data: {
                workspaceId,
                name,
                domains: validDomains
            }
        });

        return NextResponse.json(template, { status: 201 });
    } catch (error: any) {
        console.error('Error creating Hunter template:', error);
        return NextResponse.json(
            { error: 'Internal server error', details: error.message },
            { status: 500 }
        );
    }
}

/**
 * DELETE /api/hunter/templates
 * Delete Hunter.io template(s)
 * Body: { templateIds: string[] }
 */
export async function DELETE(request: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const workspaceId = (session.user as any).workspaceId || session.user.id;

        // Parse body
        const body = await request.json();
        const { templateIds } = body;

        if (!templateIds || !Array.isArray(templateIds) || templateIds.length === 0) {
            return NextResponse.json(
                { error: 'templateIds array is required' },
                { status: 400 }
            );
        }

        // Delete templates (verify ownership)
        const result = await prisma.hunterTemplate.deleteMany({
            where: {
                id: { in: templateIds },
                workspaceId
            }
        });

        return NextResponse.json({
            success: true,
            deleted: result.count
        });
    } catch (error: any) {
        console.error('Error deleting Hunter templates:', error);
        return NextResponse.json(
            { error: 'Internal server error', details: error.message },
            { status: 500 }
        );
    }
}
