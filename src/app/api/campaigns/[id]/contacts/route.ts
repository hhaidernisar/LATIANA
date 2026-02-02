import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

/**
 * GET: Fetch contacts for a campaign (for leads tab)
 */
export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        // Fetch campaign contacts with contact details
        const campaignContacts = await prisma.campaignContact.findMany({
            where: { campaignId },
            include: {
                contact: true
            },
            orderBy: { createdAt: 'desc' }
        });

        // Format for frontend
        const contacts = campaignContacts.map(cc => ({
            id: cc.contact.id,
            email: cc.contact.email,
            firstName: cc.contact.firstName,
            lastName: cc.contact.lastName,
            company: cc.contact.company,
            jobTitle: cc.contact.jobTitle,
            phone: cc.contact.phone,
            website: cc.contact.website,
            status: cc.contact.status,
            currentStep: cc.currentStep,
            campaignStatus: cc.status,
            lastSentAt: cc.lastSentAt,
            nextScheduledAt: cc.nextScheduledAt,
            createdAt: cc.contact.createdAt
        }));

        return NextResponse.json({
            success: true,
            data: contacts,
            count: contacts.length
        });
    } catch (error) {
        console.error('Error fetching campaign contacts:', error);
        return NextResponse.json({
            error: 'Failed to fetch contacts',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}

/**
 * POST: Add contacts to campaign
 */
export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        const body = await request.json();
        const { contactIds, listId } = body;

        if (!contactIds || !Array.isArray(contactIds)) {
            return NextResponse.json({ error: 'Invalid contactIds' }, { status: 400 });
        }

        // Create campaign contacts
        // Using createMany if supported, or transaction
        // Check for duplicates first?

        // Simple implementation: Create ignore duplicates?
        // prisma createMany skipDuplicates is supported in some DBs. 
        // Assuming postgres/mysql

        const data = contactIds.map((contactId: string) => ({
            campaignId,
            contactId,
            status: 'pending',
            currentStep: 1
        }));

        await prisma.campaignContact.createMany({
            data,
            skipDuplicates: true
        });

        return NextResponse.json({ success: true, count: data.length });

    } catch (error) {
        console.error('Error adding contacts to campaign:', error);
        return NextResponse.json({
            error: 'Failed to add contacts',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}

export async function DELETE(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        const body = await request.json();
        const { contactIds } = body;

        if (!contactIds || !Array.isArray(contactIds)) {
            return NextResponse.json({ error: 'Invalid contactIds' }, { status: 400 });
        }

        const result = await prisma.campaignContact.deleteMany({
            where: {
                campaignId,
                contactId: { in: contactIds }
            }
        });

        return NextResponse.json({ success: true, count: result.count });

    } catch (error) {
        console.error('Error removing contacts:', error);
        return NextResponse.json({
            error: 'Failed to remove contacts',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}

export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        const body = await request.json();
        const { contactIds, action } = body;

        if (!contactIds || !Array.isArray(contactIds) || !action) {
            return NextResponse.json({ error: 'Invalid parameters' }, { status: 400 });
        }

        if (action === 'pause') {
            await prisma.campaignContact.updateMany({
                where: {
                    campaignId,
                    contactId: { in: contactIds },
                    status: { notIn: ['completed', 'bounced', 'unsubscribed'] }
                },
                data: {
                    status: 'paused',
                    pausedAt: new Date(),
                    pauseReason: 'manual'
                }
            });
        } else if (action === 'resume') {
            await prisma.campaignContact.updateMany({
                where: {
                    campaignId,
                    contactId: { in: contactIds },
                    status: 'paused'
                },
                data: {
                    status: 'pending',
                    resumedAt: new Date(),
                    pauseReason: null
                }
            });
        } else {
            return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
        }

        return NextResponse.json({ success: true });

    } catch (error) {
        console.error('Error updating contacts:', error);
        return NextResponse.json({
            error: 'Failed to update contacts',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
