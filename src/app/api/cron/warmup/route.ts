import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { sendEmail } from '@/lib/email';

import crypto from 'crypto';

// This route should be called via a Cron Job (e.g., every hour)
// GET /api/cron/warmup

async function verifyCronAuth(request: Request) {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) return false;

    const token = authHeader.split('Bearer ')[1];
    return token === process.env.CRON_SECRET;
}

export async function GET(request: Request) {
    // 1. Auth Check
    const isAuthorized = await verifyCronAuth(request);
    // Allow local dev without strict auth or with specific header
    if (!isAuthorized && process.env.NODE_ENV !== 'development') {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        // 2. Fetch Accounts needing warmup
        const accounts = await prisma.emailAccount.findMany({
            where: {
                isActive: true,
                isWarming: true,
            }
        });

        if (accounts.length === 0) {
            return NextResponse.json({ message: 'No accounts to warmup' });
        }

        const results: any[] = [];

        // 3. Get warmup pool (other warming accounts for peer-to-peer)
        const warmupPool = await prisma.emailAccount.findMany({
            where: {
                isActive: true,
                isWarming: true,
            }
        });

        // 4. Process each account
        for (const account of accounts) {
            try {
                // A. Calculate Daily Target with improved formula
                const dayCount = account.warmupDayCount || 0;
                const settingsTarget = account.warmupMaxDaily || 50;

                // Improved warmup formula: exponential growth with plateaus
                let dailyTarget;
                if (dayCount <= 7) {
                    dailyTarget = Math.min(settingsTarget, Math.floor(Math.pow(1.5, dayCount) * 2));
                } else if (dayCount <= 21) {
                    dailyTarget = Math.min(settingsTarget, Math.floor(20 + (dayCount - 7) * 2));
                } else {
                    dailyTarget = settingsTarget; // Maintain steady state
                }

                // B. Check Sent Today
                const today = new Date();
                today.setHours(0, 0, 0, 0);

                const sentToday = await prisma.sentEmail.count({
                    where: {
                        emailAccountId: account.id,
                        sentAt: { gte: today }
                    }
                });

                if (sentToday >= dailyTarget) {
                    results.push({
                        email: account.email,
                        status: 'daily_limit_reached',
                        target: dailyTarget,
                        sent: sentToday
                    });
                    continue;
                }

                // C. Determine if we should send NOW
                const remaining = dailyTarget - sentToday;
                if (remaining <= 0) continue;

                // D. Generate realistic warmup content
                const warmupTemplates = [
                    {
                        subject: "Quick question about {{topic}}",
                        body: "Hi {{name}},\\n\\nHope you're having a productive week. I was wondering about {{topic}} and thought you might have some insights.\\n\\nBest regards"
                    },
                    {
                        subject: "Following up on {{context}}",
                        body: "Hey {{name}},\\n\\nJust wanted to follow up on our previous discussion about {{context}}. Any updates from your side?\\n\\nThanks"
                    },
                    {
                        subject: "Interesting {{resource}} I found",
                        body: "Hi {{name}},\\n\\nCame across this {{resource}} and thought you might find it useful given your work in {{field}}.\\n\\nBest"
                    }
                ];

                const template = warmupTemplates[Math.floor(Math.random() * warmupTemplates.length)];
                const variables = {
                    topic: ["the project timeline", "the new features", "the feedback", "the collaboration", "the results"][Math.floor(Math.random() * 5)],
                    context: ["our meeting", "the proposal", "the discussion", "the email", "the document"][Math.floor(Math.random() * 5)],
                    resource: ["article", "tool", "report", "case study", "research"][Math.floor(Math.random() * 5)],
                    field: ["marketing", "development", "design", "sales", "operations"][Math.floor(Math.random() * 5)],
                    name: ["Alex", "Jordan", "Taylor", "Morgan", "Casey"][Math.floor(Math.random() * 5)]
                };

                let subject = template.subject;
                let body = template.body;
                Object.entries(variables).forEach(([key, value]) => {
                    subject = subject.replace(`{{${key}}}`, value);
                    body = body.replace(`{{${key}}}`, value);
                });

                // E. Send to recipients (excluding self)
                const recipients = warmupPool.filter(acc => acc.id !== account.id).slice(0, remaining);

                for (const recipient of recipients) {
                    const sendResult = await sendEmail(account.id, {
                        to: recipient.email,
                        subject,
                        html: `<p>${body.replace(/\\n/g, '<br>')}</p>`,
                        text: body,
                        headers: {
                            'X-Warmup': 'true',
                            'X-Warmup-Pool': 'true'
                        }
                    });

                    if (sendResult.success) {
                        results.push({
                            email: account.email,
                            status: 'sent',
                            recipient: recipient.email,
                            messageId: sendResult.messageId
                        });
                    } else {
                        results.push({
                            email: account.email,
                            status: 'error',
                            recipient: recipient.email,
                            error: sendResult.error
                        });
                    }
                }

                // F. Update account stats
                const emailsSent = results.filter(r => r.email === account.email && r.status === 'sent').length;
                if (emailsSent > 0) {
                    const newTotalWarmup = (account.warmingEmailsSent || 0) + emailsSent;
                    const newWarmupDayCount = dayCount + 1;

                    let newHealthScore = 'new';
                    if (newTotalWarmup > 500) newHealthScore = 'excellent';
                    else if (newTotalWarmup > 200) newHealthScore = 'good';
                    else if (newTotalWarmup > 50) newHealthScore = 'average';

                    await prisma.emailAccount.update({
                        where: { id: account.id },
                        data: {
                            warmingEmailsSent: newTotalWarmup,
                            warmupDayCount: newWarmupDayCount,
                            healthScore: newHealthScore
                        }
                    });
                }

            } catch (accountError) {
                console.error(`Error processing warmup for ${account.email}:`, accountError);
                results.push({
                    email: account.email,
                    status: 'error',
                    error: accountError instanceof Error ? accountError.message : 'Unknown error'
                });
            }
        }

        return NextResponse.json({ success: true, processed: results.length, details: results });

    } catch (error) {
        console.error('Warmup Cron Error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}