
import { prisma } from '@/lib/db';
import { OpenRouterClient } from '@/lib/services/ai/OpenRouterClient';
import { SmtpSendService } from '@/lib/services/email/SmtpSendService';
import { ImapFetchService } from '@/lib/services/email/ImapFetchService';


export class WarmupConversationService {
    private ai: OpenRouterClient;

    constructor() {
        this.ai = new OpenRouterClient();
    }

    /**
     * Generate a natural email conversation starter.
     */
    async generateConversationStarter(): Promise<{ subject: string; body: string }> {
        const prompt = `Generate a short, professional, and natural email from one business professional to another to start a conversation. 
        It should NOT look like a sales pitch. It should look like a genuine inquiry, follow-up, or networking connection.
        Topics can be: asking for a meeting, checking in on a project, sharing a resource, or introducing a mutual contact.
        Keep it under 100 words.
        Return ONLY valid JSON in this format: { "subject": "...", "body": "..." }`;

        const response = await this.ai.complete(prompt, "You are a helpful assistant that generates JSON.");
        if (!response) {
            return { subject: "Quick question", body: "Hi, just checking in on our previous conversation. Let me know when you're free to chat. Thanks." };
        }

        try {
            // Clean markdown code blocks if present
            const cleanJson = response.replace(/```json/g, '').replace(/```/g, '').trim();
            return JSON.parse(cleanJson);
        } catch (e) {
            console.error('[Warmup] Failed to parse AI response', e);
            return { subject: "Touching base", body: "Hi, I wanted to follow up on the project we discussed. hope all is well." };
        }
    }

    /**
     * Generate a natural reply to an email.
     */
    async generateReply(previousBody: string): Promise<string> {
        const prompt = `Generate a short, natural reply to the following email. 
        The reply should be positive and continue the conversation slightly, or simply acknowledge receipt.
        Keep it under 50 words.
        Email to reply to: "${previousBody}"`;

        const response = await this.ai.complete(prompt);
        return response || "Thanks for the email. I'll get back to you shortly.";
    }

    /**
     * Send a warmup email from one account to another.
     */
    async sendWarmupEmail(senderAccountId: string, recipientEmail: string) {
        const sender = await prisma.emailAccount.findUnique({ where: { id: senderAccountId } });
        if (!sender) throw new Error('Sender account not found');

        const { subject, body } = await this.generateConversationStarter();

        // Use a unique header or body marker to identify warmup emails? 
        // Ideally we track by Message-ID or Database record.
        // We'll add a hidden header if possible, or just track in DB.

        const smtpService = new SmtpSendService(sender);

        // Add a hidden pixel or specific header if SmtpSendService supports custom headers?
        // Our SmtpSendService definition (viewed earlier) takes options. It doesn't seem to support arbitrary headers in the interface, 
        // but let's check references.

        const result = await smtpService.send({
            to: [{ email: recipientEmail }],
            subject: subject,
            html: `<p>${body}</p><div style="display:none; opacity:0; font-size:1px">warmup-id-${Date.now()}</div>`, // Simple marker
            text: body
        });

        // Log the send to DB
        await prisma.emailAccount.update({
            where: { id: senderAccountId },
            data: {
                warmingEmailsSent: { increment: 1 },
                sentToday: { increment: 1 } // Do we count warmup in daily limits? Usually yes.
            }
        });

        return result;
    }

    /**
     * Check inbox of an account for warmup emails and reply to them.
     */
    async handleIncomingWarmup(accountId: string) {
        // This logic needs to identify which emails are "warmup" emails.
        // Since we are sending from our own pool, we can check if the FROM address is one of our other warming accounts.

        // 1. Get all warming emails of the workspace
        const account = await prisma.emailAccount.findUnique({ where: { id: accountId } });
        if (!account) return;

        const allWarmingAccounts = await prisma.emailAccount.findMany({
            where: {
                workspaceId: account.workspaceId,
                isWarming: true,
                id: { not: accountId } // Don't reply to self
            },
            select: { email: true }
        });
        const warmingEmails = new Set(allWarmingAccounts.map(a => a.email));

        // 2. Fetch UNREAD emails
        const imapService = new ImapFetchService(accountId);

        try {
            const { messages } = await imapService.fetchMessages({
                maxResults: 20,
                query: 'UNSEEN'
            });

            for (const msg of messages) {
                // simple check: is sender in our warming pool?
                const fromEmail = msg.from.includes('<') ? msg.from.match(/<([^>]+)>/)[1] : msg.from;

                if (warmingEmails.has(fromEmail)) {
                    console.log(`[Warmup] Found warmup email from ${fromEmail} in account ${account.email}`);

                    // 3. Generate Reply
                    const replyBody = await this.generateReply(msg.snippet || "Hello");

                    // 4. Send Reply
                    const smtpService = new SmtpSendService(account);
                    await smtpService.send({
                        to: [{ email: fromEmail }],
                        subject: `Re: ${msg.subject}`,
                        html: `<p>${replyBody}</p>`,
                        text: replyBody,
                        replyToMessageId: msg.messageId,
                        references: msg.references ? [...msg.references, msg.messageId] : [msg.messageId]
                    });

                    // 5. Mark as read / Archive
                    // Mark as read is automatically handled if we fetched? Or we need to do it explicitly.
                    // ImapFetchService fetchMessages(markSeen: false).
                    // So we must mark it.
                    // But msg.id is UID.
                    await imapService.markAsRead(msg.id);

                    // Ideally we also move to archive to keep inbox clean, but ImapFetchService might not have move().
                    // We'll just mark read for now.
                }
            }
        } catch (error) {
            console.error(`[Warmup] Error handling incoming for ${account.email}:`, error);
        }
    }
}
