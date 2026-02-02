
import { NextResponse } from 'next/server';
import { DnsService } from '@/lib/services/deliverability/DnsService';

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { domain, selector } = body;

        if (!domain) {
            return NextResponse.json({ error: 'Domain is required' }, { status: 400 });
        }

        const dnsService = new DnsService();
        const results = await dnsService.checkDNS(domain, selector || 'default');

        return NextResponse.json({ results });
    } catch (error) {
        console.error('DNS Check Error:', error);
        return NextResponse.json({ error: 'Failed to check DNS' }, { status: 500 });
    }
}
