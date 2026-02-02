
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { AbTestingService } from '@/lib/services/AbTestingService';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        const settings = await prisma.campaignSettings.findUnique({ where: { campaignId } });

        // Fetch stats grouped by step and variant
        const sequences = await prisma.campaignSequence.findMany({
            where: { campaignId },
            orderBy: [{ stepNumber: 'asc' }, { variantLetter: 'asc' }]
        });

        // Group by step
        const steps: Record<number, any[]> = {};
        sequences.forEach(seq => {
            if (!steps[seq.stepNumber]) steps[seq.stepNumber] = [];

            // Calculate rates
            const sent = seq.sentCount || 0;
            steps[seq.stepNumber].push({
                variant: seq.variantLetter,
                isWinner: seq.isWinner,
                sent: sent,
                opens: seq.openCount,
                openRate: sent > 0 ? (seq.openCount / sent) * 100 : 0,
                clicks: seq.clickCount,
                clickRate: sent > 0 ? (seq.clickCount / sent) * 100 : 0,
                replies: seq.replyCount,
                replyRate: sent > 0 ? (seq.replyCount / sent) * 100 : 0
            });
        });

        // Calculate significance if applicable (on the fly for UI display)
        // We can use AbTestingService logic potentially, or just return raw stats

        return NextResponse.json({
            config: {
                enabled: settings?.abTestingEnabled,
                metric: settings?.abWinningMetric,
                confidence: settings?.abConfidenceLevel,
                selection: settings?.abWinnerSelection
            },
            steps
        });

    } catch (error) {
        console.error('[AB Test API] Error:', error);
        return NextResponse.json({ error: 'Failed to fetch stats' }, { status: 500 });
    }
}

export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        const body = await request.json();
        const { stepNumber, winnerVariant, action } = body;

        if (action === 'declare_winner') {
            // Set winner manually
            // 1. Reset current winners for this step
            await prisma.campaignSequence.updateMany({
                where: { campaignId, stepNumber, isWinner: true },
                data: { isWinner: false }
            });

            // 2. Set new winner
            await prisma.campaignSequence.updateMany({
                where: { campaignId, stepNumber, variantLetter: winnerVariant },
                data: { isWinner: true }
            });

            // 3. Update settings to manual if not already
            await prisma.campaignSettings.update({
                where: { campaignId },
                data: { abWinnerSelection: 'manual' }
            });

            return NextResponse.json({ success: true, message: `Variant ${winnerVariant} declared winner for Step ${stepNumber}` });
        }

        if (action === 'check_significance') {
            // Force check
            const result = await AbTestingService.checkForWinner(campaignId, stepNumber);
            return NextResponse.json(result);
        }

        return NextResponse.json({ error: 'Invalid action' }, { status: 400 });

    } catch (error) {
        console.error('[AB Test API] Error:', error);
        return NextResponse.json({ error: 'Failed to update' }, { status: 500 });
    }
}
