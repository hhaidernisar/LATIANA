import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

/**
 * GET: Fetch campaign settings
 */
export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        const settings = await prisma.campaignSettings.findUnique({
            where: { campaignId }
        });

        return NextResponse.json({ success: true, data: settings });
    } catch (error) {
        console.error('Error fetching campaign settings:', error);
        return NextResponse.json({
            error: 'Failed to fetch settings',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}

/**
 * PUT: Update campaign settings
 */
export async function PUT(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        const body = await request.json();

        const {
            trackOpens,
            trackClicks,
            stopOnReply,
            stopOnClick, // [NEW]
            stopOnUnsubscribe, // [NEW]
            autoPauseOnOoo,
            fromName, // [NEW]
            replyTo, // [NEW]
            includeUnsubscribe,
            useCustomDomain,
            warmupMode,
            scheduleTimezone,
            scheduleStart,
            scheduleEnd,
            scheduleDays,
            dailyLimit,
            sendRate,
            minInterval,
            optimizeDelivery,
            naturalTiming,
            evergreen,
            ccEmail,
            bccEmail,
            oneTimeUnsubscribe,
            oneTimeUnsubscribeText,
            oneTimeUnsubscribeTitle,
            oneTimeUnsubscribeSubtitle,
            oneTimeUnsubscribeButtonText,
            oneTimeUnsubscribeButtonUrl,
            rotatingIps,
            optimizeDeliveryFirstOnly,
            minTimeGap,
            // New Schedule Fields
            skipHolidays,
            holidayRegion,
            customHolidays,
            rampUpEnabled,
            rampUpStart,
            rampUpIncrement,
            rampUpMax
        } = body;

        // Upsert campaign settings
        const settings = await prisma.campaignSettings.upsert({
            where: { campaignId },
            create: {
                campaignId,
                trackOpens: trackOpens ?? true,
                trackClicks: trackClicks ?? true,
                stopOnReply: stopOnReply ?? true,
                stopOnClick: stopOnClick ?? false, // [NEW]
                stopOnUnsubscribe: stopOnUnsubscribe ?? true, // [NEW]
                autoPauseOnOoo: autoPauseOnOoo ?? false,
                fromName: fromName || null, // [NEW]
                replyTo: replyTo || null, // [NEW]
                includeUnsubscribe: includeUnsubscribe ?? true,
                useCustomDomain: useCustomDomain ?? false,
                warmupMode: warmupMode ?? false,
                scheduleTimezone: scheduleTimezone || 'America/New_York',
                scheduleStart: scheduleStart || '09:00',
                scheduleEnd: scheduleEnd || '17:00',
                scheduleDays: scheduleDays || [1, 2, 3, 4, 5],
                dailyLimit: dailyLimit || null,
                sendRate: sendRate || 1,
                minInterval: minInterval || 60,
                optimizeDelivery: optimizeDelivery ?? false,
                naturalTiming: naturalTiming ?? false,
                evergreen: evergreen ?? false,
                ccEmail: ccEmail || null,
                bccEmail: bccEmail || null,
                oneTimeUnsubscribe: oneTimeUnsubscribe ?? false,
                oneTimeUnsubscribeText: oneTimeUnsubscribeText || null,
                oneTimeUnsubscribeTitle: oneTimeUnsubscribeTitle || null,
                oneTimeUnsubscribeSubtitle: oneTimeUnsubscribeSubtitle || null,
                oneTimeUnsubscribeButtonText: oneTimeUnsubscribeButtonText || null,
                oneTimeUnsubscribeButtonUrl: oneTimeUnsubscribeButtonUrl || null,
                rotatingIps: rotatingIps ?? false,
                optimizeDeliveryFirstOnly: optimizeDeliveryFirstOnly ?? false,
                minTimeGap: minTimeGap || 0,
                // New Schedule Fields
                skipHolidays: skipHolidays ?? false,
                holidayRegion: holidayRegion || 'US',
                customHolidays: customHolidays || [],
                rampUpEnabled: rampUpEnabled ?? false,
                rampUpStart: rampUpStart || 10,
                rampUpIncrement: rampUpIncrement || 10,
                rampUpMax: rampUpMax || 50
            },
            update: {
                trackOpens: trackOpens ?? true,
                trackClicks: trackClicks ?? true,
                stopOnReply: stopOnReply ?? true,
                stopOnClick: stopOnClick ?? false, // [NEW]
                stopOnUnsubscribe: stopOnUnsubscribe ?? true, // [NEW]
                autoPauseOnOoo: autoPauseOnOoo ?? false,
                fromName: fromName || null, // [NEW]
                replyTo: replyTo || null, // [NEW]
                includeUnsubscribe: includeUnsubscribe ?? true,
                useCustomDomain: useCustomDomain ?? false,
                warmupMode: warmupMode ?? false,
                scheduleTimezone: scheduleTimezone || 'America/New_York',
                scheduleStart: scheduleStart || '09:00',
                scheduleEnd: scheduleEnd || '17:00',
                scheduleDays: scheduleDays || [1, 2, 3, 4, 5],
                dailyLimit: dailyLimit || null,
                sendRate: sendRate || 1,
                minInterval: minInterval || 60,
                optimizeDelivery: optimizeDelivery ?? false,
                naturalTiming: naturalTiming ?? false,
                evergreen: evergreen ?? false,
                ccEmail: ccEmail || null,
                bccEmail: bccEmail || null,
                oneTimeUnsubscribe: oneTimeUnsubscribe ?? false,
                oneTimeUnsubscribeText: oneTimeUnsubscribeText || null,
                oneTimeUnsubscribeTitle: oneTimeUnsubscribeTitle || null,
                oneTimeUnsubscribeSubtitle: oneTimeUnsubscribeSubtitle || null,
                oneTimeUnsubscribeButtonText: oneTimeUnsubscribeButtonText || null,
                oneTimeUnsubscribeButtonUrl: oneTimeUnsubscribeButtonUrl || null,
                rotatingIps: rotatingIps ?? false,
                optimizeDeliveryFirstOnly: optimizeDeliveryFirstOnly ?? false,
                minTimeGap: minTimeGap || 0,
                // New Schedule Fields
                skipHolidays: skipHolidays ?? false,
                holidayRegion: holidayRegion || 'US',
                customHolidays: customHolidays || [],
                rampUpEnabled: rampUpEnabled ?? false,
                rampUpStart: rampUpStart || 10,
                rampUpIncrement: rampUpIncrement || 10,
                rampUpMax: rampUpMax || 50
            }
        });

        return NextResponse.json({ success: true, settings });
    } catch (error) {
        console.error('Error updating campaign settings:', error);
        return NextResponse.json({
            error: 'Failed to update settings',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}
