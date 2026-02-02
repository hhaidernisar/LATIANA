import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;

    // Auth check
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        const { searchParams } = new URL(request.url);
        const page = parseInt(searchParams.get('page') || '1');
        const pageSize = parseInt(searchParams.get('pageSize') || '20');
        const typeFilter = searchParams.get('type'); // 'opened', 'clicked', 'replied', etc.
        const contactId = searchParams.get('contactId');
        const skip = (page - 1) * pageSize;

        // 1. Fetch SentEmails for the campaign
        // We fetch a bit more than pageSize because one email might generate multiple events
        // However, since we can't easily query "events", we'll fetch a larger batch of emails 
        // and process them in memory or fetch all relevant indices.
        // For scalability, we really should have an "Activity" table. 
        // Given current schema, we have to synthesize events from SentEmail.

        // Approach: Fetch latest SentEmails by interaction time if possible? 
        // No, SentEmail has multiple timestamps.
        // Simplest Robust Approach: Fetch top N * 3 SentEmails ordered by sentAt DESC, 
        // because usually recent emails have recent activities. 
        // BUT this misses old emails that get a new reply today.

        // Better Approach for "Recent Activity":
        // We want a global timeline. 
        // Since we don't have a unified event table, we will fetch ALL SentEmails 
        // (assuming not millions) and synthesize events, THEN sort and slice.
        // If volume is high, this will be slow. 
        // Constraint: User likely has < 10k emails per campaign for now.

        const sentEmails = await prisma.sentEmail.findMany({
            where: {
                campaignId,
                ...(contactId ? { contactId } : {})
            },
            include: { sequence: true },
            orderBy: { sentAt: 'desc' }
        });

        // 2. Expand to events
        interface ActivityEvent {
            id: string; // derived id
            type: 'sent' | 'opened' | 'clicked' | 'replied' | 'bounced';
            contactId: string;
            timestamp: Date;
            stepNumber: number;
        }

        const events: ActivityEvent[] = [];

        sentEmails.forEach(email => {
            if (!email.contactId) return;
            // Sent event
            events.push({
                id: `${email.id}-sent`,
                type: 'sent',
                contactId: email.contactId,
                timestamp: email.sentAt,
                stepNumber: email.sequence?.stepNumber || 0
            });

            if (email.openedAt) {
                events.push({
                    id: `${email.id}-opened`,
                    type: 'opened',
                    contactId: email.contactId,
                    timestamp: email.openedAt,
                    stepNumber: email.sequence?.stepNumber || 0
                });
            }
            if (email.clickedAt) {
                events.push({
                    id: `${email.id}-clicked`,
                    type: 'clicked',
                    contactId: email.contactId,
                    timestamp: email.clickedAt,
                    stepNumber: email.sequence?.stepNumber || 0
                });
            }
            if (email.repliedAt) {
                events.push({
                    id: `${email.id}-replied`,
                    type: 'replied',
                    contactId: email.contactId,
                    timestamp: email.repliedAt,
                    stepNumber: email.sequence?.stepNumber || 0
                });
            }
            if (email.bouncedAt) {
                events.push({
                    id: `${email.id}-bounced`,
                    type: 'bounced',
                    contactId: email.contactId,
                    timestamp: email.bouncedAt,
                    stepNumber: email.sequence?.stepNumber || 0
                });
            }
        });

        // 3. Filter by type if requested
        let filteredEvents = events;
        if (typeFilter) {
            filteredEvents = events.filter(e => e.type === typeFilter);
        }

        // 4. Sort by timestamp DESC
        filteredEvents.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

        // 5. Paginate
        const totalEvents = filteredEvents.length;
        const totalPages = Math.ceil(totalEvents / pageSize);
        const paginatedEvents = filteredEvents.slice(skip, skip + pageSize);

        // 5. Hydrate with contact details
        // Get unique contact IDs from the page
        const contactIds = [...new Set(paginatedEvents.map(e => e.contactId))];
        const contacts = await prisma.contact.findMany({
            where: { id: { in: contactIds } },
            select: { id: true, email: true, firstName: true, lastName: true }
        });

        const contactMap = new Map(contacts.map(c => [c.id, c]));

        const results = paginatedEvents.map(e => {
            const contact = contactMap.get(e.contactId);
            return {
                id: e.id,
                type: e.type,
                timestamp: e.timestamp.toISOString(),
                stepNumber: e.stepNumber,
                contact: {
                    email: contact?.email || 'Unknown',
                    name: contact ? `${contact.firstName || ''} ${contact.lastName || ''}`.trim() || contact.email : 'Unknown'
                }
            };
        });

        return NextResponse.json({
            success: true,
            data: results,
            pagination: {
                page,
                pageSize,
                total: totalEvents,
                totalPages
            }
        });

    } catch (error) {
        console.error('Error fetching campaign activity:', error);
        return NextResponse.json({ error: 'Failed to fetch activity' }, { status: 500 });
    }
}
