import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { requireAuth, verifyResourceAccess, isValidUUID, sanitizeInput } from '@/lib/api-security';
import { ContactService } from '@/lib/services/contact/ContactService';

/**
 * Helper to normalize emails for duplicate detection (handling aliases)
 * e.g. john.doe+test@gmail.com -> john.doe@gmail.com
 */


/**
 * GET /api/contacts
 * List contacts with pagination and filtering - workspace isolated
 */
export async function GET(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '50');
    const search = searchParams.get('search') || '';
    const listId = searchParams.get('listId');
    const status = searchParams.get('status');

    try {
        // Build where clause with server-verified workspaceId
        const where: Record<string, unknown> = { workspaceId };

        if (status) {
            where.status = status;
        }

        if (search) {
            const sanitized = sanitizeInput(search);
            where.OR = [
                { email: { contains: sanitized, mode: 'insensitive' } },
                { firstName: { contains: sanitized, mode: 'insensitive' } },
                { lastName: { contains: sanitized, mode: 'insensitive' } },
                { company: { contains: sanitized, mode: 'insensitive' } },
            ];
        }

        if (listId) {
            // Verify list belongs to user's workspace
            if (!isValidUUID(listId)) {
                return NextResponse.json({ error: 'Invalid list ID' }, { status: 400 });
            }

            const list = await prisma.contactList.findUnique({
                where: { id: listId },
                select: { workspaceId: true }
            });

            if (!list) {
                return NextResponse.json({ error: 'List not found' }, { status: 404 });
            }

            const accessError = verifyResourceAccess(list.workspaceId, workspaceId);
            if (accessError) return accessError;

            where.lists = {
                some: { listId }
            };
        }

        // Get total count
        const total = await prisma.contact.count({ where });

        // Get paginated results
        const contacts = await prisma.contact.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            skip: (page - 1) * pageSize,
            take: pageSize,
            include: {
                lists: {
                    include: {
                        list: {
                            select: { id: true, name: true }
                        }
                    }
                }
            }
        });

        // Transform to include list names
        const transformedContacts = contacts.map(contact => ({
            ...contact,
            listIds: contact.lists.map(l => l.listId),
            listNames: contact.lists.map(l => l.list.name),
            lists: undefined
        }));

        return NextResponse.json({
            success: true,
            data: transformedContacts,
            total,
            page,
            pageSize,
            totalPages: Math.ceil(total / pageSize),
        });
    } catch (error) {
        console.error('Error fetching contacts:', error);
        return NextResponse.json({ error: 'Failed to fetch contacts' }, { status: 500 });
    }
}

/**
 * POST /api/contacts
 * Create single contact or bulk import - workspace isolated
 */
export async function POST(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const body = await request.json();

        // Verify listId checks are handled in Service or we do it here?
        // Service methods assume workspaceId correctness.
        // We still need to verify listId belongs to workspace if passed, 
        // to prevent users adding contacts to lists they don't own.
        // The service logic assumes we pass valid IDs.
        // Let's keep the lightweight verification here for security.

        if (body.listId) {
            if (!isValidUUID(body.listId)) {
                return NextResponse.json({ error: 'Invalid list ID' }, { status: 400 });
            }
            const list = await prisma.contactList.findUnique({
                where: { id: body.listId },
                select: { workspaceId: true }
            });
            if (!list) return NextResponse.json({ error: 'List not found' }, { status: 404 });

            const accessError = verifyResourceAccess(list.workspaceId, workspaceId);
            if (accessError) return accessError;
        }

        if (Array.isArray(body.contacts)) {
            // Bulk Import
            const results = await ContactService.importContacts(
                workspaceId,
                body.contacts,
                body.listId,
                body.skipDuplicates
            );
            return NextResponse.json({ success: true, results });
        } else {
            // Single Create
            const contact = await ContactService.createContact(workspaceId, body);
            return NextResponse.json({ success: true, data: contact });
        }

    } catch (error: any) {
        console.error('Error creating contact:', error);
        // Handle explicit 409 from service
        if (error.statusCode === 409 || error.message?.includes('already exists')) {
            return NextResponse.json({
                error: error.message,
                existingId: error.existingId
            }, { status: 409 });
        }
        return NextResponse.json({
            error: 'Failed to create contact',
            details: error.message
        }, { status: 500 });
    }
}

/**
 * PUT /api/contacts
 * Update contact - verify ownership
 */
export async function PUT(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const body = await request.json();
        const { id } = body;

        if (!id || !isValidUUID(id)) {
            return NextResponse.json({ error: 'Valid contact ID required' }, { status: 400 });
        }

        // Verify contact belongs to user's workspace
        const existingContact = await prisma.contact.findUnique({
            where: { id },
            select: { workspaceId: true },
        });

        if (!existingContact) {
            return NextResponse.json({ error: 'Contact not found' }, { status: 404 });
        }

        const accessError = verifyResourceAccess(existingContact.workspaceId, workspaceId);
        if (accessError) return accessError;

        await ContactService.updateContact(id, body);

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error updating contact:', error);
        return NextResponse.json({ error: 'Failed to update contact' }, { status: 500 });
    }
}

/**
 * DELETE /api/contacts
 * Delete contact(s) - verify ownership
 */
export async function DELETE(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');
        const ids = searchParams.get('ids')?.split(',');
        const deleteAll = searchParams.get('deleteAll') === 'true';

        if (deleteAll) {
            await ContactService.deleteContacts(workspaceId, undefined, true);
            return NextResponse.json({ success: true, message: 'All contacts deleted' });
        }

        if (id) {
            if (!isValidUUID(id)) return NextResponse.json({ error: 'Invalid contact ID' }, { status: 400 });
            // Single delete using bulk signature
            await ContactService.deleteContacts(workspaceId, [id]);
        } else if (ids && ids.length > 0) {
            // Verify all IDs valid UUIDs
            for (const contactId of ids) {
                if (!isValidUUID(contactId)) {
                    return NextResponse.json({ error: 'Invalid contact ID format' }, { status: 400 });
                }
            }
            await ContactService.deleteContacts(workspaceId, ids);
        } else {
            return NextResponse.json({ error: 'Contact ID(s) required' }, { status: 400 });
        }

        return NextResponse.json({ success: true });

    } catch (error) {
        console.error('Error deleting contact:', error);
        return NextResponse.json({ error: 'Failed to delete contact' }, { status: 500 });
    }
}
