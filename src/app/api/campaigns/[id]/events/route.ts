import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

/**
 * GET: Fetch all events for a campaign
 * Query params: type (open/click/reply/all), limit, offset
 */
export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        const url = new URL(request.url);
        const eventType = url.searchParams.get('type') || 'all';
        const limit = parseInt(url.searchParams.get('limit') || '100');
        const offset = parseInt(url.searchParams.get('offset') || '0');

        // Verify campaign exists
        const campaign = await prisma.campaign.findUnique({
            where: { id: campaignId },
            select: { id: true }
        });

        if (!campaign) {
            return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
        }

        // Build query filter
        const where: any = { campaignId };
        if (eventType !== 'all') {
            where.eventType = eventType;
        }

        // Fetch events with contact details
        const events = await prisma.campaignEvent.findMany({
            where,
            orderBy: { timestamp: 'desc' },
            take: limit,
            skip: offset,
            include: {
                sentEmail: {
                    select: {
                        subject: true,
                        variant: true,
                        sequence: {
                            select: { stepNumber: true }
                        }
                    }
                }
            }
        });

        // Get total count for pagination
        const total = await prisma.campaignEvent.count({ where });

        // Get contact details for all events
        const contactIds = [...new Set(events.map(e => e.contactId))];
        const contacts = await prisma.contact.findMany({
            where: { id: { in: contactIds } },
            select: { id: true, email: true, firstName: true, lastName: true }
        });
        const contactMap = new Map(contacts.map(c => [c.id, c]));

        // Format response
        const formattedEvents = events.map(event => {
            const contact = contactMap.get(event.contactId);
            return {
                id: event.id,
                type: event.eventType,
                timestamp: event.timestamp.toISOString(),
                contactEmail: contact?.email || 'Unknown',
                contactName: contact?.firstName
                    ? `${contact.firstName} ${contact.lastName || ''}`.trim()
                    : contact?.email || 'Unknown',
                metadata: event.metadata,
                subject: event.sentEmail.subject,
                stepNumber: event.sentEmail.sequence?.stepNumber || 1
            };
        });

        return NextResponse.json({
            success: true,
            data: {
                events: formattedEvents,
                total,
                pagination: {
                    limit,
                    offset,
                    hasMore: offset + events.length < total
                }
            }
        });

    } catch (error) {
        console.error('Error fetching campaign events:', error);
        return NextResponse.json({
            error: 'Failed to fetch events',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
