import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebase/admin';
import prisma from '@/lib/db';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

async function verifyAuth() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return null;
    }
    return { ...session.user, uid: session.user.id };
}

// GET - Get single contact list
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const user = await verifyAuth();
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    try {
        const list = await prisma.contactList.findUnique({
            where: { id },
            include: {
                _count: {
                    select: { contacts: true }
                }
            }
        });

        if (!list) {
            return NextResponse.json({ error: 'List not found' }, { status: 404 });
        }

        // Verify ownership
        if (list.workspaceId !== user.uid) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
        }

        return NextResponse.json({
            success: true,
            data: {
                ...list,
                contactCount: list._count.contacts,
                _count: undefined
            }
        });
    } catch (error) {
        console.error('Error fetching contact list:', error);
        return NextResponse.json({ error: 'Failed to fetch contact list' }, { status: 500 });
    }
}

// PUT - Update contact list
export async function PUT(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const user = await verifyAuth();
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    try {
        // Verify ownership
        const existing = await prisma.contactList.findUnique({ where: { id } });
        if (!existing || existing.workspaceId !== user.uid) {
            return NextResponse.json({ error: 'List not found or unauthorized' }, { status: 404 });
        }

        const body = await request.json();
        const { name, description } = body;

        const updated = await prisma.contactList.update({
            where: { id },
            data: {
                ...(name && { name }),
                ...(description !== undefined && { description }),
            }
        });

        return NextResponse.json({ success: true, data: updated });
    } catch (error) {
        console.error('Error updating contact list:', error);
        return NextResponse.json({ error: 'Failed to update contact list' }, { status: 500 });
    }
}

// DELETE - Delete contact list
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const user = await verifyAuth();
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;

    try {
        // Verify ownership
        const existing = await prisma.contactList.findUnique({ where: { id } });
        if (!existing || existing.workspaceId !== user.uid) {
            return NextResponse.json({ error: 'List not found or unauthorized' }, { status: 404 });
        }

        // Delete the list - ContactListMember entries will be cascade deleted
        await prisma.contactList.delete({ where: { id } });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting contact list:', error);
        return NextResponse.json({ error: 'Failed to delete contact list' }, { status: 500 });
    }
}
