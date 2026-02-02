import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { requireAuth, verifyResourceAccess, isValidUUID, sanitizeInput } from '@/lib/api-security';

/**
 * GET /api/contact-lists
 * List contact lists for authenticated user's workspace
 */
export async function GET(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    console.log('[ContactLists GET] WorkspaceId from auth:', workspaceId);

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '20');

    try {
        const where = {
            workspaceId,
            ...(search && {
                name: { contains: sanitizeInput(search), mode: 'insensitive' as const }
            })
        };

        console.log('[ContactLists GET] Query where:', where);

        const [lists, totalCount] = await Promise.all([
            prisma.contactList.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * pageSize,
                take: pageSize,
                include: {
                    _count: {
                        select: { contacts: true }
                    }
                }
            }),
            prisma.contactList.count({ where })
        ]);

        console.log('[ContactLists GET] Found', totalCount, 'lists');

        // Transform to include actual contact count
        const transformedLists = lists.map(list => ({
            ...list,
            contactCount: list._count.contacts,
            _count: undefined
        }));

        return NextResponse.json({
            success: true,
            data: transformedLists,
            total: totalCount,
            page,
            pageSize,
            totalPages: Math.ceil(totalCount / pageSize)
        });
    } catch (error) {
        console.error('Error fetching contact lists:', error);
        return NextResponse.json({ error: 'Failed to fetch contact lists' }, { status: 500 });
    }
}

/**
 * POST /api/contact-lists
 * Create contact list in user's workspace
 */
export async function POST(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const body = await request.json();
        const { name, description } = body;

        if (!name) {
            return NextResponse.json({ error: 'List name is required' }, { status: 400 });
        }

        const list = await prisma.contactList.create({
            data: {
                workspaceId,
                name: sanitizeInput(name),
                description: description ? sanitizeInput(description) : null,
                contactCount: 0,
            }
        });

        return NextResponse.json({
            success: true,
            data: list,
        });
    } catch (error) {
        console.error('Error creating contact list:', error);
        return NextResponse.json({ error: 'Failed to create contact list' }, { status: 500 });
    }
}

/**
 * PUT /api/contact-lists
 * Update contact list - verify ownership
 */
export async function PUT(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const body = await request.json();
        const { id, ...updates } = body;

        if (!id || !isValidUUID(id)) {
            return NextResponse.json({ error: 'Valid list ID required' }, { status: 400 });
        }

        // Verify list belongs to user's workspace
        const list = await prisma.contactList.findUnique({
            where: { id },
            select: { workspaceId: true }
        });

        if (!list) {
            return NextResponse.json({ error: 'List not found' }, { status: 404 });
        }

        const accessError = verifyResourceAccess(list.workspaceId, workspaceId);
        if (accessError) return accessError;

        // Sanitize string fields
        const sanitizedUpdates: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(updates)) {
            if (typeof value === 'string') {
                sanitizedUpdates[key] = sanitizeInput(value);
            } else {
                sanitizedUpdates[key] = value;
            }
        }

        await prisma.contactList.update({
            where: { id },
            data: sanitizedUpdates
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error updating contact list:', error);
        return NextResponse.json({ error: 'Failed to update contact list' }, { status: 500 });
    }
}

/**
 * DELETE /api/contact-lists
 * Delete contact list - verify ownership
 */
export async function DELETE(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');
        const idsParam = searchParams.get('ids');

        // Handle Bulk Delete
        if (idsParam) {
            const ids = idsParam.split(',').filter(id => isValidUUID(id));
            if (ids.length === 0) {
                return NextResponse.json({ error: 'No valid IDs provided' }, { status: 400 });
            }

            // Verify ownership of all lists before deleting
            const count = await prisma.contactList.count({
                where: {
                    id: { in: ids },
                    workspaceId
                }
            });

            if (count !== ids.length) {
                return NextResponse.json({ error: 'One or more lists not found or unauthorized' }, { status: 403 });
            }

            // Delete contacts in these lists first (optional if cascade is set, but safer to be explicit or let DB handle it)
            // Prisma schema likely has cascading delete for ContactListMember

            await prisma.contactList.deleteMany({
                where: {
                    id: { in: ids },
                    workspaceId // Redundant safety check
                }
            });

            return NextResponse.json({ success: true, count: ids.length });
        }

        // Handle Single Delete (Backward Compatibility)
        if (!id || !isValidUUID(id)) {
            return NextResponse.json({ error: 'Valid list ID required' }, { status: 400 });
        }

        // Verify list belongs to user's workspace
        const list = await prisma.contactList.findUnique({
            where: { id },
            select: { workspaceId: true }
        });

        if (!list) {
            return NextResponse.json({ error: 'List not found' }, { status: 404 });
        }

        const accessError = verifyResourceAccess(list.workspaceId, workspaceId);
        if (accessError) return accessError;

        await prisma.contactList.delete({ where: { id } });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting contact list:', error);
        return NextResponse.json({ error: 'Failed to delete contact list' }, { status: 500 });
    }
}
