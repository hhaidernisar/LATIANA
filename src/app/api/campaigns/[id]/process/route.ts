
import { NextRequest, NextResponse } from 'next/server';
import {
    CampaignService,
    ContactProcessor,
    CampaignSettings
} from '@/lib/services/campaign';
import {
    processCampaignSchema,
    validateBody
} from '@/lib/utils/validation';
import {
    apiLimiter,
    applyRateLimit
} from '@/lib/utils/RateLimiter';
import {
    CampaignError,
    ValidationError,
    toErrorResponse,
    getErrorStatus
} from '@/lib/errors/CampaignErrors';
import { requireAuth } from '@/lib/api-security';
import { CampaignLockService } from '@/lib/services/lock/CampaignLockService';

export const maxDuration = 300; // 5 minutes max execution via Vercel config

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const ip = request.headers.get('x-forwarded-for') || '127.0.0.1';

    // Worker ID for distributed locking
    let workerId: string | null = null;

    try {
        // 1. Rate Limiting (API Level - IP based)
        const { allowed, headers } = applyRateLimit(apiLimiter, ip);
        if (!allowed) {
            return NextResponse.json(
                { error: 'Too many requests' },
                { status: 429, headers }
            );
        }

        // 2. Authentication
        const cronSecret = request.headers.get('x-cron-secret');
        const configuredSecret = process.env.CRON_SECRET || 'dev-secret';

        let auth;
        if (cronSecret && cronSecret === configuredSecret) {
            // Bypass auth for valid Cron request
            auth = { error: null };
        } else {
            auth = await requireAuth();
            if (auth.error) return auth.error;
        }

        // 3. Validation
        const body = await request.json();
        const validation = validateBody(processCampaignSchema, body);
        if (!validation.success) {
            throw new ValidationError(validation.errors);
        }
        const { maxEmailsToSend, forceImmediate } = validation.data;

        // 4. Concurrency Locking (Database Level)
        // Prevent simultaneous processing across multiple serverless instances
        // TTL: 5 minutes (matches maxDuration)
        if (!forceImmediate) {
            // ZOMBIE LOCK FIX: Short TTL (1 min), extend via heartbeat
            workerId = await CampaignLockService.acquireLock(`campaign:${campaignId}`, 60);

            if (!workerId) {
                return NextResponse.json(
                    {
                        success: false,
                        message: 'Campaign is currently locked by another process'
                    },
                    { status: 429 }
                );
            }
        }

        // 5. Initialize Service
        const service = new CampaignService(campaignId);
        const campaign = await service.loadCampaign();

        // 6. Check Schedule & Windows
        const settings = campaign.settings as unknown as CampaignSettings;
        if (!forceImmediate && !service.isWithinSendingWindow(settings)) {
            return NextResponse.json({
                success: true,
                message: 'Outside sending window',
                sent: 0
            });
        }

        // 6.5 Self-healing: Ensure daily limits are reset if needed
        await service.checkAndResetDailyLimits(campaign.emailAccounts);

        // 7. DIRECT PROCESSING (No Queue)
        // [FIX] Replacing worker queue with direct execution since worker is removed
        const { processCampaign } = await import('@/lib/campaign-processor');

        // Use default batch size of 50, or constrain if maxEmailsToSend is very small/specific
        // But generally we want 50 for efficiency.
        const batchSize = forceImmediate ? (maxEmailsToSend || 10) : (maxEmailsToSend || 50);

        console.log(`[Process] Starting direct execution for campaign ${campaignId} (Limit: ${batchSize})`);

        const result = await processCampaign(campaignId, batchSize);

        return NextResponse.json({
            success: true,
            queued: 0,
            processed: result.sent + result.failed,
            sent: result.sent,
            failed: result.failed,
            message: `Processed ${result.sent} emails${result.failed > 0 ? `, ${result.failed} failed` : ''}`
        });



    } catch (error) {
        console.error('[Campaign Process Error]', error);
        const responseResponse = toErrorResponse(error);
        return NextResponse.json(
            responseResponse,
            { status: getErrorStatus(error) }
        );
    } finally {
        // Always release lock
        if (workerId) {
            await CampaignLockService.releaseLock(`campaign:${campaignId}`, workerId);
        }
    }
}

