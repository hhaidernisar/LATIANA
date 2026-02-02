import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

/**
 * POST: Calculate campaign progress based on fully processed contacts
 * Progress = (Fully Processed Contacts / Total Contacts) × 100
 * Fully processed = completed, replied, bounced, or unsubscribed
 */
export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        // Get total contacts in campaign
        const totalContacts = await prisma.campaignContact.count({
            where: { campaignId }
        });

        if (totalContacts === 0) {
            return NextResponse.json({
                success: true,
                progress: 0,
                totalContacts: 0,
                fullyProcessed: 0,
                status: 'draft'
            });
        }

        // Get fully processed contacts (100% complete for their journey)
        const fullyProcessed = await prisma.campaignContact.count({
            where: {
                campaignId,
                OR: [
                    { status: 'completed' },   // All steps sent
                    { status: 'replied' },     // Replied (early exit)
                    { status: 'bounced' },     // Bounced (early exit)
                    { status: 'unsubscribed' } // Unsubscribed (early exit)
                ]
            }
        });

        // Calculate progress percentage
        const progress = Math.round((fullyProcessed / totalContacts) * 100);

        // Auto-complete campaign if 100% done
        let campaignStatus = 'active';
        if (progress === 100) {
            await prisma.campaign.update({
                where: { id: campaignId },
                data: {
                    status: 'completed',
                    progress: 100
                }
            });
            campaignStatus = 'completed';
            console.log(`[PROGRESS] Campaign ${campaignId} auto-completed at 100%`);
        } else {
            // Update progress even if not complete
            await prisma.campaign.update({
                where: { id: campaignId },
                data: { progress }
            });
        }

        console.log(`[PROGRESS] Campaign ${campaignId}: ${fullyProcessed}/${totalContacts} = ${progress}%`);

        return NextResponse.json({
            success: true,
            progress,
            totalContacts,
            fullyProcessed,
            status: campaignStatus
        });

    } catch (error) {
        console.error('Error calculating campaign progress:', error);
        return NextResponse.json({
            error: 'Failed to calculate progress',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
