import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

/**
 * POST: Assign variants to all contacts in a campaign
 * Called when campaign is being launched
 */
export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        // 1. Fetch campaign sequences to know which steps have which variants
        const sequences = await prisma.campaignSequence.findMany({
            where: { campaignId },
            orderBy: [{ stepNumber: 'asc' }, { variantLetter: 'asc' }],
        });

        if (sequences.length === 0) {
            return NextResponse.json({ error: 'No sequences found for campaign' }, { status: 400 });
        }

        // 2. Group sequences by step
        const stepVariants = new Map<number, string[]>();
        sequences.forEach(seq => {
            if (!stepVariants.has(seq.stepNumber)) {
                stepVariants.set(seq.stepNumber, []);
            }
            stepVariants.get(seq.stepNumber)!.push(seq.variantLetter);
        });

        // 3. Fetch all campaign contacts
        const campaignContacts = await prisma.campaignContact.findMany({
            where: { campaignId },
        });

        if (campaignContacts.length === 0) {
            return NextResponse.json({ error: 'No contacts in campaign' }, { status: 400 });
        }

        // 3.5 Fetch email accounts for this campaign (optional)
        const campaignEmailAccounts = await prisma.campaignEmailAccount.findMany({
            where: { campaignId },
            include: { emailAccount: true }
        });

        // 4. Assign variants AND email accounts using round-robin distribution
        const updates = campaignContacts.map((cc, index) => {
            const assignments: Record<string, string> = {};

            stepVariants.forEach((variants, stepNumber) => {
                // Round-robin: index % variant count
                const variantIndex = index % variants.length;
                assignments[stepNumber.toString()] = variants[variantIndex];
            });

            //  Assign email account (if available)
            let assignedEmailAccountId = null;
            if (campaignEmailAccounts.length > 0) {
                const emailAccountIndex = index % campaignEmailAccounts.length;
                assignedEmailAccountId = campaignEmailAccounts[emailAccountIndex].emailAccount.id;
            }

            // Schedule: First contact immediate, rest staggered with 1 minute delays
            const nextScheduledAt = index === 0
                ? new Date() // First contact sends immediately
                : new Date(Date.now() + index * 60 * 1000); // Others: 1 min, 2 min, 3 min, etc.

            return prisma.campaignContact.update({
                where: { id: cc.id },
                data: {
                    variantAssignments: assignments,
                    assignedEmailAccountId: assignedEmailAccountId,
                    nextScheduledAt: nextScheduledAt
                },
            });
        });

        // 5. Execute all updates in transaction
        await prisma.$transaction(updates);

        return NextResponse.json({
            success: true,
            message: `Assigned variants to ${campaignContacts.length} contacts`,
            contactCount: campaignContacts.length,
            stepCount: stepVariants.size,
        });
    } catch (error) {
        console.error('Error assigning variants:', error);
        return NextResponse.json({
            error: 'Failed to assign variants',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
