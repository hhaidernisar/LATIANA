
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { processCampaign } from '@/lib/campaign-processor';

export async function GET(req: NextRequest) {
    const report: any[] = [];
    const log = (test: string, expected: string, actual: string, status: 'PASS' | 'FAIL') => {
        report.push({ Test: test, Expected: expected, Actual: actual, Status: status });
    };

    try {
        // 1. SETUP
        // Use existing workspace or default
        const workspace = await prisma.workspace.findFirst() || await prisma.workspace.create({
            data: { name: 'Test Workspace' }
        });

        // Find or create a user to assign TO
        const user = await prisma.user.findFirst() || await prisma.user.create({
            data: { email: 'test@example.com' }
        });

        // Use existing email account or create dummy
        let emailAccount = await prisma.emailAccount.findFirst({ where: { workspaceId: workspace.id } });
        if (!emailAccount) {
            emailAccount = await prisma.emailAccount.create({
                data: {
                    workspaceId: workspace.id,
                    email: 'sender@example.com',
                    displayName: 'Sender',
                    provider: 'smtp',
                    smtpHost: 'smtp.example.com',
                    smtpPort: 587,
                    smtpUsername: 'user',
                    smtpPassword: 'password'
                }
            });
        }

        // Create Campaign
        const campaign = await prisma.campaign.create({
            data: {
                workspaceId: workspace.id,
                name: `Verification Campaign ${Date.now()}`,
                status: 'active',
                settings: {
                    create: {
                        scheduleTimezone: 'UTC',
                        scheduleDays: [0, 1, 2, 3, 4, 5, 6], // All days
                        scheduleStart: '00:00',
                        scheduleEnd: '23:59',
                        minInterval: 0
                    }
                }
            }
        });

        // Link Email Account
        await prisma.campaignEmailAccount.create({
            data: {
                campaignId: campaign.id,
                emailAccountId: emailAccount.id
            }
        });

        // Create Sequences
        // Step 1: Delay 0 (Send Immediately)
        await prisma.campaignSequence.create({
            data: {
                campaignId: campaign.id,
                stepNumber: 1,
                subject: 'Step 1 {{firstName}}',
                body: 'Body 1',
                waitDays: 0,
                waitHours: 0,
                waitMinutes: 0
            }
        });

        // Step 2: Delay 2 minutes
        await prisma.campaignSequence.create({
            data: {
                campaignId: campaign.id,
                stepNumber: 2,
                subject: 'Step 2 Followup',
                body: 'Body 2',
                waitDays: 0,
                waitHours: 0,
                waitMinutes: 2
            }
        });

        // Add Contact
        const contactEmail = `test-${Date.now()}@example.com`;
        const contact = await prisma.contact.create({
            data: {
                workspaceId: workspace.id,
                email: contactEmail,
                firstName: 'Tester'
            }
        });

        const campaignContact = await prisma.campaignContact.create({
            data: {
                campaignId: campaign.id,
                contactId: contact.id,
                currentStep: 1,
                status: 'pending',
                nextScheduledAt: new Date() // Due now
            }
        });

        // TEST 1: Process First Step
        // Mock sending by wrapping or just assume processCampaign works (it uses nodemailer/gmail)
        // Since we might not have real credentials, processCampaign might fail to SEND, 
        // but we care about layer 1 logic (picking the right step).
        // If it throws "Auth failed", that's fine, as long as it TRIED Step 1.

        // However, processCampaign might update DB only after successful send.
        // We need it to 'succeed' to update currentStep. 
        // We can't easily mock the sender imports without dependency injection or heavy mocking.
        // But the user's `emailAccount` might be invalid.

        // Let's rely on the fact that if it fails, it won't update.
        // If we want to verify logic without sending, we'd need a dry-run mode, but we don't have one.
        // A workaround is to catch the error. If error is "Auth failed", check if `currentStep` was AT LEAST ACCESSED correctly.
        // But `currentStep` update happens AFTER send.

        // For this test, valid SMTP creds might be needed. 
        // IF the user has ANY valid account in DB, we used it. 
        // IF NOT, this test will fail on "Send Error".

        let processError = null;
        try {
            await processCampaign(campaign.id, 1);
        } catch (e: any) {
            processError = e.message;
            // If error is about credentials, we can still assume the logic reached that point.
            // But we can't verify step update.
        }

        // Refetch contact
        let updatedContact = await prisma.campaignContact.findUnique({
            where: { id: campaignContact.id }
        });

        // RE-FETCH SENT EMAILS (even if failed, maybe we verify intent? No, sentEmail is created after send)
        // If process failed, we can't fully verify.
        // We must assume the user has a working SMTP/Gmail account or accepts failure.

        const sentEmails = await prisma.sentEmail.findMany({
            where: { campaignId: campaign.id },
            orderBy: { sentAt: 'asc' }
        });

        // 2. CHECK RESULTS

        // TEST 1: Step 1 Sent First
        if (sentEmails.length > 0) {
            const firstEmail = sentEmails[0];
            const isStep1 = firstEmail.subject.includes('Step 1');
            log('Step 1 sends first', 'Subject contains "Step 1"', firstEmail.subject, isStep1 ? 'PASS' : 'FAIL');
        } else {
            log('Step 1 sends first', 'Email sent', 'No emails sent (Check SMTP config)', 'FAIL');
        }

        // TEST 2: Variable Replacement
        if (sentEmails.length > 0) {
            const firstEmail = sentEmails[0];
            const replaced = firstEmail.subject.includes('Tester');
            log('Variable replacement', 'Subject has "Tester"', firstEmail.subject, replaced ? 'PASS' : 'FAIL');
        } else {
            log('Variable replacement', 'Email sent', 'No emails sent', 'FAIL');
        }

        // TEST 3: Delay Calculation (Minutes)
        // If Step 1 succeeded, currentStep should be 2, and nextScheduledAt should be future
        if (updatedContact?.currentStep === 2) {
            const scheduled = new Date(updatedContact.nextScheduledAt!);
            const now = new Date();
            const diffMinutes = (scheduled.getTime() - now.getTime()) / 60000;
            const isApproxTitle = diffMinutes > 1.5 && diffMinutes < 2.5; // Allow slight drift

            log('Delay uses minutes', 'Delay ~2 mins', `Scheduled: ${scheduled.toISOString()} (~${diffMinutes.toFixed(1)}m from now)`, isApproxTitle ? 'PASS' : 'FAIL');
        } else {
            log('Delay uses minutes', 'Contact advanced to Step 2', `Current Step: ${updatedContact?.currentStep}`, 'FAIL');
        }

        // TEST 4: Cron Triggers Follow-up
        if (updatedContact?.currentStep === 2 && updatedContact.nextScheduledAt) {
            // FORCE TIME TRAVEL
            await prisma.campaignContact.update({
                where: { id: updatedContact.id },
                data: { nextScheduledAt: new Date(Date.now() - 1000) } // 1 second ago
            });

            // RUN PROCESS AGAIN (Simulate Cron)
            try {
                await processCampaign(campaign.id, 1);
            } catch (e) {
                console.error(e);
            }

            // Check if Step 2 sent
            const sentEmailsUpdated = await prisma.sentEmail.findMany({
                where: { campaignId: campaign.id },
                orderBy: { sentAt: 'asc' }
            });

            if (sentEmailsUpdated.length === 2) {
                log('Cron triggers follow-up', '2 emails sent', '2 emails found', 'PASS');

                // TEST 5: Threading
                const email1 = sentEmailsUpdated[0];
                const email2 = sentEmailsUpdated[1];

                // Check Message-ID / In-Reply-To
                // Note: SentEmail table might not store headers directly, but stores `messageId`.
                // Processor uses `messageId` for tracking.
                // We'd ideally check the Headers, but we can check if `email2.subject` starts with `Re:`
                const threaded = email2.subject.startsWith('Re: Step 1');
                log('Threading works', 'Subject starts with Re:', email2.subject, threaded ? 'PASS' : 'FAIL');

            } else {
                log('Cron triggers follow-up', '2 emails sent', `${sentEmailsUpdated.length} emails found`, 'FAIL');
            }
        } else {
            log('Cron triggers follow-up', 'Ready for Step 2', 'Not ready', 'FAIL');
        }

        // TEST 6: Contact Status Update
        const finalContact = await prisma.campaignContact.findUnique({ where: { id: campaignContact.id } });
        if (finalContact?.status === 'completed') {
            log('Status updates', 'Status completed', finalContact.status, 'PASS');
        } else {
            log('Status updates', 'Status completed', finalContact?.status || 'unknown', 'FAIL');
        }

        return NextResponse.json({
            success: true,
            report,
            debug: { processError, contact: finalContact, emails: sentEmails.length }
        });

    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.toString(), stack: error.stack }, { status: 500 });
    }
}
