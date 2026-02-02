import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { google } from 'googleapis';
import { encrypt } from '@/lib/security';

export async function GET(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
    const { provider } = await params;
    const searchParams = req.nextUrl.searchParams;
    const code = searchParams.get('code');
    const state = searchParams.get('state'); // Should decode to get workspaceId
    const error = searchParams.get('error');

    if (error) {
        return NextResponse.redirect(new URL(`/email-accounts?error=${error}`, req.url));
    }

    if (!code || !state) {
        return NextResponse.json({ error: 'Missing code or state' }, { status: 400 });
    }

    // Decode state (Base64 -> JSON)
    let workspaceId: string;
    try {
        const decodedState = JSON.parse(Buffer.from(state, 'base64').toString());
        workspaceId = decodedState.workspaceId;
    } catch (e) {
        return NextResponse.json({ error: 'Invalid state parameter' }, { status: 400 });
    }

    try {
        let accountId: string | undefined;

        if (provider === 'gmail') {
            const oauth2Client = new google.auth.OAuth2(
                process.env.GOOGLE_CLIENT_ID,
                process.env.GOOGLE_CLIENT_SECRET,
                `${process.env.NEXT_PUBLIC_APP_URL}/api/auth/gmail/callback`
            );

            const { tokens } = await oauth2Client.getToken(code);
            oauth2Client.setCredentials(tokens);

            // Get user profile
            const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
            const userInfo = await oauth2.userinfo.get();
            const email = userInfo.data.email;
            const name = userInfo.data.name || email;

            if (!email) throw new Error('Could not retrieve email address');

            // Save to DB
            // Check if exists update, else create
            const existing = await prisma.emailAccount.findUnique({
                where: { workspaceId_email: { workspaceId, email } }
            });

            const data = {
                workspaceId,
                email,
                displayName: name!,
                provider: 'gmail',
                authType: 'oauth', // Should correspond to schema default if possible, or string
                oauthAccessToken: encrypt(tokens.access_token!),
                oauthRefreshToken: tokens.refresh_token ? encrypt(tokens.refresh_token) : undefined,
                oauthExpiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : undefined,
                connectionStatus: 'connected',
                lastConnectionTest: new Date(),
                lastError: null
            };

            if (existing) {
                // If refreshing logic requires keeping old refresh token if new one not provided:
                if (!tokens.refresh_token && existing.oauthRefreshToken) {
                    data.oauthRefreshToken = existing.oauthRefreshToken; // Keep old one if Google didn't send new one
                }
                const updated = await prisma.emailAccount.update({
                    where: { id: existing.id },
                    data: { ...data, oauthRefreshToken: data.oauthRefreshToken } // Explicitly set it
                });
                accountId = updated.id;
            } else {
                const created = await prisma.emailAccount.create({ data });
                accountId = created.id;
            }

        }
        else if (provider === 'outlook') {
            // Outlook OAuth Logic (Simplified using fetch for now, or use msal-node)
            const tokenUrl = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
            const body = new URLSearchParams({
                client_id: process.env.OUTLOOK_CLIENT_ID!,
                client_secret: process.env.OUTLOOK_CLIENT_SECRET!,
                code,
                redirect_uri: `${process.env.NEXT_PUBLIC_APP_URL}/api/auth/outlook/callback`,
                grant_type: 'authorization_code'
            });

            const response = await fetch(tokenUrl, {
                method: 'POST',
                body,
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
            });

            const tokens = await response.json();
            if (tokens.error) throw new Error(tokens.error_description);

            // Get User Info from Graph API
            const graphRes = await fetch('https://graph.microsoft.com/v1.0/me', {
                headers: { Authorization: `Bearer ${tokens.access_token}` }
            });
            const user = await graphRes.json();

            // Save to DB similar to Gmail
            const email = user.mail || user.userPrincipalName;
            const name = user.displayName;

            const existing = await prisma.emailAccount.findUnique({
                where: { workspaceId_email: { workspaceId, email } }
            });

            const data = {
                workspaceId,
                email,
                displayName: name,
                provider: 'outlook',
                authType: 'oauth',
                oauthAccessToken: encrypt(tokens.access_token),
                oauthRefreshToken: tokens.refresh_token ? encrypt(tokens.refresh_token) : undefined,
                oauthExpiresAt: new Date(Date.now() + tokens.expires_in * 1000),
                connectionStatus: 'connected',
                lastConnectionTest: new Date(),
                lastError: null
            };

            if (existing) {
                const updated = await prisma.emailAccount.update({ where: { id: existing.id }, data });
                accountId = updated.id;
            } else {
                const created = await prisma.emailAccount.create({ data });
                accountId = created.id;
            }
        }
        else {
            return NextResponse.json({ error: 'Unsupported provider' }, { status: 400 });
        }

        return NextResponse.redirect(new URL('/email-accounts?success=true', req.url));

    } catch (error: any) {
        console.error('OAuth Callback Error:', error);
        return NextResponse.redirect(new URL(`/email-accounts?error=${encodeURIComponent(error.message)}`, req.url));
    }
}
