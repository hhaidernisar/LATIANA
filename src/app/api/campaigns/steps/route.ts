import { NextResponse } from 'next/server';
import { requireAuth, handleAuthError } from '@/lib/server-auth';
import prisma from '@/lib/db';

// GET - Get campaign steps
export async function GET(request: Request) {
    try {
        await requireAuth();
        const { searchParams } = new URL(request.url);
        const campaignId = searchParams.get('campaignId');

        if (!campaignId) {
            return NextResponse.json({ error: 'Campaign ID required' }, { status: 400 });
        }

        const steps = await prisma.campaignStep.findMany({
            where: { campaignId },
            orderBy: { stepNumber: 'asc' }
        });

        return NextResponse.json({ success: true, data: steps });
    } catch (error) {
        return handleAuthError(error);
    }
}

// POST - Create campaign step
export async function POST(request: Request) {
    try {
        await requireAuth();
        const body = await request.json();
        const { campaignId, subject, body: emailBody, delayDays, delayHours } = body;

        if (!campaignId) {
            return NextResponse.json({ error: 'Campaign ID required' }, { status: 400 });
        }

        const count = await prisma.campaignStep.count({
            where: { campaignId }
        });

        const step = await prisma.campaignStep.create({
            data: {
                campaignId,
                stepNumber: count + 1,
                subject: subject || '',
                body: emailBody || '',
                delayDays: delayDays || (count === 0 ? 0 : 2),
                delayHours: delayHours || 0,
                isActive: true
            }
        });

        return NextResponse.json({ success: true, data: step });
    } catch (error) {
        return handleAuthError(error);
    }
}

// PUT - Update campaign step
export async function PUT(request: Request) {
    try {
        await requireAuth();
        const body = await request.json();
        const { id, ...updates } = body;

        if (!id) {
            return NextResponse.json({ error: 'Step ID required' }, { status: 400 });
        }

        const step = await prisma.campaignStep.update({
            where: { id },
            data: updates
        });

        return NextResponse.json({ success: true, data: step });
    } catch (error) {
        return handleAuthError(error);
    }
}

// DELETE - Delete campaign step
export async function DELETE(request: Request) {
    try {
        await requireAuth();
        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');

        if (!id) {
            return NextResponse.json({ error: 'Step ID required' }, { status: 400 });
        }

        await prisma.campaignStep.delete({
            where: { id }
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        return handleAuthError(error);
    }
}
