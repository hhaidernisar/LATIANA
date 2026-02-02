import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';


import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function POST(request: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
        }


        const body = await request.json();
        const { listId, contacts, workspaceId } = body;

        if (!listId || !contacts || !Array.isArray(contacts)) {
            return NextResponse.json({ success: false, error: 'Invalid request data' }, { status: 400 });
        }

        let savedCount = 0;
        const errors = [];

        for (const contactData of contacts) {
            try {
                // Check if contact exists in workspace
                // We use workspaceId + email as unique constraint
                if (!contactData.email) continue;

                // Prepare custom fields
                const customFields = {
                    ...contactData.customFields,
                    hunterData: contactData.hunterData // store raw hunter data if needed
                };

                const contact = await prisma.contact.upsert({
                    where: {
                        workspaceId_email: {
                            workspaceId: workspaceId,
                            email: contactData.email
                        }
                    },
                    update: {
                        firstName: contactData.firstName || undefined,
                        lastName: contactData.lastName || undefined,
                        company: contactData.company || undefined,
                        jobTitle: contactData.jobTitle || undefined,
                        linkedinUrl: contactData.linkedinUrl || undefined,
                        // Merge tags if needed, or just append? Let's just keep existing or add 'hunter'
                        // For now simple update.
                        customFields: customFields
                    },
                    create: {
                        workspaceId: workspaceId,
                        email: contactData.email,
                        firstName: contactData.firstName,
                        lastName: contactData.lastName,
                        company: contactData.company,
                        jobTitle: contactData.jobTitle,
                        linkedinUrl: contactData.linkedinUrl,
                        status: 'active',
                        source: 'hunter',
                        customFields: customFields
                    }
                });

                // Add to list
                await prisma.contactListMember.upsert({
                    where: {
                        contactId_listId: {
                            contactId: contact.id,
                            listId: listId
                        }
                    },
                    update: {},
                    create: {
                        contactId: contact.id,
                        listId: listId
                    }
                });

                savedCount++;
            } catch (err) {
                console.error(`Failed to save contact ${contactData.email}:`, err);
                errors.push({ email: contactData.email, error: 'Failed to save' });
            }
        }

        // Update list count
        await prisma.contactList.update({
            where: { id: listId },
            data: {
                contactCount: {
                    increment: savedCount
                }
            }
        });

        return NextResponse.json({ success: true, savedCount, errors });

    } catch (error) {
        console.error('Error saving Hunter contacts:', error);
        return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
    }
}
