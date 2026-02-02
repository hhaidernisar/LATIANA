
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { GmailFetchService } from '@/lib/services/email/GmailFetchService';
import { ImapFetchService } from '@/lib/services/email/ImapFetchService';
import { ReplyAnalyzer } from '@/lib/services/ai/ReplyAnalyzer';
import { BounceDetectionService } from '@/lib/services/email/BounceDetectionService';
import { UniboxSyncService } from '@/lib/services/email/UniboxSyncService';
import { GmailSendService } from '@/lib/services/email/GmailSendService';
import { SmtpSendService } from '@/lib/services/email/SmtpSendService';
import { AlertService } from '@/lib/services/alert/AlertService';
import { EmailStatsService } from '@/lib/services/analytics/EmailStatsService';

export const dynamic = 'force-dynamic';
export const maxDuration = 300; // 5 minutes

export async function GET(request: Request) {
    const authHeader = request.headers.get('authorization');
    if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    console.log('[PROCESS-INBOX] Starting inbox processing...');
    const analyzer = new ReplyAnalyzer();
    const results: any[] = [];

    try {
        const accounts = await prisma.emailAccount.findMany({
            where: { connectionStatus: 'connected' }
        });

        // ============================================================
        // PHASE 1: INGESTION (Fast)
        // Fetches new messages, saves them to DB, marks as read.
        // ============================================================
        for (const account of accounts) {
            try {
                let fetcher: GmailFetchService | ImapFetchService;
                if (account.provider === 'gmail') {
                    fetcher = new GmailFetchService(account.id);
                } else {
                    fetcher = new ImapFetchService(account.id);
                }

                // A. Bounce Checks (Keep inline as regex is fast)
                try {
                    const { messages: bounceMessages } = await fetcher.fetchMessages({
                        // Simple bounce query for Gmail. fallback for IMAP handled by simple fetch
                        query: 'is:unread from:mailer-daemon OR subject:"Delivery Status Notification" OR subject:"Undeliverable"',
                        maxResults: 10
                    });

                    if (bounceMessages.length > 0) {
                        for (const msgRef of bounceMessages) {
                            const fullMsg = await fetcher.fetchMessageById(msgRef.id);
                            if (!fullMsg) continue;

                            // Sync (for visibility)
                            await UniboxSyncService.syncMessage(account, {
                                id: fullMsg.id,
                                threadId: fullMsg.threadId,
                                messageId: fullMsg.messageId,
                                subject: fullMsg.subject,
                                bodyHtml: fullMsg.bodyHtml,
                                bodyText: fullMsg.bodyText,
                                snippet: fullMsg.snippet,
                                from: fullMsg.from,
                                to: JSON.stringify(fullMsg.toRecipients),
                                receivedAt: fullMsg.receivedAt || new Date()
                            });

                            // Handle
                            if (BounceDetectionService.isBounceMessage(fullMsg)) {
                                const failedEmail = await BounceDetectionService.extractFailedEmail(fullMsg);
                                if (failedEmail) {
                                    const bounceType = BounceDetectionService.classifyBounce(fullMsg);
                                    await BounceDetectionService.handleBounce(failedEmail, account.id, fullMsg, bounceType, account.workspaceId);
                                }
                            }
                            await fetcher.markAsRead(fullMsg.id);
                        }
                    }
                } catch (bounceErr) {
                    console.error(`[PROCESS-INBOX] Bounce error ${account.email}`, bounceErr);
                }

                // B. Reply Ingestion
                const { messages: replyMessages } = await fetcher.fetchMessages({
                    query: 'is:unread -from:me',
                    maxResults: 20
                });

                if (replyMessages.length > 0) {
                    console.log(`[PROCESS-INBOX] Ingesting ${replyMessages.length} msgs for ${account.email}`);
                    for (const msgRef of replyMessages) {
                        const fullMsg = await fetcher.fetchMessageById(msgRef.id);
                        if (!fullMsg) continue;

                        try {
                            // Sync (creates UniboxMessage with analysisStatus = pending)
                            await UniboxSyncService.syncMessage(account, {
                                id: fullMsg.id,
                                threadId: fullMsg.threadId,
                                messageId: fullMsg.messageId,
                                subject: fullMsg.subject,
                                bodyHtml: fullMsg.bodyHtml,
                                bodyText: fullMsg.bodyText,
                                snippet: fullMsg.snippet,
                                from: fullMsg.from,
                                to: JSON.stringify(fullMsg.toRecipients),
                                receivedAt: fullMsg.receivedAt || new Date()
                            });

                            // Mark Read IMMEDIATELY to prevent double-processing on next run
                            await fetcher.markAsRead(fullMsg.id);
                        } catch (syncErr) {
                            console.error(`[PROCESS-INBOX] Sync error for ${fullMsg.id}`, syncErr);
                        }
                    }
                }

            } catch (err) {
                console.error(`[PROCESS-INBOX] Account error ${account.email}`, err);
            }
        }

        // ============================================================
        // PHASE 2: ANALYSIS (Slow / Async Queue)
        // Picks up 'pending' messages from DB and runs AI.
        // ============================================================

        // Fetch pending for analysis (limit 10 per run to manage duration)
        const pendingMessages = await prisma.uniboxMessage.findMany({
            where: { analysisStatus: 'pending' },
            take: 10,
            include: { emailAccount: true } // Need account/workspace context
        });

        console.log(`[PROCESS-INBOX] Processing ${pendingMessages.length} pending analysis tasks`);

        for (const msg of pendingMessages) {
            try {
                let campaignContact = null;
                // Helper to clean email:
                const extract = (s: string) => s.match(/<(.+)>/)?.[1]?.toLowerCase() || s.toLowerCase();
                const cleanFrom = extract(msg.fromEmail);

                // A. Thread Match (using References stored in DB string[])
                const parentMessageIds = msg.references.map((ref: string) => ref.replace(/^<|>$/g, ''));
                let matchedSentEmail = null;

                if (parentMessageIds.length > 0) {
                    matchedSentEmail = await prisma.sentEmail.findFirst({
                        where: { messageId: { in: parentMessageIds } },
                        select: { campaignId: true, contactId: true, sequenceId: true }
                    });
                    if (matchedSentEmail && matchedSentEmail.campaignId && matchedSentEmail.contactId) {
                        campaignContact = await prisma.campaignContact.findUnique({
                            where: { campaignId_contactId: { campaignId: matchedSentEmail.campaignId, contactId: matchedSentEmail.contactId } },
                            include: { campaign: { include: { settings: true } } }
                        });
                    }
                }

                // B. Fallback Match
                if (!campaignContact) {
                    const contact = await prisma.contact.findFirst({
                        where: { email: cleanFrom },
                        include: {
                            campaignContacts: {
                                where: { status: { not: 'completed' } },
                                orderBy: { lastSentAt: 'desc' },
                                include: { campaign: { include: { settings: true } } }
                            }
                        }
                    });
                    if (contact && contact.campaignContacts.length > 0) campaignContact = contact.campaignContacts[0];
                }

                // 2. Analyze
                let newAnalysisStatus = 'completed';

                if (campaignContact) {
                    // Run AI
                    const analysis = await analyzer.analyzeReply(msg.bodyText || msg.bodyHtml || '', msg.subject || '');

                    let newStatus = 'replied';
                    if (analysis.category === 'not_interested') newStatus = 'unsubscribed';
                    if (analysis.category === 'out_of_office') newStatus = 'paused';
                    if (analysis.category === 'meeting_booked') newStatus = 'meeting_booked';
                    if (analysis.category === 'interested') newStatus = 'interested';

                    await prisma.campaignContact.update({
                        where: { id: campaignContact.id },
                        data: { status: newStatus }
                    });

                    // Track Daily Stats (Reply)
                    const statsService = new EmailStatsService();
                    await statsService.trackReply((msg as any).emailAccountId);

                    // [NEW] Update Sequence Stats for A/B Testing
                    if (matchedSentEmail && matchedSentEmail.sequenceId) {
                        await prisma.campaignSequence.update({
                            where: { id: matchedSentEmail.sequenceId },
                            data: { replyCount: { increment: 1 } }
                        });
                    }

                    // [NEW] Update Campaign Analytics
                    // Bug Fix: Use campaignContact.campaignId if matchedSentEmail is null (Fallback match case)
                    const targetCampaignId = matchedSentEmail?.campaignId || campaignContact.campaignId;

                    if (targetCampaignId) {
                        await prisma.campaignAnalytics.upsert({
                            where: { campaignId: targetCampaignId },
                            create: {
                                campaignId: targetCampaignId,
                                replyCount: 1,
                                sentCount: 0,
                                openCount: 0,
                                clickCount: 0,
                                bounceCount: 0
                            },
                            update: { replyCount: { increment: 1 } }
                        });
                    }

                    // Forwarding
                    const settings = campaignContact.campaign.settings;
                    if (settings?.forwardRepliesTo && ['interested', 'meeting_booked'].includes(newStatus)) {
                        try {
                            const account = (msg as any).emailAccount;
                            const senderService = account.provider === 'gmail' ? new GmailSendService(account.id) : new SmtpSendService(account.id);
                            await senderService.send({
                                to: [{ email: settings.forwardRepliesTo }],
                                subject: `Fwd: ${msg.subject}`,
                                html: `<p><strong>${analysis.category.toUpperCase()} Reply</strong> from ${cleanFrom}</p><hr/>${msg.bodyHtml || msg.bodyText}`,
                                text: `Reply from ${cleanFrom}\n\n${msg.bodyPreview}`
                            });
                        } catch (fwdErr) { console.error('Forward error', fwdErr); }
                    }

                    results.push({ email: cleanFrom, category: analysis.category });
                } else {
                    // No campaign match - ignore but mark completed
                    console.log(`[PROCESS-INBOX] No campaign match for ${cleanFrom}`);
                }

                // 3. Update Analysis Status
                await prisma.uniboxMessage.update({
                    where: { id: msg.id },
                    data: { analysisStatus: newAnalysisStatus }
                });

            } catch (msgErr) {
                console.error(`[PROCESS-INBOX] Analysis failed for ${msg.id}`, msgErr);
                await prisma.uniboxMessage.update({ where: { id: msg.id }, data: { analysisStatus: 'failed' } });
            }
        }


        // ============================================================
        // PHASE 3: HEALTH CHECK
        // Check bounce rates etc.
        // ============================================================
        const alertService = new AlertService();
        for (const account of accounts) {
            await alertService.checkAccountHealth(account.id);
        }

        return NextResponse.json({ success: true, processed: results.length });

    } catch (error) {
        console.error('[PROCESS-INBOX] Fatal error:', error);
        return NextResponse.json({ success: false, error: 'Internal Error' }, { status: 500 });
    }
}
