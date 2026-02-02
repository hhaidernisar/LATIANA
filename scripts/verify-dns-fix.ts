
import { DnsService } from '../src/lib/services/deliverability/DnsService';

const service = new DnsService();

async function testDomain(domain: string, selector: string = 'default') {
    console.log(`\n--- Testing ${domain} (Initial selector: ${selector}) ---`);
    const results = await service.checkDNS(domain, selector);
    console.log(JSON.stringify(results, null, 2));
}

// google.com uses 'google' selector usually.
// if we pass 'default', it should fail first then fallback to 'google' and succeed.
testDomain('google.com', 'default');
