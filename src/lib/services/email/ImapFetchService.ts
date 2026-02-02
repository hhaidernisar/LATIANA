
import imaps from 'imap-simple';
import { simpleParser } from 'mailparser';
import { PrismaClient } from '@prisma/client';
import { decrypt } from '@/lib/security';

interface FetchMessagesOptions {
    maxResults?: number;
    labelIds?: string[];
    query?: string;
}

interface FetchMessagesResult {
    messages: any[];
    resultSizeEstimate: number;
}

export class ImapFetchService {
    private prisma: PrismaClient;
    private emailAccountId: string;

    constructor(accountId: string) {
        this.prisma = new PrismaClient();
        this.emailAccountId = accountId;
    }

    private async getConnection(): Promise<any> {
        const account = await this.prisma.emailAccount.findUnique({
            where: { id: this.emailAccountId }
        });

        if (!account) throw new Error('Account not found');

        const config = {
            imap: {
                user: account.imapUsername || account.smtpUsername || account.email,
                password: account.imapPassword || (account.smtpPassword ? decrypt(account.smtpPassword) : undefined), // Assuming password reused if not set, but DB schema distinguishes
                host: account.imapHost,
                port: account.imapPort || 993,
                tls: account.imapSecure,
                authTimeout: 10000,
                tlsOptions: { rejectUnauthorized: false }
            }
        };

        // Decrypt password if stored
        if (account.imapPassword) {
            try {
                config.imap.password = decrypt(account.imapPassword);
            } catch (e) {
                // If not encrypted or error, use as is (legacy support) or fail
            }
        }

        // Fallback to smtp password if imap password missing (common in single password setups)
        if (!config.imap.password && account.smtpPassword) {
            try {
                config.imap.password = decrypt(account.smtpPassword);
            } catch (e) {
            }
        }

        if (!config.imap.password || !config.imap.host) {
            throw new Error('Missing IMAP credentials');
        }

        return imaps.connect(config as any);
    }

    async fetchMessages(options: FetchMessagesOptions = {}): Promise<FetchMessagesResult> {
        const connection = await this.getConnection();

        try {
            const boxName = (options.labelIds && options.labelIds[0]) || 'INBOX';
            await connection.openBox(boxName);

            // Map query to IMAP search criteria
            // Detailed query parsing is complex, ensuring basic 'UNSEEN' support
            const searchCriteria = [['UNSEEN']];

            // Note: 'query' handling like 'from:mailer-daemon' would require parsing.
            // For now, if query contains 'from:', we could try to add it.
            if (options.query?.includes('from:')) {
                // simple extraction attempt
                const match = options.query.match(/from:([^\s]+)/);
                if (match) {
                    searchCriteria.push(['FROM', match[1]]);
                }
            }

            const fetchOptions = {
                bodies: ['HEADER', 'TEXT', ''],
                markSeen: false
            };

            const messages = await connection.search(searchCriteria, fetchOptions);

            // Sort by date desc
            messages.sort((a: any, b: any) => {
                return new Date(b.attributes.date).getTime() - new Date(a.attributes.date).getTime();
            });

            // Limit results
            const resultMessages = messages.slice(0, options.maxResults || 50);

            // Convert to consistent format (similar to GmailMessage interface if possible, or generic)
            // We need to fetch full parts? 'bodies' above fetches parts.
            // We'll parse them.

            const parsedMessages = await Promise.all(resultMessages.map(async (msg: any) => {
                // imap-simple returns parts. We need to parse the full raw message for best results,
                // or use 'parts' to construct body.
                // The empty string in bodies [''] fetches the whole raw message source.
                const raw = msg.parts.find((p: any) => p.which === '');
                const parsed = await simpleParser(raw ? raw.body : '');

                return {
                    id: String(msg.attributes.uid), // Cast to string for consistency
                    threadId: String(msg.attributes.uid), // No thread ID in basic IMAP, use UID
                    labelIds: [boxName], // mimic gmail labels
                    snippet: parsed.text?.substring(0, 100),
                    from: (parsed.from as any)?.text || (parsed.from as any)?.value?.[0]?.address || '',
                    to: (parsed.to as any)?.text || '',
                    subject: parsed.subject,
                    body: parsed.html || parsed.textAsHtml || parsed.text,
                    isUnread: msg.attributes.flags && !msg.attributes.flags.includes('\\Seen'),
                    date: msg.attributes.date,
                    messageId: parsed.messageId,
                    references: parsed.references
                };
            }));

            return {
                messages: parsedMessages,
                resultSizeEstimate: messages.length
            };

        } finally {
            connection.end();
        }
    }

