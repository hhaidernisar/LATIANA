
import dns from 'dns';
import { promisify } from 'util';

const resolve4 = promisify(dns.resolve4);
const resolveMx = promisify(dns.resolveMx);
const resolve = promisify(dns.resolve);

export interface BlacklistCheckResult {
    domain: string;
    ip: string;
    blacklist: string;
    isListed: boolean;
    details?: string;
    type?: 'IP' | 'DOMAIN';
}

const IP_RBLS = [
    'zen.spamhaus.org',
    'b.barracudacentral.org',
    'bl.spamcop.net',
    'dnsbl.sorbs.net',
    'all.s5h.net'
];

const DOMAIN_DBLS = [
    'dbl.spamhaus.org',
    'multi.surbl.org'
];

export class BlacklistService {
    async checkBlacklists(domain: string): Promise<BlacklistCheckResult[]> {
        const results: BlacklistCheckResult[] = [];

        // 1. Check Domain against DOMAIN_DBLS
        for (const dbl of DOMAIN_DBLS) {
            try {
                const query = `${domain}.${dbl}`;
                await resolve(query);
                results.push({
                    domain,
                    ip: 'N/A',
                    blacklist: dbl,
                    isListed: true,
                    details: 'Domain listed in DBL',
                    type: 'DOMAIN'
                });
            } catch (error: any) {
                if (error.code === 'ENOTFOUND') {
                    results.push({
                        domain,
                        ip: 'N/A',
                        blacklist: dbl,
                        isListed: false,
                        details: 'Domain not listed',
                        type: 'DOMAIN'
                    });
                }
            }
        }

        // 2. Resolve Mail Server IPs (MX Records)
        // We care about the IP that sends email.
        let targetIps: string[] = [];

        try {
            const mxRecords = await resolveMx(domain);
            // Sort by priority
            mxRecords.sort((a, b) => a.priority - b.priority);

            // Take top 2 MX records to avoid too many lookups
            const topMx = mxRecords.slice(0, 2);

            for (const mx of topMx) {
                try {
                    const ips = await resolve4(mx.exchange);
                    if (ips.length > 0) targetIps.push(ips[0]);
                } catch (e) {
                    console.error(`Could not resolve IP for MX ${mx.exchange}`);
                }
            }
        } catch (e) {
            // Fallback to A record if no MX (rare for sending domains, but possible)
            try {
                const ips = await resolve4(domain);
                if (ips.length > 0) targetIps.push(ips[0]);
            } catch (filters) {
                // Ignore
            }
        }

        // Dedupe IPs
        targetIps = Array.from(new Set(targetIps));

        if (targetIps.length === 0) {
            return results; // Only domain checks returned
        }

        // 3. Check IPs against IP_RBLS
        for (const ip of targetIps) {
            const reversedIp = ip.split('.').reverse().join('.');

            for (const rbl of IP_RBLS) {
                try {
                    const query = `${reversedIp}.${rbl}`;
                    await resolve(query);
                    results.push({
                        domain,
                        ip,
                        blacklist: rbl,
                        isListed: true,
                        details: 'IP listed in RBL',
                        type: 'IP'
                    });
                } catch (error: any) {
                    if (error.code === 'ENOTFOUND') {
                        results.push({
                            domain,
                            ip,
                            blacklist: rbl,
                            isListed: false,
                            details: 'IP not listed',
                            type: 'IP'
                        });
                    } else {
                        results.push({
                            domain,
                            ip,
                            blacklist: rbl,
                            isListed: false,
                            details: `Error: ${error.message}`,
                            type: 'IP'
                        });
                    }
                }
            }
        }

        return results;
    }
}
