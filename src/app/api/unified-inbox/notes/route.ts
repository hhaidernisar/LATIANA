import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, verifyResourceAccess, isValidUUID, sanitizeInput } from '@/lib/api-security';
import { NoteService } from '@/lib/services/conversation/NoteService';
import prisma from '@/lib/db';

export async function POST(request: NextRequest) {
    const { error, user, workspaceId } = await requireAuth();
    if (error) return error;

    if (!user) return NextResponse.json({ error: 'User required' }, { status: 401 });

    try {
        const body = await request.json();
        const { conversationId, content, isPrivate } = body;

        if (!conversationId || !isValidUUID(conversationId)) {
            return NextResponse.json({ error: 'Valid conversation ID required' }, { status: 400 });
        }

        if (!content || typeof content !== 'string') {
            return NextResponse.json({ error: 'Content required' }, { status: 400 });
        }

        // Verify conversation access
        const conversation = await prisma.uniboxConversation.findUnique({
            where: { id: conversationId },
            select: { workspaceId: true }
        });

        if (!conversation) {
            return NextResponse.json({ error: 'Conversation not found' }, { status: 404 });
        }

        const accessError = verifyResourceAccess(conversation.workspaceId, workspaceId);
        if (accessError) return accessError;

        const note = await NoteService.createNote({
            conversationId,
            userId: user.id,
            content: sanitizeInput(content),
            isPrivate: !!isPrivate
        });

        return NextResponse.json({ success: true, data: note });

    } catch (error) {
        console.error('Error creating note:', error);
        return NextResponse.json({ error: 'Failed to create note' }, { status: 500 });
    }
}
