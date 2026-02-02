import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

// GET - Get a single contact by ID
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const user = { ...session.user, uid: session.user.id };

    const { id } = await params;
    try {
        const contact = await prisma.contact.findFirst({
            where: {
                id,
                workspaceId: user.uid
            },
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

        if (!contact) {
            return NextResponse.json({ error: 'Contact not found' }, { status: 404 });
        }

        return NextResponse.json({
            success: true,
            data: contact
        });
    } catch (error) {
        console.error('Error fetching contact:', error);
        return NextResponse.json({ error: 'Failed to fetch contact' }, { status: 500 });
    }
}

// PUT - Update a single contact
export async function PUT(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const user = { ...session.user, uid: session.user.id };

    const { id } = await params;
    try {
        const body = await request.json();

        // Verify the contact belongs to this user
        const existing = await prisma.contact.findFirst({
            where: {
                id,
                workspaceId: user.uid
            }
        });

        if (!existing) {
            return NextResponse.json({ error: 'Contact not found' }, { status: 404 });
        }

        const updated = await prisma.contact.update({
            where: { id },
            data: {
                email: body.email,
                firstName: body.firstName,
                lastName: body.lastName,
                phone: body.phone,
                company: body.company,
                jobTitle: body.jobTitle,
                linkedinUrl: body.linkedinUrl,
                website: body.website,
                customFields: body.customFields
            }
        });

        return NextResponse.json({
            success: true,
            data: updated
        });
    } catch (error) {
        console.error('Error updating contact:', error);
        return NextResponse.json({ error: 'Failed to update contact' }, { status: 500 });
    }
}

// DELETE - Delete a single contact
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const user = { ...session.user, uid: session.user.id };

    const { id } = await params;
    try {
        // Verify the contact belongs to this user
        const existing = await prisma.contact.findFirst({
            where: {
                id,
                workspaceId: user.uid
            }
        });

        if (!existing) {
            return NextResponse.json({ error: 'Contact not found' }, { status: 404 });
        }

        await prisma.contact.delete({
            where: { id }
        });

        return NextResponse.json({
            success: true,
            message: 'Contact deleted'
        });
    } catch (error) {
        console.error('Error deleting contact:', error);
        return NextResponse.json({ error: 'Failed to delete contact' }, { status: 500 });
    }
}
