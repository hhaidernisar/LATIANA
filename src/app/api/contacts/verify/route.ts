import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { verifyEmail } from '@/lib/verification';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

// POST - Verify email addresses
export async function POST(request: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const user = { ...session.user, uid: session.user.id };

    try {
        const body = await request.json();
        const { ids } = body;

        if (!ids || !Array.isArray(ids) || ids.length === 0) {
            return NextResponse.json({ error: 'Contact IDs required' }, { status: 400 });
        }

        // Fetch contacts
        const contacts = await prisma.contact.findMany({
            where: { id: { in: ids } },
            select: { id: true, email: true, customFields: true },
        });

        const results = {
            valid: 0,
            invalid: 0,
            unknown: 0,
            processed: 0,
        };

        // Process each contact
        for (const contact of contacts) {
            // Verify using shared library
            let validation = 'unknown';
            const result = await verifyEmail(contact.email);
            validation = result;

            if (validation === 'valid') {
                results.valid++;
            } else if (validation === 'invalid') {
                results.invalid++;
            } else {
                results.unknown++; // Should not happen with current lib logic but safe to keep
            }

            // Update contact with validation result
            const existingCustomFields = (contact.customFields as Record<string, unknown>) || {};
            await prisma.contact.update({
                where: { id: contact.id },
                data: {
                    customFields: {
                        ...existingCustomFields,
                        validation,
                        verifiedAt: new Date().toISOString(),
                    },
                },
            });

            results.processed++;
        }

        return NextResponse.json({
            success: true,
            results,
        });
    } catch (error) {
        console.error('Error verifying contacts:', error);
        return NextResponse.json({ error: 'Failed to verify contacts' }, { status: 500 });
    }
}