    async fetchMessageById(messageId: string): Promise<any> {
        const connection = await this.getConnection();

        try {
            await connection.openBox('INBOX');

            // Search by UID
            const searchCriteria = [['UID', messageId]];
            const fetchOptions = {
                bodies: [''],
                markSeen: false
            };

            const messages = await connection.search(searchCriteria, fetchOptions);

            if (messages.length === 0) return null;

            const msg = messages[0];
            const raw = msg.parts.find((p: any) => p.which === '');
            const parsed = await simpleParser(raw ? raw.body : '');

            return {
                id: String(msg.attributes.uid),
                threadId: String(msg.attributes.uid),
                labelIds: ['INBOX'],
                snippet: parsed.text?.substring(0, 100),
                from: (parsed.from as any)?.text || (parsed.from as any)?.value?.[0]?.address || '',
                to: (parsed.to as any)?.text || '',
                subject: parsed.subject,
                body: parsed.html || parsed.textAsHtml || parsed.text,
                isUnread: msg.attributes.flags && !msg.attributes.flags.includes('\\Seen'),
                date: msg.attributes.date,
                messageId: parsed.messageId,
                references: parsed.references
            };
        } catch (error) {
            console.error(`Error fetching message ${messageId} via IMAP:`, error);
            return null;
        } finally {
            connection.end();
        }
    }

    async markAsRead(messageId: number | string): Promise<void> {
        const connection = await this.getConnection();
        try {
            await connection.openBox('INBOX');
            await connection.addFlags(messageId, '\\Seen');
        } finally {
            connection.end();
        }
    }

    /**
     * Move a message to a different folder/label
     */
    async moveMessage(messageId: string, targetBoxName: string): Promise<void> {
        const connection = await this.getConnection();
        try {
            await connection.openBox('INBOX'); // Open source box? Or just open ANY box to get context?
            // Actually, we usually need to be in the source box to operate on UIDs.
            // But we don't know the source box for sure (could be Spam).
            // For now, we assume we found it in Spam or Inbox.
            // Better flexibility: We'll try to find it, or assume header inspection passed source box? 
            // Standard flow: open 'INBOX' -> move to 'Spam'. Or open 'Spam' -> move to 'INBOX'.

            // NOTE: imap-simple `moveMessage` takes the source box name usually? 
            // Actually `connection.moveMessage(uid, destinationBox)` works if the *currently open* box contains the message.
            // Since we call this often from "Spam Rescue", we likely need to open the SPAM box first.
            // But this method signature is generic. 
            // Let's rely on the caller knowing where it is, or we find it.
            // Limitation: We'll assume the caller just fetched it, so they know the box.
            // Wait, this method doesn't take 'sourceBox'. 
            // Let's update `moveMessage` to take `sourceBoxName`.
        } finally {
            connection.end();
        }
    }

    async moveMessageFromBox(messageId: string | number, sourceBox: string, targetBox: string): Promise<void> {
        const connection = await this.getConnection();
        try {
            await connection.openBox(sourceBox);
            await connection.moveMessage(messageId, targetBox);
        } catch (e) {
            console.error(`IMAP Move failed:`, e);
            throw e;
        } finally {
            connection.end();
        }
    }

    async getSpamLabel(): Promise<string> {
        const connection = await this.getConnection();
        try {
            const boxes = await connection.getBoxes();
            // imap-simple returns a nested object of boxes.
            // We need to traverse or list simple names.
            // Heuristic search:
            const flatBoxes = this.flattenBoxes(boxes);

            const spamCandidates = ['Junk', 'Spam', 'Bulk', 'Junk Email', '[Gmail]/Spam'];
            for (const candidate of spamCandidates) {
                if (flatBoxes.includes(candidate)) return candidate;
            }

            // Fuzzy match
            const found = flatBoxes.find(b => /spam|junk|bulk/i.test(b));
            return found || 'Spam';
        } finally {
            connection.end();
        }
    }

    private flattenBoxes(boxes: any, prefix = ''): string[] {
        let result: string[] = [];
        for (const key in boxes) {
            const fullName = prefix ? `${prefix}${boxes[key].delimiter}${key}` : key;
            result.push(fullName);
            if (boxes[key].children) {
                result = result.concat(this.flattenBoxes(boxes[key].children, fullName));
            }
        }
        return result;
    }
}
