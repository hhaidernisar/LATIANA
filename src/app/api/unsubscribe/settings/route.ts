import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const campaignId = searchParams.get('cmp');

        if (!campaignId) {
            return NextResponse.json(
                { error: 'Missing campaignId' },
                { status: 400 }
            );
        }

        const settings = await prisma.campaignSettings.findUnique({
            where: { campaignId: campaignId },
            select: {
                oneTimeUnsubscribe: true,
                oneTimeUnsubscribeText: true,
            },
        });

        if (!settings) {
            return NextResponse.json(
                { settings: { oneTimeUnsubscribe: false, oneTimeUnsubscribeText: null } },
                { status: 200 } // Return defaults instead of error for UI grace
            );
        }

        return NextResponse.json({ success: true, settings });
    } catch (error) {
        console.error('Unsubscribe settings fetch error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch settings' },
            { status: 500 }
        );
    }
}
