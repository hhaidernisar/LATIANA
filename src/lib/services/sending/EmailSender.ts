import nodemailer from 'nodemailer';
import crypto from 'crypto';
import { decrypt } from '@/lib/security';
import { prisma } from '@/lib/db';

const SPINTAX_PATTERN = /\{\{(.+?)\}\}/g;

export class EmailSender {

    static processSpintax(text: string): string {
        return text.replace(SPINTAX_PATTERN, (match, content) => {
            if (content.includes('|')) {
                const options = content.split('|');
                return options[Math.floor(Math.random() * options.length)];
            }
            return match;
        });
    }

    static stripHtml(html: string): string {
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

    static replaceVariables(text: string, contact: any, senderName?: string): string {
        // Build Data Map
        const data: Record<string, any> = {
            firstName: contact.firstName,
            lastName: contact.lastName,
            email: contact.email,
            company: contact.company,
            jobTitle: contact.jobTitle,
            position: contact.jobTitle, // alias
            phone: contact.phone,
            website: contact.website,
            yourEmailName: senderName || '',
            yourName: senderName || '' // alias
        };

        if (contact.customFields) {
            Object.entries(contact.customFields).forEach(([key, value]) => {
                data[`custom.${key}`] = value;
            });
        }

        // Variable Replacement logic
        // Matches {{key}} or {{key|fallback}} AND {key} or {key|fallback}
        // Using a function to handle replacement logic
        const replacer = (match: string, p1: string, p2: string | undefined) => {
            const key = p1.trim(); // extracted key
            const fallback = p2 ? p2.trim() : '';

            // Check if key exists in data
            // We use case-insensitive check for standard keys if possible, or strict for custom?
            // Let's standardise keys in data to matches?
            // Actually, let's look up directly.

            // Allow loose match for standard keys
            const foundKey = Object.keys(data).find(k => k.toLowerCase() === key.toLowerCase());

            if (foundKey) {
                const val = data[foundKey];
                return (val !== null && val !== undefined && val !== '') ? String(val) : fallback;
            }

            // Case for custom fields specifically if not found above (e.g. strict match required?)
            // data map already includes custom.fields

            // If key is NOT found in data, it might be Spintax (e.g. {{Hi|Hello}})
            // If it looks like Spintax (has pipes and wasn't a known variable), we SHOULD return original match
            // BUT wait, our regex expects {{key|fallback}}.
            // Spintax {{A|B}} looks exactly like {{key|fallback}}.
            // If 'A' is not a variable, we treat it as Spintax.
            return match;
        };

        // Standardize double-brace first (Standard)
        // Regex: {{ ([^}|]+) (?: \| ([^}]+) )? }}
        let processed = text.replace(/\{\{([^}|]+)(?:\|([^}]+))?\}\}/g, replacer);

