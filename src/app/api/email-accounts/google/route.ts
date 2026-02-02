import { NextRequest, NextResponse } from 'next/server';

import prisma from '@/lib/db';
import { encrypt } from '@/lib/security';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const REDIRECT_URI = `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/email-accounts/google-callback`;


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

// GET - Initiate Google OAuth flow
export async function GET(request: NextRequest) {
    const user = await verifyAuth();
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!GOOGLE_CLIENT_ID) {
        return NextResponse.json({ error: 'Google OAuth not configured' }, { status: 500 });
    }

    const state = Buffer.from(JSON.stringify({ userId: user.uid })).toString('base64');

    const scopes = [
        'https://www.googleapis.com/auth/gmail.modify', // Required for full Gmail API access
        'https://www.googleapis.com/auth/gmail.send',
        'https://www.googleapis.com/auth/userinfo.email',
        'https://www.googleapis.com/auth/userinfo.profile',
    ].join(' ');

    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', GOOGLE_CLIENT_ID);
    authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', scopes);
    authUrl.searchParams.set('access_type', 'offline');
    authUrl.searchParams.set('prompt', 'consent');
    authUrl.searchParams.set('state', state);

    return NextResponse.json({ success: true, authUrl: authUrl.toString() });
}

// POST - Exchange authorization code for tokens
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { code, state } = body;

        if (!code || !state) {
            return NextResponse.json({ error: 'Missing code or state' }, { status: 400 });
        }

        if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
            return NextResponse.json({ error: 'Google OAuth not configured' }, { status: 500 });
        }

        const { userId } = JSON.parse(Buffer.from(state, 'base64').toString());

        // Exchange code for tokens
        const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                client_id: GOOGLE_CLIENT_ID,
                client_secret: GOOGLE_CLIENT_SECRET,
                code,
                grant_type: 'authorization_code',
                redirect_uri: REDIRECT_URI,
            }),
        });

        const tokens = await tokenResponse.json();

        if (tokens.error) {
            console.error('❌ Token exchange failed for user:', userId);
            console.error('Error type:', tokens.error);
            console.error('Error description:', tokens.error_description);
            console.error('Redirect URI used:', REDIRECT_URI);
            console.error('Full error response:', JSON.stringify(tokens, null, 2));

            // Return more helpful error message
            const errorMsg = tokens.error_description || tokens.error || 'Failed to exchange code for tokens';
            return NextResponse.json({
                error: `OAuth Error: ${errorMsg}`,
                details: tokens.error === 'redirect_uri_mismatch'
                    ? `The redirect URI in your request (${REDIRECT_URI}) does not match the authorized redirect URIs in Google Cloud Console`
                    : undefined
            }, { status: 400 });
        }

        // Get user info from Google
        const userInfoResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
            headers: { Authorization: `Bearer ${tokens.access_token}` },
        });
        const userInfo = await userInfoResponse.json();

        // Check if account already exists
        const existingAccount = await prisma.emailAccount.findFirst({
            where: {
                workspaceId: userId,
                email: userInfo.email
            }
        });

        if (existingAccount) {
            // Update existing account with new tokens
            // IMPORTANT: Always update refresh token when provided (fixes invalid_grant on reconnect)
            const updateData: any = {
                oauthAccessToken: encrypt(tokens.access_token),
                oauthExpiresAt: new Date(Date.now() + (tokens.expires_in * 1000)),
                connectionStatus: 'connected',
                lastConnectionTest: new Date(),
                isActive: true, // Reactivate account if it was inactive
            };

            // Only update refresh token if Google returned a new one
            // (Google always returns one when prompt=consent is used)
            if (tokens.refresh_token) {
                updateData.oauthRefreshToken = encrypt(tokens.refresh_token);
                console.log('[OAuth] New refresh token saved for:', userInfo.email);
            } else {
                console.warn('[OAuth] No refresh token returned by Google. This may cause invalid_grant errors later.');
            }

            const updatedAccount = await prisma.emailAccount.update({
                where: { id: existingAccount.id },
                data: updateData
            });

            console.log('[OAuth] Updated account for:', userInfo.email);

            return NextResponse.json({
                success: true,
                data: { id: existingAccount.id, email: userInfo.email, displayName: userInfo.name },
                updated: true,
            });
        }

        // Create new account
        const account = await prisma.emailAccount.create({
            data: {
                workspaceId: userId,
                email: userInfo.email,
                displayName: userInfo.name || userInfo.email,
                provider: 'gmail',
                authType: 'oauth',
                oauthAccessToken: encrypt(tokens.access_token), // Encrypt
                oauthRefreshToken: tokens.refresh_token ? encrypt(tokens.refresh_token) : undefined, // Encrypt
                oauthExpiresAt: new Date(Date.now() + (tokens.expires_in * 1000)),
                dailyLimit: 100,
                sentToday: 0,
                isActive: true,
                isWarming: false,
                warmupDayCount: 0,
                connectionStatus: 'connected',
                lastConnectionTest: new Date(),
            }
        });

        console.log('[OAuth] Created account for:', userInfo.email);


        return NextResponse.json({
            success: true,
            data: {
                id: account.id,
                email: userInfo.email,
                displayName: userInfo.name || userInfo.email,
                provider: 'gmail',
            },
        });
    } catch (error) {
        console.error('Error in Google OAuth:', error);
        return NextResponse.json({ error: 'OAuth failed' }, { status: 500 });
    }
}
