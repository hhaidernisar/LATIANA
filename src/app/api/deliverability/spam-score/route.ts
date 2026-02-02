
import { NextResponse } from 'next/server';
import { SpamScoreService } from '@/lib/services/deliverability/SpamScoreService';

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { subject, body: emailBody } = body;

        if (!subject || !emailBody) {
            // Allow partial checks? No, need both for full score.
            // Or allow just one.
        }

        const service = new SpamScoreService();
        const result = service.calculateSpamScore(subject || '', emailBody || '');

        return NextResponse.json(result);
    } catch (error) {
        console.error('Spam Score Error:', error);
        return NextResponse.json({ error: 'Failed to calculate spam score' }, { status: 500 });
    }
}
