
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

    try {
        const sequences = await prisma.campaignSequence.findMany({
            where: { campaignId },
            orderBy: { stepNumber: 'asc' }
        });

        // Group by stepNumber to match frontend structure if needed, or return flat
        // The frontend seems to expect "sequences" which might be steps. 
        // Let's look at how the frontend processes it. 
        // Assuming it wants the raw rows or formatted steps. 
        // For now, returning the raw list is a safe start, usually refined on frontend.

        return NextResponse.json({
            success: true,
            sequences: sequences
        });
    } catch (error) {
        console.error('Error fetching sequences:', error);
        return NextResponse.json({
            error: 'Failed to fetch sequences',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}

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
        const {
            stepNumber,
            variantLetter,
            subject,
            body: emailBody, // renamed to avoid collision
            waitDays,
            waitHours,
            waitMinutes,
            delayUnit
        } = body;

        // Validation
        if (stepNumber === undefined || !variantLetter) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        // Find existing sequence variant
        const existingSequence = await prisma.campaignSequence.findFirst({
            where: {
                campaignId,
                stepNumber,
                variantLetter
            }
        });

        let sequence;
        if (existingSequence) {
            // Update
            sequence = await prisma.campaignSequence.update({
                where: { id: existingSequence.id },
                data: {
                    subject: subject || '',
                    body: emailBody || '',
                    waitDays: waitDays || 0,
                    waitHours: waitHours || 0,
                    waitMinutes: waitMinutes || 0,
                    delayUnit: delayUnit || 'days'
                }
            });
        } else {
            // Create
            sequence = await prisma.campaignSequence.create({
                data: {
                    campaignId,
                    stepNumber,
                    variantLetter,
                    subject: subject || '',
                    body: emailBody || '',
                    waitDays: waitDays || 0,
                    waitHours: waitHours || 0,
                    waitMinutes: waitMinutes || 0,
                    delayUnit: delayUnit || 'days',
                    isActive: true
                }
            });
        }

        return NextResponse.json({ success: true, data: sequence });
    } catch (error) {
        console.error('Error saving sequence:', error);
        return NextResponse.json({
            error: 'Failed to save sequence',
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
    if (!session?.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const url = new URL(request.url);
        const stepParam = url.searchParams.get('step');
        const variantParam = url.searchParams.get('variant');

        // Case 1: Delete by Step (and optional Variant)
        if (stepParam) {
            const stepNumber = parseInt(stepParam);
            if (isNaN(stepNumber)) {
                return NextResponse.json({ error: 'Invalid step number' }, { status: 400 });
            }

            const where: any = { campaignId, stepNumber };
            if (variantParam) {
                where.variantLetter = variantParam;
            }

            const result = await prisma.campaignSequence.deleteMany({ where });

            return NextResponse.json({ success: true, deletedCount: result.count });
        }

        // Case 2: Delete by ID (Body)
        let body;
        try {
            body = await request.json();
        } catch (e) {
            return NextResponse.json({ error: 'Missing request body or query parameters' }, { status: 400 });
        }

        const { id: sequenceId } = body;

        if (!sequenceId) {
            return NextResponse.json({ error: 'Missing sequence ID' }, { status: 400 });
        }

        // Verify ownership
        const sequence = await prisma.campaignSequence.findFirst({
            where: { id: sequenceId, campaignId }
        });

        if (!sequence) {
            return NextResponse.json({ error: 'Sequence not found in this campaign' }, { status: 404 });
        }

        await prisma.campaignSequence.delete({
            where: { id: sequenceId }
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting sequence:', error);
        return NextResponse.json({
            error: 'Failed to delete sequence',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
