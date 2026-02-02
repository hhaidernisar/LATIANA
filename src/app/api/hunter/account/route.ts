import { NextResponse } from 'next/server';

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const apiKey = searchParams.get('api_key');

    if (!apiKey) {
        return NextResponse.json({ error: 'Missing api_key' }, { status: 400 });
    }

    try {
        const response = await fetch(`https://api.hunter.io/v2/account?api_key=${apiKey}`, {
            headers: { 'Content-Type': 'application/json' }
        });

        const data = await response.json();

        return NextResponse.json(data, { status: response.status });
    } catch (error) {
        return NextResponse.json({ error: 'Internal Server Error', details: String(error) }, { status: 500 });
    }
}
