
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // Allow 60 seconds

export async function GET(request: Request) {
    // Basic auth check using CRON_SECRET if desired, similar to other crons
    const authHeader = request.headers.get('authorization');
    if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.log('[CRON-RESET] Starting daily limit reset...');

    try {
        // Reset sentToday to 0 for ALL email accounts
        const result = await prisma.emailAccount.updateMany({
            data: { sentToday: 0 }
        });

        console.log(`[CRON-RESET] Reset daily limits for ${result.count} accounts.`);

        return NextResponse.json({
            success: true,
            accountsReset: result.count,
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        console.error('[CRON-RESET] Error resetting daily limits:', error);
        return NextResponse.json({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
