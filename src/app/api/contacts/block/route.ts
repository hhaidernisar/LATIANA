import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

// POST - Block email addresses (add to global block list)
export async function POST(request: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const user = { ...session.user, uid: session.user.id };

    try {
        const body = await request.json();
        const { ids } = body;
        const workspaceId = user.uid;

        if (!ids || !Array.isArray(ids) || ids.length === 0) {
            return NextResponse.json({ error: 'Contact IDs required' }, { status: 400 });
        }

        // Fetch contacts to get emails
        const contacts = await prisma.contact.findMany({
            where: { id: { in: ids } },
            select: { id: true, email: true },
        });

        const results = {
            blocked: 0,
            errors: 0,
        };

        // Block each contact
        for (const contact of contacts) {
            try {
                // Update contact status to blocked
                await prisma.contact.update({
                    where: { id: contact.id },
                    data: {
                        status: 'blocked',
                        customFields: {
                            blockedAt: new Date().toISOString(),
                            blockedBy: user.uid,
                        },
                    },
                });

                // Also add to blocked emails table if it exists
                // For now, we just update the contact status
                results.blocked++;
            } catch (err) {
                console.error('Error blocking email:', err);
                results.errors++;
            }
        }

        return NextResponse.json({
            success: true,
            results,
        });
    } catch (error) {
        console.error('Error blocking emails:', error);
        return NextResponse.json({ error: 'Failed to block emails' }, { status: 500 });
    }
}
