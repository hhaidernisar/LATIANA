import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { requireAuth, verifyResourceAccess } from '@/lib/api-security';
import { unparse } from 'papaparse';

export async function GET(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const campaignId = searchParams.get('campaignId');

    if (!campaignId) {
        return NextResponse.json({ error: 'Campaign ID required' }, { status: 400 });
    }

    try {
        const campaign = await prisma.campaign.findUnique({
            where: { id: campaignId },
        });

        if (!campaign) {
            return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
        }

        const accessError = verifyResourceAccess(campaign.workspaceId, workspaceId);
        if (accessError) return accessError;

        // Fetch all data necessary for export
        const sentEmails = await prisma.sentEmail.findMany({
            where: { campaignId },
            include: {
                emailAccount: { select: { email: true } },
                // We'd ideally want contact details too, but SentEmail only has ID.
                // We can't easily include Contact fields from SentEmail if relation isn't direct in schema (it is NOT direct in schema provided).
                // Wait, SentEmail has `contactId`, but no relation field `contact Contact ...`.
                // Checking schema...
                // model SentEmail { ... contactId String ... } No relation to Contact defined.
                // But CampaignContact has relation.
            }
        });

        // We need contact details.
        const contactIds = sentEmails.map(e => e.contactId).filter((id): id is string => id !== null);
        const contacts = await prisma.contact.findMany({
            where: { id: { in: contactIds } },
            select: { id: true, email: true, firstName: true, lastName: true, company: true }
        });

        const contactMap = new Map(contacts.map(c => [c.id, c]));

        const data = sentEmails.map(email => {
            const contact = contactMap.get(email.contactId ?? '');
            return {
                Campaign: campaign.name,
                'Sent From': email.emailAccount.email,
                'Recipient Email': contact?.email || 'Unknown',
                'Recipient Name': `${contact?.firstName || ''} ${contact?.lastName || ''}`.trim(),
                'Company': contact?.company || '',
                Variant: email.variant,
                Subject: email.subject,
                SentAt: email.sentAt,
                Opened: email.openedAt ? 'Yes' : 'No',
                Clicked: email.clickedAt ? 'Yes' : 'No',
                Replied: email.repliedAt ? 'Yes' : 'No',
                Bounced: email.bouncedAt ? 'Yes' : 'No',
                'Bounce Reason': email.bounceReason || ''
            };
        });

        const csv = unparse(data);

        return new NextResponse(csv, {
            headers: {
                'Content-Type': 'text/csv',
                'Content-Disposition': `attachment; filename="campaign-export-${campaignId}.csv"`
            }
        });

    } catch (error) {
        console.error('Error exporting data:', error);
        return NextResponse.json({ error: 'Failed to export data' }, { status: 500 });
    }
}