        // Then Single braces (User request)
        // Regex: { ([^}|]+) (?: \| ([^}]+) )? }
        // We must be careful not to break double braces if we ran them first?
        // Actually, since we already processed double braces, valid ones are gone.
        // Remaining {{...}} are likely Spintax.
        // Single braces {foo} shouldn't trigger on {{foo}} if {{foo}} matches.
        processed = processed.replace(/\{([^}|]+)(?:\|([^}]+))?\}/g, (match, p1, p2) => {
            // Avoid matching double braces partially
            // But 'text' has already been processed for double braces.
            // So if {{foo}} was left behind (because it's spintax), does {foo} match simple brace? 
            // no, {{foo}} contains {foo}.
            // So we should strictly look for single brace ignoring doubles?
            // Regex lookbehind/ahead? 
            // Easier: just ensure it's not preceded/followed by another brace?
            // or rely on replacer logic: if we find a variable, replace it.
            return replacer(match, p1, p2);
        });

        // FINALLY run Spintax
        return this.processSpintax(processed);
    }

    static async sendEmail(
        emailAccountId: string,
        contact: any,
        rawSubject: string,
        rawBody: string,
        campaignId?: string,
        variant: string = 'A',
        sequenceId?: string,
        replyToMessageId?: string
    ) {
        // 1. Fetch Account
        const emailAccount = await prisma.emailAccount.findUnique({
            where: { id: emailAccountId }
        });
        if (!emailAccount) throw new Error('Email Account not found');

        // 2. Prepare Content
        const senderName = emailAccount.displayName || emailAccount.email.split('@')[0];
        // Handle Subject Prefix for Replies
        let subject = this.replaceVariables(rawSubject, contact, senderName);
        if (replyToMessageId && !subject.toLowerCase().startsWith('re:')) {
            subject = `Re: ${subject}`;
        }

        let body = this.replaceVariables(rawBody, contact, senderName);

        // Append Unsubscribe (if campaign settings say so - simplified check for now)
        if (campaignId) {
            const unsubscribeUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'}/unsubscribe?contact=${contact.id}&campaign=${campaignId}`;
            body += `\n\n---\n<p style="font-size: 11px; color: #888;">If you no longer wish to receive these emails, you can <a href="${unsubscribeUrl}">unsubscribe here</a>.</p>`;
        }

        // Tracking Pixel
        const trackingId = crypto.randomUUID();
        if (campaignId) {
            const tid = Buffer.from(trackingId).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
            const pixelUrl = `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3001'}/api/track/open/${tid}`;
            body += `<img src="${pixelUrl}" width="1" height="1" style="display:none;" alt="" />`;
        }

        // Generate Message-ID
        // Note: For replies, we still generate a NEW messageId, but we link it via In-Reply-To
        const messageId = `<${crypto.randomUUID()}@${emailAccount.email.split('@')[1] || 'mail.com'}>`;
        let info: any = {};
        let threadId: string | undefined;

        try {
            if (emailAccount.authType === 'oauth' && emailAccount.provider === 'gmail') {
                const { GmailSendService } = await import('@/lib/services/email/GmailSendService');
                const service = new GmailSendService(emailAccount);
                const res = await service.send({
                    to: [{ email: contact.email }],
                    subject,
                    html: body, // Body is already HTML from the editor
                    text: this.stripHtml(body),
                    messageId,
                    replyToMessageId, // Gmail Service handles this
                    references: replyToMessageId ? [replyToMessageId] : undefined
                });
                if (!res.success) throw new Error(res.error);
                info = { messageId: res.headerMessageId || messageId };
                threadId = res.threadId;

            } else {
                const smtpPassword = emailAccount.smtpPassword ? decrypt(emailAccount.smtpPassword) : '';
                const transporter = nodemailer.createTransport({
                    host: emailAccount.smtpHost!,
                    port: emailAccount.smtpPort!,
                    secure: emailAccount.smtpSecure,
                    auth: { user: emailAccount.smtpUsername || emailAccount.email, pass: smtpPassword }
                });

                const headers: any = { 'Message-ID': messageId };
                if (replyToMessageId) {
                    headers['In-Reply-To'] = replyToMessageId;
                    headers['References'] = replyToMessageId;
                }

                info = await transporter.sendMail({
                    from: `"${emailAccount.fromName || emailAccount.displayName}" <${emailAccount.email}>`,
                    to: contact.email,
                    subject,
                    html: body, // Body is already HTML from the editor
                    text: this.stripHtml(body),
                    headers
                });
            }
        } catch (error: any) {
            console.error(`[EmailSender] Failed: ${error.message}`);
            throw error;
        }

        const finalMessageId = info?.messageId || messageId;

        // Log to DB
        const sentEmail = await prisma.sentEmail.create({
            data: {
                campaignId,
                emailAccountId: emailAccount.id,
                contactId: contact.id,
                subject,
                type: campaignId ? 'campaign' : 'system',
                variant,
                messageId: finalMessageId,
                trackingId,
                sentAt: new Date(),
                sequenceId,
                threadId // Compatible if added to schema
            }
        });

        // Update Account Stats
        await prisma.emailAccount.update({
            where: { id: emailAccount.id },
            data: { sentToday: { increment: 1 } }
        });

        return { success: true, messageId: finalMessageId, sentEmailId: sentEmail.id, threadId };
    }
}
