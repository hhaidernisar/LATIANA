import { NextResponse } from 'next/server';

// Assuming adminDb is set up for server-side firestore. 
// If not, we might need to rely on client-side updating for now or simple mock return.
// Since user has 'firebase/firestore', we can use that on server if we have node-compat, 
// but safer to use just the API logic here and let client update firestore for "Activity Log" to avoid permission complexity on server for now,
// OR we assume we have an authenticated user context passed.

// Implementing the actual API call logic (Mocked for now as per plan, but structured correctly)

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { domain, firstName, lastName, apiKey } = body;

        if (!domain) {
            return NextResponse.json({ error: 'Domain is required' }, { status: 400 });
        }

        // 1. Validate API Key (Mock check)
        if (!apiKey) {
            return NextResponse.json({ error: 'Valid Provider API Key required' }, { status: 401 });
        }

        // 2. Call External Provider (Simulated Hunter.io)
        // const response = await fetch(`https://api.hunter.io/v2/domain-search?domain=${domain}&api_key=${apiKey}`);

        // SIMULATION
        await new Promise(resolve => setTimeout(resolve, 1500)); // 1.5s delay

        const isSuccess = Math.random() > 0.2; // 80% success chance

        if (!isSuccess) {
            return NextResponse.json({ error: 'No results found for this domain.' }, { status: 404 });
        }

        const mockEmails = [
            {
                email: `contact@${domain}`,
                first_name: null,
                last_name: null,
                position: null,
                confidence: 60,
                type: 'generic'
            },
            {
                email: `ceo@${domain}`,
                first_name: 'John',
                last_name: 'Doe',
                position: 'CEO',
                confidence: 95,
                type: 'personal' // Executive
            }
        ];

        if (firstName && lastName) {
            mockEmails.push({
                email: `${firstName[0].toLowerCase()}${lastName.toLowerCase()}@${domain}`,
                first_name: firstName,
                last_name: lastName,
                position: 'Target',
                confidence: 80,
                type: 'personal'
            });
        }

        return NextResponse.json({
            success: true,
            data: mockEmails
        });

    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
