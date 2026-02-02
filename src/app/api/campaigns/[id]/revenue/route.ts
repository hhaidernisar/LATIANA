import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session?.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await request.json();
        const { contactId, amount } = body;

        if (!contactId || amount === undefined) {
            return NextResponse.json({ error: 'Missing contactId or amount' }, { status: 400 });
        }

        const revenueAmount = parseFloat(amount);

        // 1. Create Conversion Record
        await prisma.conversion.create({
            data: {
                campaignId,
                contactId,
                amount: revenueAmount,
                currency: 'USD'
            }
        });

        // 2. Update Campaign Analytics
        await prisma.campaignAnalytics.upsert({
            where: { campaignId },
            create: {
                campaignId,
                totalRevenue: revenueAmount,
                updatedAt: new Date()
            },
            update: {
                totalRevenue: { increment: revenueAmount },
                updatedAt: new Date()
            }
        });

        // 3. Mark CampaignContact as 'won'
        const updatedContact = await prisma.campaignContact.update({
            where: {
                campaignId_contactId: {
                    campaignId,
                    contactId
                }
            },
            data: {
                status: 'won',
                updatedAt: new Date()
            }
        });

        return NextResponse.json({ success: true, data: updatedContact });

    } catch (error) {
        console.error('Error recording revenue:', error);
        return NextResponse.json({
            error: 'Failed to record revenue',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
