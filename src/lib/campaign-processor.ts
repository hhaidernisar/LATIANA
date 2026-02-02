import { prisma } from '@/lib/db';
import nodemailer from 'nodemailer';
import crypto from 'crypto';
import moment from 'moment-timezone';
import { encrypt, decrypt } from '@/lib/security';

const SPINTAX_PATTERN = /\{\{(.+?)\}\}/g;

function processSpintax(text: string): string {
    return text.replace(SPINTAX_PATTERN, (match, content) => {
        if (content.includes('|')) {
            const options = content.split('|');
            return options[Math.floor(Math.random() * options.length)];
        }
        return match; // Return original if not a spintax (might be a variable)
    });
}

function stripHtml(html: string): string {
    return html
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>/gi, '\n\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\n\s*\n/g, '\n\n')
        .trim();
}

function replaceVariables(text: string, contact: any, senderName?: string): string {
    // First process Spintax to generate variations
    const withSpintax = processSpintax(text);

    // Then replace variables
    return withSpintax
        .replace(/{{firstName}}/gi, contact.firstName || '')
        .replace(/{{lastName}}/gi, contact.lastName || '')
        .replace(/{{email}}/gi, contact.email || '')
        .replace(/{{company}}/gi, contact.company || '')
        .replace(/{{position}}/gi, contact.jobTitle || '')
        .replace(/{{phone}}/gi, contact.phone || '')
        .replace(/{{website}}/gi, contact.website || '')
        .replace(/{{yourEmailName}}/gi, senderName || '');
}

/**
 * Core logic to process a campaign and send emails.
 * Can be called by API route (user trigger) or Cron (system trigger).
 */
