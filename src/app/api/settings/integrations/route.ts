import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, verifyResourceAccess, isValidUUID, sanitizeInput } from '@/lib/api-security';
import prisma from '@/lib/db';

/**
 * GET /api/settings/integrations
 * List workspace integrations
 */
export async function GET(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const integrations = await prisma.integration.findMany({
            where: { workspaceId },
            orderBy: { createdAt: 'desc' },
            select: {
                id: true,
                name: true,
                slug: true,
                isActive: true,
                createdAt: true,
                config: true // Careful exposing config if it has sensitive data? Webhook URLs are semi-sensitive.
            }
        });

        return NextResponse.json({ success: true, data: integrations });
    } catch (error) {
        console.error('Error fetching integrations:', error);
        return NextResponse.json({ error: 'Failed to fetch integrations' }, { status: 500 });
    }
}

/**
 * POST /api/settings/integrations
 * Create/Update integration
 */
export async function POST(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const body = await request.json();
        const { id, name, slug, config, isActive } = body;

        // Validation
        if (!slug || !name) {
            return NextResponse.json({ error: 'Name and slug required' }, { status: 400 });
        }

        const validSlugs = ['slack_webhook', 'teams_webhook', 'custom_webhook'];
        if (!validSlugs.includes(slug)) {
            // Allow other slugs??
        }

        if (id) {
            if (!isValidUUID(id)) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 });

            // Verify ownership
            const existing = await prisma.integration.findUnique({ where: { id } });
            if (!existing || existing.workspaceId !== workspaceId) {
                return NextResponse.json({ error: 'Integration not found' }, { status: 404 });
            }

            const updated = await prisma.integration.update({
                where: { id },
                data: {
                    name,
                    config: config || existing.config,
                    isActive: isActive !== undefined ? isActive : existing.isActive
                }
            });
            return NextResponse.json({ success: true, data: updated });
        } else {
            // Create
            // Check uniqueness of slug if desired? Schema says unique([workspaceId, slug])
            const created = await prisma.integration.upsert({
                where: {
                    workspaceId_slug: { workspaceId, slug }
                },
                update: {
                    name,
                    config,
                    isActive: isActive !== undefined ? isActive : true
                },
                create: {
                    workspaceId,
                    name,
                    slug,
                    config,
                    isActive: true
                }
            });
            return NextResponse.json({ success: true, data: created });
        }

    } catch (error) {
        console.error('Error saving integration:', error);
        return NextResponse.json({ error: 'Failed to save integration' }, { status: 500 });
    }
}

/**
 * DELETE /api/settings/integrations
 */
export async function DELETE(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');

        if (!id || !isValidUUID(id)) {
            return NextResponse.json({ error: 'ID required' }, { status: 400 });
        }

        const existing = await prisma.integration.findUnique({ where: { id } });
        if (!existing || existing.workspaceId !== workspaceId) {
            return NextResponse.json({ error: 'Integration not found' }, { status: 404 });
        }

        await prisma.integration.delete({ where: { id } });

        return NextResponse.json({ success: true });

    } catch (error) {
        console.error('Error deleting integration:', error);
        return NextResponse.json({ error: 'Failed to delete integration' }, { status: 500 });
    }
}
