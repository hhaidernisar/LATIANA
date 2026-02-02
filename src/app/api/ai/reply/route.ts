
import { NextResponse } from 'next/server';
import { generateSmartReply } from '@/lib/ai-service';
// import { verifyAuth } from '@/lib/auth';

export async function POST(request: Request) {
    try {
        // Simple auth check (expand as needed)
        // const authHeader = request.headers.get('Authorization');
        // if (!authHeader) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

        const { messages } = await request.json();

        if (!messages || !Array.isArray(messages)) {
            return NextResponse.json({ error: 'Invalid messages format' }, { status: 400 });
        }

        const reply = await generateSmartReply(messages);

        if (!reply) {
            return NextResponse.json({ error: 'Failed to generate reply' }, { status: 500 });
        }

        return NextResponse.json({ reply });
    } catch (error) {
        console.error('API Error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
