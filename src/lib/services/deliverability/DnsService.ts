
import dns from 'dns';
import { promisify } from 'util';

const resolveTxt = promisify(dns.resolveTxt);

export interface DnsCheckResult {
    type: 'SPF' | 'DKIM' | 'DMARC';
    status: 'pass' | 'fail' | 'warning' | 'error';
    record?: string;
    details?: string;
}

export class DnsService {
    async checkDNS(domain: string, dkimSelector: string = 'default'): Promise<DnsCheckResult[]> {
        const results: DnsCheckResult[] = [];

        // SPF Check
        try {
            const records = await resolveTxt(domain);
            const spfRecord = records.flat().find(r => r.startsWith('v=spf1'));

            if (spfRecord) {
                let status: 'pass' | 'warning' = 'pass';
                let details = 'SPF record found.';

                if (spfRecord.includes('+all') || spfRecord.includes('?all')) {
                    status = 'warning';
                    details = 'SPF record is too permissive (+all or ?all). Use -all or ~all.';
                } else if (!spfRecord.includes('-all') && !spfRecord.includes('~all')) {
                    status = 'warning';
                    details = 'SPF record should end with -all or ~all.';
                }

                results.push({
                    type: 'SPF',
                    status,
                    record: spfRecord,
                    details
                });
            } else {
                results.push({
                    type: 'SPF',
                    status: 'fail',
                    details: 'No SPF record found.'
                });
            }
        } catch (error: any) {
            results.push({
                type: 'SPF',
                status: 'error',
                details: `Error fetching SPF: ${error.message}`
            });
        }

        // DMARC Check
        try {
            const records = await resolveTxt(`_dmarc.${domain}`);
            const dmarcRecord = records.flat().find(r => r.startsWith('v=DMARC1'));

            if (dmarcRecord) {
                let status: 'pass' | 'warning' = 'pass';
                let details = 'DMARC record found.';

                const pMatch = dmarcRecord.match(/p=([^;\s]+)/);
                const policy = pMatch ? pMatch[1].toLowerCase() : 'unknown';

                if (policy === 'none') {
                    status = 'warning';
                    details = 'DMARC policy is set to "none". Monitoring mode only. Consider "quarantine" or "reject".';
                } else if (policy === 'quarantine') {
                    details = 'DMARC policy is set to "quarantine". Good.';
                } else if (policy === 'reject') {
                    details = 'DMARC policy is set to "reject". Excellent security.';
                } else {
                    status = 'warning';
                    details = `DMARC policy is unknown or missing: "p=${policy}".`;
                }

                results.push({
                    type: 'DMARC',
                    status,
                    record: dmarcRecord,
                    details
                });
            } else {
                results.push({
                    type: 'DMARC',
                    status: 'fail',
                    details: 'No DMARC record found.'
                });
            }
        } catch (error: any) {
            if (error.code === 'ENOTFOUND') {
                results.push({
                    type: 'DMARC',
                    status: 'fail',
                    details: 'No DMARC record found.'
                });
            } else {
                results.push({
                    type: 'DMARC',
                    status: 'error',
                    details: `Error fetching DMARC: ${error.message}`
                });
            }
        }

        // DKIM Check (Requires selector) with Auto-Retry
        const selectorsToTry = [dkimSelector];

        // Add common selectors as fallbacks
        const commonSelectors = [
            'google', 'default', 'k1', 's1', 'private', 'mandrill',
            'smtp', 'mail', 'selector1', '2023', '2024'
        ];

        for (const s of commonSelectors) {
            if (s !== dkimSelector) {
                selectorsToTry.push(s);
            }
        }

        let dkimFound = false;
        let lastError: any = null;

        for (const sel of selectorsToTry) {
            try {
                const records = await resolveTxt(`${sel}._domainkey.${domain}`);
                const dkimRecord = records.flat().find(r => r.startsWith('v=DKIM1') || r.includes('p='));

                if (dkimRecord) {
                    results.push({
                        type: 'DKIM',
                        status: 'pass',
                        record: dkimRecord,
                        details: `DKIM record found (selector: '${sel}').`
                    });
                    dkimFound = true;
                    break; // Stop if we find a working selector
                }
            } catch (error: any) {
                lastError = error;
                // Continue to next selector
            }
        }

        if (!dkimFound) {
            if (lastError && lastError.code !== 'ENOTFOUND') {
                results.push({
                    type: 'DKIM',
                    status: 'error',
                    details: `Error fetching DKIM: ${lastError.message}`
                });
            } else {
                results.push({
                    type: 'DKIM',
                    status: 'fail',
                    details: `No DKIM record found. Checked selectors: ${selectorsToTry.slice(0, 5).join(', ')}...`
                });
            }
        }

        return results;
    }
}
