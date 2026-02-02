import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, verifyResourceAccess, isValidUUID, sanitizeInput } from '@/lib/api-security';
import prisma from '@/lib/db';
import { UserRole } from '@prisma/client';

/**
 * GET /api/unified-inbox/conversations
 * List conversations with filtering (Shared Inbox)
 */
export async function GET(request: NextRequest) {
    const { error, user, workspaceId } = await requireAuth();
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '20');
    const status = searchParams.get('status'); // open, closed, snoozed, etc.
    const assignedTo = searchParams.get('assignedTo'); // 'me', 'unassigned', or userId
    const search = searchParams.get('search');
    const leadEmail = searchParams.get('leadEmail');

    try {
        const where: any = { workspaceId };

        if (status) {
            where.status = status;
        }

        if (assignedTo) {
            if (assignedTo === 'me') {
                where.assignedTo = user?.id;
            } else if (assignedTo === 'unassigned') {
                where.assignedTo = null;
            } else if (isValidUUID(assignedTo)) {
                where.assignedTo = assignedTo;
            }
        }

        if (leadEmail) {
            where.leadEmail = leadEmail;
        }

        if (search) {
            const sanitized = sanitizeInput(search);
            where.OR = [
                { leadEmail: { contains: sanitized, mode: 'insensitive' } },
                { leadName: { contains: sanitized, mode: 'insensitive' } },
                { messages: { some: { bodyText: { contains: sanitized, mode: 'insensitive' } } } } // Expensive query!
            ];
        }

        const total = await prisma.uniboxConversation.count({ where });

        const conversations = await prisma.uniboxConversation.findMany({
            where,
            orderBy: { lastMessageAt: 'desc' },
            skip: (page - 1) * pageSize,
            take: pageSize,
            include: {
                contact: {
                    select: { id: true, firstName: true, lastName: true, company: true, email: true }
                },
                messages: {
                    orderBy: { sentAt: 'desc' },
                    take: 1 // Preview
                }
            }
        });

        return NextResponse.json({
            success: true,
            data: conversations,
            total,
            page,
            pageSize,
            totalPages: Math.ceil(total / pageSize)
        });

    } catch (error) {
        console.error('Error fetching conversations:', error);
        return NextResponse.json({ error: 'Failed to fetch conversations' }, { status: 500 });
    }
}

/**
 * PUT /api/unified-inbox/conversations
 * Update conversation (assign, close, snooze)
 */
export async function PUT(request: NextRequest) {
    const { error, user, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const body = await request.json();
        const { id, assignedTo, status, snoozeUntil } = body;

        if (!id || !isValidUUID(id)) {
            return NextResponse.json({ error: 'Valid conversation ID required' }, { status: 400 });
        }

        const conversation = await prisma.uniboxConversation.findUnique({
            where: { id },
            select: { workspaceId: true }
        });

        if (!conversation) {
            return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
        }

        const accessError = verifyResourceAccess(conversation.workspaceId, workspaceId);
        if (accessError) return accessError;

        const updates: any = {};
        if (assignedTo !== undefined) {
            // Validate user is in workspace? For now, assumed.
            // Special case: null to unassign
            if (assignedTo === null || isValidUUID(assignedTo)) {
                updates.assignedTo = assignedTo;
            }
        }
        if (status) updates.status = status;
        if (snoozeUntil) updates.snoozedUntil = new Date(snoozeUntil);

        const updated = await prisma.uniboxConversation.update({
            where: { id },
            data: updates
        });

        // Log assignment if changed
        // We could use ActivityService here if we had `oldValue` comparison, but simple log is fine.

        return NextResponse.json({ success: true, data: updated });

    } catch (error) {
        console.error('Error updating conversation:', error);
        return NextResponse.json({ error: 'Failed to update conversation' }, { status: 500 });
    }
}
