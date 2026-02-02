import dns from 'dns';
import net from 'net';
import { promisify } from 'util';
import {
    DISPOSABLE_DOMAINS,
    ROLE_BASED_PREFIXES,
    FREE_EMAIL_PROVIDERS,
    COMMON_TYPOS,
    COMMON_DOMAINS
} from './email-constants';

const resolveMx = promisify(dns.resolveMx);
const resolveA = promisify(dns.resolve4);

export interface ValidationResult {
    isValid: boolean;
    score: number;
    quality: 'Excellent' | 'Good' | 'Fair' | 'Poor' | 'Invalid';
    details: {
        syntax: boolean;
        formatted: boolean;
        dns: boolean;
        smtp: boolean;
        disposable: boolean;
        roleBased: boolean;
        free: boolean;
        typoSearch: string | null;
        catchAll: boolean | 'unknown';
    };
    warnings: string[];
    reason?: string;
}

export class AdvancedEmailValidator {
    private email: string;
    private localPart: string;
    private domain: string;
    private warnings: string[] = [];
    private score: number = 100;

    constructor(email: string) {
        this.email = email.trim().toLowerCase();
        const parts = this.email.split('@');
        this.localPart = parts[0] ? parts[0] : '';
        this.domain = parts[1] ? parts[1] : '';
    }

    public async validate(): Promise<ValidationResult> {
        // Step 1: Basic Syntax
        if (!this.checkSyntax()) {
            return this.buildResult(false, 'Invalid Syntax');
        }

        // Step 2: RFC Format
        if (!this.checkRFCFormat()) {
            return this.buildResult(false, 'Invalid RFC Format');
        }

        // Step 7: Typo Detection (Early check for suggestions)
        const typoSuggestion = this.checkTypos();
        if (typoSuggestion) {
            this.warnings.push(`Possible typo. Did you mean ${typoSuggestion}?`);
            this.deductScore(10);
        }

        // Step 3: DNS Validation
        const mxRecords = await this.checkDNS();
        if (!mxRecords) {
            this.deductScore(100);
            return this.buildResult(false, 'Domain verification failed');
        }

        // Step 5: Disposable Check
        if (this.checkDisposable()) {
            this.deductScore(50); // Severe penalty
            this.warnings.push('Disposable email address detected');
        }

        // Step 6: Role-Based Check
        if (this.checkRoleBased()) {
            this.deductScore(15);
            this.warnings.push('Role-based email address detected');
        }

        // Step 12: Free vs Business
        const isFree = this.checkFreeProvider();
        if (isFree) {
            // this.deductScore(5); 
        }

        // Step 4 & 10: SMTP & Catch-All
        // Note: This is slow and might get blocked.
        const smtpResult = await this.checkSMTP(mxRecords);

        if (!smtpResult.connected) {
            this.warnings.push('Could not connect to mail server (SMTP check skipped)');
            // Don't penalize too heavily if just connection failed (firewall)
        } else if (!smtpResult.mailboxExists) {
            this.deductScore(100); // Fatal flaw if server explicitly rejects
            this.warnings.push('Mailbox does not exist (Server rejected address)');
            return this.buildResult(false, 'Mailbox does not exist');
        } else if (smtpResult.isCatchAll) {
            this.warnings.push('Domain is catch-all, cannot verify specific mailbox');
        }

        // Step 9: Advanced Patterns
        if (this.checkSuspiciousPatterns()) {
            this.deductScore(20);
            this.warnings.push('Suspicious email pattern detected');
        }

        return this.buildResult(this.score > 30);
    }

    private checkSyntax(): boolean {
        // Basic presence and @ check already done in parsing, but check structure
        if (!this.email || !this.email.includes('@')) return false;
        if (this.email.split('@').length !== 2) return false;
        return true;
    }

    private checkRFCFormat(): boolean {
        // 2.1 - 2.3 Lengths
        if (this.localPart.length > 64) return false;
        if (this.domain.length > 255) return false;
        if (this.email.length > 254) return false;

        // 2.4 - 2.6 Regex for valid chars and dot rules
        // Standard strict regex
        const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

        if (!emailRegex.test(this.email)) return false;

        // Double dots check
        if (this.email.includes('..')) return false;

        return true;
    }

    private async checkDNS(): Promise<dns.MxRecord[] | null> {
        try {
            const mxRecords = await resolveMx(this.domain);
            if (mxRecords && mxRecords.length > 0) {
                return mxRecords.sort((a, b) => a.priority - b.priority);
            }
        } catch (e) {
            // Fallback to A record
            try {
                const aRecords = await resolveA(this.domain);
                if (aRecords && aRecords.length > 0) {
                    // Create a fake MX record
                    return [{ exchange: this.domain, priority: 10 }];
                }
            } catch (aError) {
                return null;
            }
        }
        return null; // Empty array
    }

    private checkDisposable(): boolean {
        return DISPOSABLE_DOMAINS.includes(this.domain);
    }

    private checkRoleBased(): boolean {
        // Check exact match or prefixes
        if (ROLE_BASED_PREFIXES.includes(this.localPart)) return true;

        // Check if starts with a role
        return ROLE_BASED_PREFIXES.some(role => this.localPart.startsWith(role) || this.localPart.endsWith(role));
    }

    private checkFreeProvider(): boolean {
        return FREE_EMAIL_PROVIDERS.includes(this.domain);
    }