export async function processCampaign(campaignId: string, maxEmailsToSend: number = 1) {
    try {
        // 1. Get contacts ready to send
        const now = new Date();
        const readyContacts = await prisma.campaignContact.findMany({
            where: {
                campaignId,
                status: { in: ['pending', 'active'] },
                OR: [
                    { nextScheduledAt: null }, // Never sent before
                    { nextScheduledAt: { lte: now } } // Scheduled time has passed
                ]
            },
            include: {
                contact: true,
                campaign: {
                    include: {
                        sequences: true,
                        settings: true,
                        emailAccounts: {
                            include: {
                                emailAccount: true
                            }
                        }
                    }
                }
            },
            take: maxEmailsToSend,
            orderBy: { nextScheduledAt: 'asc' }
        });

        if (readyContacts.length === 0) {
            return {
                success: true,
                message: 'No emails to send',
                sent: 0,
                failed: 0,
                results: []
            };
        }

        // NATURAL TIMING: Check gap between campaign emails (with proper locking)
        const campaignSettings = readyContacts[0].campaign.settings;
        if (campaignSettings?.naturalTiming) {
            const lastSentEmail = await prisma.sentEmail.findFirst({
                where: { campaignId },
                orderBy: { sentAt: 'desc' }
            });

            if (lastSentEmail) {
                const minGapMinutes = campaignSettings.minTimeGap || 0;
                // Add random variation (0-15 mins) on top of min gap
                const randomVariation = Math.random() * 15;
                const totalGapMinutes = minGapMinutes + randomVariation;

                const nextAllowedTime = moment(lastSentEmail.sentAt).add(totalGapMinutes, 'minutes');

                if (moment().isBefore(nextAllowedTime)) {
                    return {
                        success: true,
                        message: `Natural timing delay active. Next send allowed at: ${nextAllowedTime.format()}`,
                        sent: 0,
                        failed: 0,
                        results: [],
                        nextAllowedAt: nextAllowedTime.toDate()
                    };
                }
            }
        }

        const results = [];

        for (const campaignContact of readyContacts) {
            try {
                const { contact, campaign } = campaignContact;

                // [FIX] BUG 1: Use currentStep as the step TO SEND, not next step
                // If this is a new contact, currentStep should be 1.
                // If they just finished step 1, currentStep should have been updated to 2.
                let stepToSend = campaignContact.currentStep;

                // Safety check: if 0, treat as 1
                if (stepToSend === 0) stepToSend = 1;

                // STOP ON REPLY CHECK: Skip contacts who already replied (if setting enabled)
                const settings = campaign.settings;
                if (settings?.stopOnReply && campaignContact.status === 'replied') {
                    console.log(`[Processor] Skipping ${contact.email} - already replied and stopOnReply is enabled`);
                    continue;
                }

                // Get variant assignment
                const variantAssignments = (campaignContact.variantAssignments as Record<string, string>) || {};
                const assignedVariant = variantAssignments[stepToSend.toString()] || 'A';

                // Get sequence for this step and variant
                const sequence = campaign.sequences.find(
                    s => s.stepNumber === stepToSend && s.variantLetter === assignedVariant
                );

                if (!sequence) {
                    // No sequence found for this step - we might be done
                    // Or it might be an invalid state. 
                    // Let's check if there are any higher steps
                    const hasHigherSteps = campaign.sequences.some(s => s.stepNumber > stepToSend);

                    if (!hasHigherSteps) {
                        // No more steps, mark as completed
                        await prisma.campaignContact.update({
                            where: { id: campaignContact.id },
                            data: { status: 'completed' }
                        });
                        continue;
                    } else {
                        // Weird state, maybe missing variant? Skip for now.
                        console.warn(`[Processor] Missing sequence for campaign ${campaignId} step ${stepToSend} variant ${assignedVariant}`);
                        continue;
                    }
                }

                // Get email account
                let emailAccount;

                // ROTATING IPs: Pick random account if enabled and no specific assignment
                if (settings?.rotatingIps && !campaignContact.assignedEmailAccountId && campaign.emailAccounts.length > 0) {
                    const randomIndex = Math.floor(Math.random() * campaign.emailAccounts.length);
                    emailAccount = campaign.emailAccounts[randomIndex]?.emailAccount;
                } else if (campaignContact.assignedEmailAccountId) {
                    // Use assigned account
                    emailAccount = campaign.emailAccounts.find(
                        ea => ea.emailAccount.id === campaignContact.assignedEmailAccountId
                    )?.emailAccount;
                }

                // Fallback to first account
                if (!emailAccount) {
                    emailAccount = campaign.emailAccounts[0]?.emailAccount;
                }

                if (!emailAccount) {
                    throw new Error('No email account configured');
                }

                // Check daily limit with atomic update to prevent race conditions
                const today = new Date();
                today.setHours(0, 0, 0, 0);

                // Use transaction to atomically check and update daily limit
                const accountWithLock = await prisma.emailAccount.findUnique({
                    where: { id: emailAccount.id },
                    select: { sentToday: true, dailyLimit: true }
                });

                if (!accountWithLock) {
                    throw new Error('Email account not found during limit check');
                }

                const dailyLimit = accountWithLock.dailyLimit || 50;
                if (accountWithLock.sentToday >= dailyLimit) {
                    console.log(`Email account ${emailAccount.email} has reached daily limit (${accountWithLock.sentToday}/${dailyLimit})`);
                    results.push({
                        contactEmail: contact.email,
                        success: false,
                        error: `Daily sending limit reached (${accountWithLock.sentToday}/${dailyLimit})`,
                        skipped: true
                    });
                    continue;
                }

                // Check Validation Status
                const validationStatus = (contact.customFields as Record<string, any>)?.validation;
                if (validationStatus === 'invalid') {
                    console.log(`Skipping invalid email: ${contact.email}`);
                    await prisma.campaignContact.update({
                        where: { id: campaignContact.id },
                        data: { status: 'failed' } // Mark as failed so we don't pick it up again
                    });
                    await prisma.contact.update({
                        where: { id: contact.id },
                        data: { status: 'bounced' } // Or validation_failed
                    });
                    results.push({
                        contactEmail: contact.email,
                        success: false,
                        error: 'Email is invalid',
                        skipped: true
                    });
                    continue;
                }

                // Check if we can send now (smart sending windows)
                if (settings) {
                    const timezone = settings.scheduleTimezone || 'America/New_York';
                    const nowInTz = moment().tz(timezone);

                    // Check day of week
                    const dayOfWeek = nowInTz.day(); // 0=Sunday, 6=Saturday
                    const allowedDays = settings.scheduleDays || [1, 2, 3, 4, 5];

                    if (!allowedDays.includes(dayOfWeek)) {
                        const msg = `Skipping ${contact.email} - today (${dayOfWeek}) not in allowed days`;
                        console.log(msg);
                        results.push({ contactEmail: contact.email, success: false, error: msg, skipped: true });

                        // Reschedule for next allowed day
                        const nextScheduledAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
                        await prisma.campaignContact.update({
                            where: { id: campaignContact.id },
                            data: { nextScheduledAt }
                        });
                        continue;
                    }

                    // Check time window
                    const hour = nowInTz.hour();
                    const minute = nowInTz.minute();
                    const currentTime = hour * 60 + minute;

                    const [startHour, startMin] = (settings.scheduleStart || '09:00').split(':').map(Number);
                    const [endHour, endMin] = (settings.scheduleEnd || '17:00').split(':').map(Number);
                    const startTime = startHour * 60 + startMin;
                    const endTime = endHour * 60 + endMin;

                    if (currentTime < startTime || currentTime >= endTime) {
                        const msg = `Skipping ${contact.email} - outside business hours (${nowInTz.format('HH:mm')})`;
                        console.log(msg);
                        results.push({ contactEmail: contact.email, success: false, error: msg, skipped: true });

                        // Reschedule for next business hour
                        let nextSend = nowInTz.clone();
                        if (currentTime >= endTime) {
                            // After end time, schedule for next day's start
                            nextSend.add(1, 'day').hour(startHour).minute(startMin).second(0);
                        } else {
                            // Before start time, schedule for today's start
                            nextSend.hour(startHour).minute(startMin).second(0);
                        }

                        await prisma.campaignContact.update({
                            where: { id: campaignContact.id },
                            data: { nextScheduledAt: nextSend.toDate() }
                        });
                        continue;
                    }
                }

                // Replace variables
                // THREADING FIX: Use Step 1's subject for all follow-ups to ensure Gmail threads them correctly
                // [FIX] Handle Variants: Find the SPECIFIC variant the contact received in Step 1
                let subjectStr = sequence.subject;
                if (stepToSend > 1) {
                    const variantMap = (campaignContact.variantAssignments as Record<string, string>) || {};
                    const step1Variant = variantMap['1'] || 'A';
                    const step1 = campaign.sequences.find(s => s.stepNumber === 1 && s.variantLetter === step1Variant);
                    if (step1) {
                        const cleanStep1Subject = step1.subject;
                        if (!cleanStep1Subject.toLowerCase().startsWith('re:')) {
                            subjectStr = `Re: ${cleanStep1Subject}`;
                        } else {
                            subjectStr = cleanStep1Subject;
                        }
                    } else {
                        // Fallback to any step 1
                        const step1Any = campaign.sequences.find(s => s.stepNumber === 1);
                        if (step1Any) {
                            const cleanS1 = step1Any.subject;
                            if (!cleanS1.toLowerCase().startsWith('re:')) {
                                subjectStr = `Re: ${cleanS1}`;
                            } else {
                                subjectStr = cleanS1;
                            }
                        }
                    }
                }

                const senderName = emailAccount.displayName || emailAccount.email.split('@')[0];
                const subject = replaceVariables(subjectStr, contact, senderName);
                let body = replaceVariables(sequence.body, contact, senderName);

                // Add unsubscribe link if enabled
                if (settings?.includeUnsubscribe) {
                    const unsubscribeUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'}/unsubscribe?contact=${contact.id}&campaign=${campaignId}`;
                    body += `\n\n---\n<p style="font-size: 11px; color: #888;">If you no longer wish to receive these emails, you can <a href="${unsubscribeUrl}">unsubscribe here</a>.</p>`;
                }

                // Generate unique tracking ID for this email
                const trackingId = crypto.randomUUID();

                // Add tracking pixel if enabled (open tracking)
                if (settings?.trackOpens) {
                    // Use URL-safe base64 encoding
                    const trackingIdEncoded = Buffer.from(trackingId).toString('base64')
                        .replace(/\+/g, '-')
                        .replace(/\//g, '_')
                        .replace(/=+$/, '');
                    const pixelUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'}/api/track/open/${trackingIdEncoded}`;
                    body += `<img src="${pixelUrl}" width="1" height="1" style="display:none;" alt="" />`;
                }

                // Add link tracking if enabled (click tracking)
                if (settings?.trackClicks) {
                    const trackingIdEncoded = Buffer.from(trackingId).toString('base64')
                        .replace(/\+/g, '-')
                        .replace(/\//g, '_')
                        .replace(/=+$/, '');
                    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001';
                    body = body.replace(
                        /<a\s+([^>]*?)href=["']([^"']+)["']([^>]*)>/gi,
                        (match, pre, url, post) => {
                            if (url.startsWith('mailto:') || url.startsWith('tel:') || url.includes('/api/track/')) {
                                return match;
                            }
                            const encodedUrl = encodeURIComponent(url);
                            const trackingUrl = `${baseUrl}/api/track/click/${trackingIdEncoded}?url=${encodedUrl}`;
                            return `<a ${pre}href="${trackingUrl}"${post}>`;
                        }
                    );
                }

                // Create transporter or send service
                let transporter: nodemailer.Transporter | undefined;
                let gmailService: any = null;

                if (emailAccount.authType === 'oauth' && emailAccount.provider === 'gmail') {
                    // Use GmailSendService for robust OAuth handling (Gmail API)
                    const { GmailSendService } = await import('@/lib/services/email/GmailSendService');
                    gmailService = new GmailSendService(emailAccount);
                } else {
                    const smtpPassword = emailAccount.smtpPassword ? decrypt(emailAccount.smtpPassword) : '';
                    transporter = nodemailer.createTransport({
                        host: emailAccount.smtpHost!,
                        port: emailAccount.smtpPort!,
                        secure: emailAccount.smtpSecure,
                        auth: {
                            user: emailAccount.smtpUsername || emailAccount.email,
                            pass: smtpPassword,
                        },
                    });
                }

                // Generate unique Message-ID (RFC 5322) if not using Gmail service
                const messageId = `<${crypto.randomUUID()}@${emailAccount.email.split('@')[1] || 'mail.com'}>`;

                // Get previous message IDs for threading (Legacy support)
                const messageIds = (campaignContact.messageIds as Record<string, string>) || {};

                // OPTIMIZE DELIVERY: Send plain text only if enabled
                const shouldOptimize = settings?.optimizeDelivery &&
                    (!settings?.optimizeDeliveryFirstOnly || stepToSend === 1);

                // Create options object (Basic)
                const mailOptions: any = {
                    from: `"${emailAccount.displayName}" <${emailAccount.email}>`,
                    to: contact.email,
                    subject: subject
                };

                if (shouldOptimize) {
                    mailOptions.text = stripHtml(body);
                    // Do NOT set html property to ensure it's sent as text/plain
                } else {
                    mailOptions.html = body.replace(/\n/g, '<br>');
                    mailOptions.text = stripHtml(body); // Fallback
                }

                // ========================================
                // ✅ THREADING SETUP - COMPLETE FIX
                // ========================================

                let threadId: string | undefined;
                let inReplyTo: string | undefined;
                let references: string[] = [];

                if (stepToSend > 1) {
                    console.log(`[Threading] Fetching previous emails for contact ${contact.email}, step ${stepToSend}`);

                    // Query ALL previous emails for this contact in this campaign
                    const previousEmails = await prisma.sentEmail.findMany({
                        where: {
                            campaignId,
                            contactId: contact.id,
                            stepNumber: { lt: stepToSend }  // ✅ Make sure stepNumber is populated!
                        },
                        orderBy: { stepNumber: 'asc' },
                        select: {
                            messageId: true,
                            threadId: true,
                            stepNumber: true,
                            references: true
                        }
                    });

                    console.log(`[Threading] Found ${previousEmails.length} previous emails`);

                    if (previousEmails.length > 0) {
                        // 1. Get threadId from the first email (step 1)
                        const firstEmail = previousEmails.find(e => e.stepNumber === 1);
                        if (firstEmail?.threadId) {
                            threadId = firstEmail.threadId;
                            console.log(`[Threading] Got threadId from step 1: ${threadId}`);
                        }

                        // 2. Build references chain
                        const lastEmail = previousEmails[previousEmails.length - 1];

                        // Start with references from last email
                        if (lastEmail.references) {
                            references = lastEmail.references.split(' ').filter(id => id.trim());
                            console.log(`[Threading] Loaded ${references.length} references from last email`);
                        }

                        // Add last email's Message-ID to references
                        if (lastEmail.messageId && !references.includes(lastEmail.messageId)) {
                            references.push(lastEmail.messageId);
                            console.log(`[Threading] Added last email's Message-ID to references`);
                        }

                        // 3. Set In-Reply-To to last email's Message-ID
                        inReplyTo = lastEmail.messageId || undefined;

                        console.log(`[Threading] Step ${stepToSend} threading setup:`);
                        console.log(`[Threading]   threadId: ${threadId || 'NOT SET'}`);
                        console.log(`[Threading]   inReplyTo: ${inReplyTo || 'NOT SET'}`);
                        console.log(`[Threading]   references (${references.length}): ${references.join(', ')}`);
                    } else {
                        console.warn(`[Threading] ⚠️ Step ${stepToSend} but no previous emails found!`);
                    }

                    // Fallback: check campaignContact for threadId
                    if (!threadId && campaignContact.threadId) {
                        threadId = campaignContact.threadId;
                        console.log(`[Threading]   Using threadId from campaignContact: ${threadId}`);
                    }

                    // Validation
                    if (!threadId) {
                        console.error(`[Threading] ❌ ERROR: Step ${stepToSend} has no threadId!`);
                    }
                    if (!inReplyTo) {
                        console.error(`[Threading] ❌ ERROR: Step ${stepToSend} has no inReplyTo!`);
                    }
                }

                // ========================================
                // ✅ SEND EMAIL WITH THREADING
                // ========================================

                let sendResult: {
                    messageId?: string;
                    headerMessageId?: string;
                    threadId?: string;
                };

                if (gmailService) {
                    console.log(`[Threading] Sending via Gmail API for step ${stepToSend}`);

                    const result = await gmailService.send({
                        to: [{ email: contact.email }],
                        subject: subject,
                        html: mailOptions.html || body.replace(/\n/g, '<br>'),
                        text: mailOptions.text,
                        messageId: messageId,
                        inReplyTo: inReplyTo,                           // ✅ Pass inReplyTo
                        references: references.length > 0 ? references : undefined,  // ✅ Pass references array
                        threadId: threadId                              // ✅ CRITICAL: Pass threadId!
                    });

                    if (!result.success) {
                        throw new Error(result.error || 'Failed to send via Gmail API');
                    }

                    sendResult = {
                        messageId: result.messageId,           // Gmail internal ID
                        headerMessageId: result.headerMessageId || messageId,  // RFC822 ID
                        threadId: result.threadId              // ✅ Capture threadId from response
                    };

                    console.log(`[Threading] ✅ Gmail send result:`, {
                        returnedThreadId: result.threadId,
                        requestedThreadId: threadId,
                        threaded: result.threadId === threadId || stepToSend === 1
                    });

                    if (stepToSend > 1 && result.threadId !== threadId) {
                        console.error(`[Threading] ⚠️ WARNING: Gmail returned different threadId!`);
                    }

                } else if (transporter) {
                    // SMTP with threading headers
                    const mailOptions: any = {
                        from: `"${emailAccount.displayName}" <${emailAccount.email}>`,
                        to: contact.email,
                        subject: subject,
                        headers: {
                            'Message-ID': messageId,
                            ...(inReplyTo && { 'In-Reply-To': inReplyTo }),
                            ...(references.length > 0 && { 'References': references.join(' ') })
                        }
                    };

                    if (shouldOptimize) {
                        mailOptions.text = stripHtml(body);
                    } else {
                        mailOptions.html = body.replace(/\n/g, '<br>');
                        mailOptions.text = stripHtml(body);
                    }

                    const sent = await transporter.sendMail(mailOptions);

                    sendResult = {
                        messageId: sent.messageId,
                        headerMessageId: sent.messageId,
                        threadId: undefined  // SMTP doesn't return threadId
                    };
                } else {
                    throw new Error('No email sending method available');
                }

                // ========================================
                // ✅ SAVE WITH ALL THREADING DATA
                // ========================================

                // Build references string for storage
                const referencesForStorage = references.length > 0 ? references.join(' ') : null;

                // Update message IDs map (legacy support)
                messageIds[stepToSend.toString()] = sendResult.headerMessageId || messageId;

                // Calculate next step timing (keep your existing logic)
                const nextStepNumber = stepToSend + 1;
                const nextSequence = campaign.sequences.find(s => s.stepNumber === nextStepNumber);

                let nextScheduledAt = null;
                if (nextSequence) {
                    const waitDays = nextSequence.waitDays || 0;
                    const waitHours = nextSequence.waitHours || 0;
                    const waitMinutes = nextSequence.waitMinutes || 0;
                    const delayMs = (waitDays * 24 * 60 * 60 * 1000) +
                        (waitHours * 60 * 60 * 1000) +
                        (waitMinutes * 60 * 1000);
                    nextScheduledAt = new Date(Date.now() + delayMs);
                }

                // Update campaign contact
                await prisma.campaignContact.update({
                    where: { id: campaignContact.id },
                    data: {
                        currentStep: nextStepNumber,
                        status: nextScheduledAt ? 'active' : 'completed',
                        messageIds: messageIds,
                        lastSentAt: new Date(),
                        nextScheduledAt: nextScheduledAt,
                        // ✅ Store threadId on first email
                        ...(stepToSend === 1 && sendResult.threadId && {
                            threadId: sendResult.threadId
                        })
                    }
                });

                // ✅ Save sent email with ALL threading fields
                const sentEmailRecord = await prisma.sentEmail.create({
                    data: {
                        campaignId,
                        sequenceId: sequence.id,
                        contactId: contact.id,
                        emailAccountId: emailAccount.id,
                        messageId: sendResult.headerMessageId || messageId,  // ✅ Use RFC822 ID
                        trackingId: trackingId,
                        subject: subject,
                        variant: assignedVariant,
                        sentAt: new Date(),
                        // ✅ THREADING FIELDS
                        threadId: sendResult.threadId || threadId,           // ✅ Store threadId
                        gmailMessageId: sendResult.messageId,                // ✅ Store Gmail internal ID
                        stepNumber: stepToSend,                              // ✅ Store step number
                        references: referencesForStorage                     // ✅ Store references chain
                    }
                });

                // Log 'sent' event
                await prisma.campaignEvent.create({
                    data: {
                        campaignId,
                        contactId: contact.id,
                        sentEmailId: sentEmailRecord.id,
                        eventType: 'sent',
                        metadata: {
                            subject,
                            stepNumber: stepToSend,
                            variant: assignedVariant,
                            emailAccountId: emailAccount.id
                        },
                        timestamp: new Date()
                    }
                });

                // Update campaign analytics
                await prisma.campaignAnalytics.upsert({
                    where: { campaignId },
                    create: {
                        campaignId,
                        sentCount: 1,
                        totalContacts: 0
                    },
                    update: {
                        sentCount: { increment: 1 }
                    }
                });

                // Update contact status in original list
                const statusText = stepToSend === 1
                    ? 'Sent Email 1'
                    : `Follow-up ${stepToSend - 1} Sent`;

                await prisma.contact.update({
                    where: { id: contact.id },
                    data: {
                        status: statusText
                    }
                });

                results.push({
                    contactEmail: contact.email,
                    step: stepToSend,
                    variant: assignedVariant,
                    success: true
                });

            } catch (error) {
                console.error(`Error sending to ${campaignContact.contact.email}:`, error);
                results.push({
                    contactEmail: campaignContact.contact.email,
                    error: error instanceof Error ? error.message : 'Unknown error',
                    success: false
                });
            }
        }

        // CHECK COMPLETION: If no more contacts are pending or active, mark campaign as completed
        const remainingContacts = await prisma.campaignContact.count({
            where: {
                campaignId,
                status: { in: ['pending', 'active'] }
            }
        });

        if (remainingContacts === 0) {
            console.log(`[Processor] Campaign ${campaignId} has no more active contacts. Marking as completed.`);
            await prisma.campaign.update({
                where: { id: campaignId },
                data: { status: 'completed' }
            });
        }

        return {
            success: true,
            sent: results.filter(r => r.success).length,
            failed: results.filter(r => !r.success).length,
            results
        };

    } catch (error) {
        console.error('Error processing campaign:', error);
        throw error;
    }
}
