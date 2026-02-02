import { NextRequest, NextResponse } from 'next/server';


const AZURE_AD_CLIENT_ID = process.env.AZURE_AD_CLIENT_ID;
// const AZURE_AD_TENANT_ID = process.env.AZURE_AD_TENANT_ID || 'common'; // For multi-tenant apps
const REDIRECT_URI = `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/email-accounts/google-callback`; // Re-using callback page?
// Wait, the callback page in frontend probably handles the code extraction and POSTs to a backend callback.
// Usually google-callback page POSTs to /api/email-accounts/google.
// I should make an outlook-callback page or update google-callback to be generic "oauth-callback".
// For now, let's assume I'll make a generic one or use outlook-callback.
// Let's set REDIRECT_URI to /dashboard/email-accounts/outlook-callback and I will create that page later or checking if I can reuse.

// Actually, let's look at the file structure again.
// src/app/dashboard/email-accounts/google-callback/page.tsx likely exists.
// I should verify if I need to create src/app/dashboard/email-accounts/outlook-callback/page.tsx.
// Let's stick to creating the backend first, using likely path.

const REAL_REDIRECT_URI = `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/email-accounts/outlook-callback`;

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

async function verifyAuth() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return null;
    }
    // Return an object with uid to match existing logic (mapping NextAuth id to uid)
    return { ...session.user, uid: session.user.id };
}

// GET - Initiate Outlook OAuth flow
export async function GET(request: NextRequest) {
    const user = await verifyAuth();
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!AZURE_AD_CLIENT_ID) {
        return NextResponse.json({ error: 'Outlook OAuth not configured (Missing Client ID)' }, { status: 500 });
    }

    const state = Buffer.from(JSON.stringify({ userId: user.uid })).toString('base64');

    // Scopes for SMTP/IMAP access via OAuth
    const scopes = [
        'offline_access',
        'https://outlook.office.com/SMTP.Send',
        'https://outlook.office.com/IMAP.AccessAsUser.All',
        'User.Read'
    ].join(' ');

    const authUrl = new URL('https://login.microsoftonline.com/common/oauth2/v2.0/authorize');
    authUrl.searchParams.set('client_id', AZURE_AD_CLIENT_ID);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('redirect_uri', REAL_REDIRECT_URI);
    authUrl.searchParams.set('response_mode', 'query');
    authUrl.searchParams.set('scope', scopes);
    authUrl.searchParams.set('state', state);

    return NextResponse.json({ success: true, authUrl: authUrl.toString() });
}