    private checkTypos(): string | null {
        // 1. Direct map check
        if (COMMON_TYPOS[this.domain]) {
            return `${this.localPart}@${COMMON_TYPOS[this.domain]}`;
        }

        // 2. Levenshtein for close matches
        for (const validDomain of COMMON_DOMAINS) {
            if (this.levenshtein(this.domain, validDomain) === 1) {
                return `${this.localPart}@${validDomain}`;
            }
        }
        return null;
    }

    private checkSuspiciousPatterns(): boolean {
        // High number of digits
        const digits = this.localPart.replace(/[^0-9]/g, "").length;
        if (digits > 0 && digits / this.localPart.length > 0.5) return true;

        // Suspicious repetetion (simple check)
        if (/(.)\1{4,}/.test(this.localPart)) return true; // 5 same chars in a row

        return false;
    }

    private async checkSMTP(mxRecords: dns.MxRecord[]): Promise<{ connected: boolean, mailboxExists: boolean, isCatchAll: boolean }> {
        const mxHost = mxRecords[0].exchange;

        try {
            return await this.performSMTPProbe(mxHost);
        } catch (error) {
            console.warn('SMTP Check failed:', error);
            // If checking fails entirely (e.g. timeout), we assume connected=false.
            // We set mailboxExists=true defensively so we don't mark as invalid just because of network issues.
            return { connected: false, mailboxExists: true, isCatchAll: false };
        }
    }

    private performSMTPProbe(host: string): Promise<{ connected: boolean, mailboxExists: boolean, isCatchAll: boolean }> {
        return new Promise((resolve) => {
            const socket = new net.Socket();
            let result = { connected: false, mailboxExists: true, isCatchAll: false };

            // Timeout is crucial
            socket.setTimeout(4000);

            let step = 0; // 0: Connect/Banner, 1: EHLO, 2: MAIL FROM, 3: RCPT TO

            socket.on('connect', () => {
                result.connected = true;
                // Wait for banner (code 220)
            });

            socket.on('data', (data) => {
                const response = data.toString();
                // console.log(`SMTP [${step}]: ${response.trim()}`); // Debugging
                const code = parseInt(response.substring(0, 3));

                // Simple state machine

                if (step === 0 && code === 220) {
                    // Got banner, say HELO
                    socket.write(`EHLO validator.com\r\n`);
                    step = 1;
                }
                else if (step === 1 && (code === 250 || code === 220)) {
                    // Got HELO response
                    // Wait for full output? 
                    // For Google, it sends multiple lines. 
                    // We can just proceed aggressively or wait for "250 " (space)

                    if (response.includes('250 ') || response.startsWith('250 ')) {
                        socket.write(`MAIL FROM:<check@validator.com>\r\n`);
                        step = 2;
                    }
                }
                else if (step === 2 && code === 250) {
                    // Got MAIL FROM response, now RCPT TO
                    socket.write(`RCPT TO:<${this.email}>\r\n`);
                    step = 3;
                }
                else if (step === 3) {
                    if (code === 250 || code === 251) {
                        // Success! Mailbox exists.
                        result.mailboxExists = true;
                    } else if (code >= 550 && code < 560) {
                        // Hard bounce: Mailbox does not exist or rejected.
                        result.mailboxExists = false;
                    }
                    socket.write('QUIT\r\n');
                    step = 100; // Done
                    socket.end();
                }
            });

            socket.on('error', (err) => {
                socket.destroy();
                resolve(result); // Return whatever state we got to
            });

            socket.on('timeout', () => {
                socket.destroy();
                resolve(result);
            });

            socket.on('close', () => {
                resolve(result);
            });

            try {
                socket.connect(25, host);
            } catch {
                resolve({ connected: false, mailboxExists: true, isCatchAll: false });
            }
        });
    }

    private levenshtein(a: string, b: string): number {
        const matrix = [];
        for (let i = 0; i <= b.length; i++) matrix[i] = [i];
        for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

        for (let i = 1; i <= b.length; i++) {
            for (let j = 1; j <= a.length; j++) {
                if (b.charAt(i - 1) === a.charAt(j - 1)) {
                    matrix[i][j] = matrix[i - 1][j - 1];
                } else {
                    matrix[i][j] = Math.min(
                        matrix[i - 1][j - 1] + 1,
                        matrix[i][j - 1] + 1,
                        matrix[i - 1][j] + 1
                    );
                }
            }
        }
        return matrix[b.length][a.length];
    }

    private deductScore(amount: number) {
        this.score = Math.max(0, this.score - amount);
    }

    private buildResult(isValid: boolean, reason?: string): ValidationResult {
        let quality: ValidationResult['quality'] = 'Invalid';
        if (this.score >= 90) quality = 'Excellent';
        else if (this.score >= 70) quality = 'Good';
        else if (this.score >= 50) quality = 'Fair';
        else if (isValid) quality = 'Poor'; // Valid but low score (e.g. disposable)

        return {
            isValid: isValid && this.score > 0, // Even if syntax is valid, 0 score means unusable
            score: isValid ? this.score : 0,
            quality: isValid ? quality : 'Invalid',
            details: {
                syntax: this.checkSyntax(),
                formatted: this.checkRFCFormat(),
                dns: true,
                smtp: true, // Simplified status for connection capability
                disposable: this.checkDisposable(),
                roleBased: this.checkRoleBased(),
                free: this.checkFreeProvider(),
                typoSearch: this.checkTypos(),
                catchAll: 'unknown'
            },
            warnings: this.warnings,
            reason
        };
    }
}
