import { prisma } from '@/lib/db';
import { verifyEmail } from '@/lib/verification';

export interface HygieneResult {
    valid: boolean;
    reason?: string;
    details?: any;
    status: 'valid' | 'invalid' | 'risky' | 'unknown';
}

export class ListHygieneService {
    private workspaceId: string;

    constructor(workspaceId: string) {
        this.workspaceId = workspaceId;
    }

    /**
     * Comprehensive check for a single contact
     */
    async validateContact(email: string, options: { checkGlobal?: boolean; checkRoles?: boolean; checkDuplicates?: boolean } = {}): Promise<HygieneResult> {
        const normalizedEmail = email.toLowerCase().trim();

        // 1. Role-Based Check
        if (options.checkRoles !== false) {
            const roleStatus = this.checkRoleBased(normalizedEmail);
            if (roleStatus) return { valid: false, status: 'invalid', reason: `Role-based email: ${roleStatus}` };
        }

        // 2. Global Blacklist Check
        if (options.checkGlobal !== false) {
            const blacklisted = await prisma.globalBlacklist.findFirst({
                where: { email: normalizedEmail } // Check across entire system or scoped to workspace? User asked for "workspace" usually.
            });
            if (blacklisted) return { valid: false, status: 'invalid', reason: 'Global Blacklist' };
        }

        // 3. Duplicate Check (Workspace Level)
        if (options.checkDuplicates !== false) {
            const duplicate = await prisma.contact.findFirst({
                where: {
                    workspaceId: this.workspaceId,
                    email: normalizedEmail
                }
            });
            if (duplicate) return { valid: false, status: 'risky', reason: 'Duplicate in workspace' };
        }

        // 4. Tech Validation (MX / SMTP / Regex)
        const techStatus = await verifyEmail(normalizedEmail);
        if (techStatus === 'invalid') return { valid: false, status: 'invalid', reason: 'Invalid Domain/MX' };

        return { valid: true, status: 'valid' };
    }

    /**
     * Check for role-based emails (info@, support@, etc.)
     */
    private checkRoleBased(email: string): string | null {
        const roles = [
            'admin', 'support', 'info', 'sales', 'marketing', 'help', 'billing',
            'contact', 'office', 'enquiries', 'jobs', 'careers', 'hr', 'team'
        ];
        const userPart = email.split('@')[0];

        if (roles.includes(userPart)) return userPart;
        return null;
    }

    /**
     * Add to Global Blacklist
     */
    async addToBlacklist(email: string, reason: string) {
        // Upsert to avoid errors
        const existing = await prisma.globalBlacklist.findFirst({ where: { email } });
        if (!existing) {
            await prisma.globalBlacklist.create({
                data: {
                    email: email.toLowerCase(),
                    reason,
                    workspaceId: this.workspaceId // Schema might verify this
                }
            });
        }
    }
}
