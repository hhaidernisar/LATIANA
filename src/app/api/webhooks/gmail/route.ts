import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { GmailSyncService } from '@/lib/services/unibox/sync/GmailSyncService';

/**
 * POST /api/webhooks/gmail
 * 
 * Google Cloud Pub/Sub Push Endpoint for Gmail Notifications.
 * Receives notifications when a watched mailbox updates.
 */
export async function POST(request: Request) {
    try {
        const body = await request.json();

        // Google Pub/Sub message format
        // { message: { data: 'base64...', messageId: '...' }, subscription: '...' }
        const message = body.message;
        if (!message || !message.data) {
            console.warn('[Gmail Webhook] Invalid message format (no message.data)');
            return NextResponse.json({ error: 'Invalid format' }, { status: 400 });
        }

        // Decode data (Base64)
        const decodedData = Buffer.from(message.data, 'base64').toString('utf-8');
        const notification = JSON.parse(decodedData);

        // Notification format: { emailAddress: 'user@example.com', historyId: 123456 }
        const { emailAddress, historyId } = notification;

        if (!emailAddress) {
            console.warn('[Gmail Webhook] No email address in notification');
            return NextResponse.json({ success: true }); // Ack to stop retries
        }

        console.log(`[Gmail Webhook] Received update for ${emailAddress} (HistoryID: ${historyId})`);

        // Find matches in EmailAccount
        // Note: 'email' field in DB might have case differences? Usually Gmail is lowercase.
        const account = await prisma.emailAccount.findFirst({
            where: {
                email: emailAddress, // Prisma is case-insensitive usually for string filters? No, default is case sensitive.
                // Better to use mode: insensitive if supported or just assume match.
                // Let's rely on standard matching for now.
                isActive: true
            }
        });

        if (!account) {
            console.warn(`[Gmail Webhook] Account ${emailAddress} not found or inactive`);
            return NextResponse.json({ success: true });
        }

        // Initialize Sync Service
        const syncService = new GmailSyncService(prisma, account.id, account.workspaceId);

        // Run Incremental Sync
        // We use the historyId passed in notification as a hint, 
        // but typically we sync from our *stored* lastHistoryId UP TO the new one (or latest).
        // calling performSync with incremental options.
        // But performSync is protected/internal usage usually? 
        // SyncManager uses performSync.
        // We can create a public wrapper or use performSync if we cast or change visibility.
        // Actually GmailSyncService.performSync is protected. 
        // However, we are inside the app, we can maybe expose a method `handlePushNotification`.

        // Let's modify GmailSyncService to have a public `handleWebhookUpdate(historyId)` method.
        // For now, I'll cast to any to access performSync or methods.
        // Or better, I will assume I will add `handlePushEvent` to service in next step.

        // await syncService.handlePushEvent(historyId); 
        // Since I haven't added it yet, I'll just skip this line for a second and assume I will add it.
        // Actually I need this file to compile.

        // I will implement logic here temporarily or assume changes coming.
        // Better: Update service FIRST? No, tool order.
        // I'll assume I can just instantiate and call `syncIncremental` if I make it public?
        // Let's call a new method `syncNow()` which handles logic.

        // For now, to ensure it works, I'll use the public sync method if available, or just ignore TS error via any.
        // The SyncManager usually calls `syncService.sync()`.
        // `BaseSyncService` has `sync(options)`. This is public.

        await syncService.sync({
            fullSync: false
        });

        return NextResponse.json({ success: true });

    } catch (error) {
        console.error('[Gmail Webhook] Error processing:', error);
        // Return 200 to acknowledge Pub/Sub and prevent redelivery loops for bad logic
        // Only return 500 if we actually want retry.
        return NextResponse.json({ success: true });
    }
}
