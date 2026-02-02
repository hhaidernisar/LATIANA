import dns from 'dns/promises';

export interface ReputationStatus {
    domain: string;
    spf: boolean;
    dkim: boolean;
    dmarc: boolean;
    blacklists: number; // number of blacklists found on
    score: number; // 0-100
}

export class ReputationMonitor {

    /**
     * Check reputation for a given domain using Real DNS.
     */
    static async checkDomain(domain: string): Promise<ReputationStatus> {
        // Remove @ if present
        const cleanDomain = domain.includes('@') ? domain.split('@')[1] : domain;

        const status: ReputationStatus = {
            domain: cleanDomain,
            spf: false,
            dkim: false,
            dmarc: false,
            blacklists: 0,
            score: 50 // Base score
        };

        try {
            const txtRecords = await dns.resolveTxt(cleanDomain);
            const flatRecords = txtRecords.flat();

            // 1. Check SPF
            const spfRecord = flatRecords.find(r => r.startsWith('v=spf1'));
            if (spfRecord) {
                status.spf = true;
                status.score += 20;
            }

            // 2. Check DMARC
            try {
                const dmarcRecords = await dns.resolveTxt(`_dmarc.${cleanDomain}`);
                const hasDmarc = dmarcRecords.flat().some(r => r.startsWith('v=DMARC1'));
                if (hasDmarc) {
                    status.dmarc = true;
                    status.score += 20;
                }
            } catch (e) {
                // No DMARC found
            }

            // 3. Check DKIM (Heuristic: check common selectors)
            // We can't know the exact selector, but we can try common ones.
            const selectors = ['default', 'google', 'selector1', 'k1', 's1', 'private'];
            for (const sel of selectors) {
                try {
                    await dns.resolveTxt(`${sel}._domainkey.${cleanDomain}`);
                    status.dkim = true;
                    status.score += 10;
                    break;
                } catch (e) {
                    // continue
                }
            }

            // 4. Blacklist Check (Simplified DNSBL)
            // Ideally we check the SERVER IP, not the domain. 
            // Checking domain on blacklists (DBL) is possible.
            // Example: zen.spamhaus.org (IP based), dbl.spamhaus.org (Domain based)
            // For now, let's assume 0 blacklists to avoid slow external blocking DNS calls
            // or implement a lightweight check later.

        } catch (error) {
            console.error(`DNS Check failed for ${cleanDomain}:`, error);
        }

        return status;
    }

    /**
     * Get aggregate health score for a batch of accounts
     */
    static async getBatchHealth(domains: string[]) {
        const uniqueDomains = Array.from(new Set(domains.map(d => d.includes('@') ? d.split('@')[1] : d)));
        const results = await Promise.all(uniqueDomains.map(d => this.checkDomain(d)));
        return results;
    }
}
