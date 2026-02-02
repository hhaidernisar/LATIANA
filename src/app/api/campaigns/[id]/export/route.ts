import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session?.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const url = new URL(request.url);
    const search = url.searchParams.get('search') || '';
    const statusParam = url.searchParams.get('status') || '';

    try {
        // Build query
        const where: any = { campaignId };

        if (statusParam) {
            const statuses = statusParam.split(',').filter(Boolean);
            if (statuses.length > 0) {
                where.status = { in: statuses };
            }
        }

        // Fetch contacts with relation
        const campaignContacts = await prisma.campaignContact.findMany({
            where,
            include: {
                contact: true
            },
            orderBy: { createdAt: 'desc' }
        });

        // Client-side filtering for search (simpler than complex joined SQL for now)
        // If performance becomes an issue, move to raw SQL or separate queries.
        let filteredContacts = campaignContacts;
        if (search) {
            const lowerSearch = search.toLowerCase();
            filteredContacts = campaignContacts.filter(cc =>
                cc.contact.email.includes(lowerSearch) ||
                (cc.contact.firstName?.toLowerCase().includes(lowerSearch)) ||
                (cc.contact.lastName?.toLowerCase().includes(lowerSearch)) ||
                (cc.contact.company?.toLowerCase().includes(lowerSearch))
            );
        }

        // Generate CSV
        const headers = ['Email', 'First Name', 'Last Name', 'Company', 'Job Title', 'Campaign Status', 'Current Step', 'Last Sent', 'Replied At'];

        const escapeCsv = (str: string | null | undefined) => {
            if (!str) return '';
            const s = String(str).replace(/"/g, '""');
            return `"${s}"`;
        };

        const rows = filteredContacts.map(cc => [
            escapeCsv(cc.contact.email),
            escapeCsv(cc.contact.firstName),
            escapeCsv(cc.contact.lastName),
            escapeCsv(cc.contact.company),
            escapeCsv(cc.contact.jobTitle),
            escapeCsv(cc.status),
            cc.currentStep,
            cc.lastSentAt ? new Date(cc.lastSentAt).toISOString() : '',
            cc.repliedAt ? new Date(cc.repliedAt).toISOString() : ''
        ]);

        const csvContent = [
            headers.join(','),
            ...rows.map(r => r.join(','))
        ].join('\n');

        return new NextResponse(csvContent, {
            headers: {
                'Content-Type': 'text/csv',
                'Content-Disposition': `attachment; filename="campaign-${campaignId}-export.csv"`
            }
        });

    } catch (error) {
        console.error('Error exporting campaign contacts:', error);
        return NextResponse.json({
            error: 'Failed to export contacts',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
