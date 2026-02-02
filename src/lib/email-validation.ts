import dns from 'dns';
import { promisify } from 'util';

const resolveMx = promisify(dns.resolveMx);

export interface EmailValidationResult {
    valid: boolean;
    reason?: string;
}

/**
 * Validate email address
 * Checks: syntax, MX records, disposable domains
 */
export async function validateEmail(email: string): Promise<EmailValidationResult> {
    // 1. Syntax check
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        return { valid: false, reason: 'Invalid email syntax' };
    }

    const domain = email.split('@')[1];

    // 2. MX record check (verify domain can receive emails)
    try {
        const addresses = await resolveMx(domain);
        if (!addresses || addresses.length === 0) {
            return { valid: false, reason: 'No MX records found for domain' };
        }
    } catch (error) {
        return { valid: false, reason: 'Domain does not exist or cannot receive emails' };
    }

    // 3. Check disposable/temporary email domains
    const disposableDomains = [
        'tempmail.com', 'guerrillamail.com', '10minutemail.com', 'mailinator.com',
        'throwaway.email', 'trash-mail.com', 'temp-mail.org', 'yopmail.com'
    ];

    if (disposableDomains.includes(domain.toLowerCase())) {
        return { valid: false, reason: 'Disposable email address not allowed' };
    }

    return { valid: true };
}

/**
 * Basic syntax-only validation (faster, use for quick checks)
 */
export function validateEmailSyntax(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}
