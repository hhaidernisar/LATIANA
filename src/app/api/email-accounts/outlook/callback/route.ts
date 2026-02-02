import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db';
import crypto from 'crypto';

const AZURE_AD_CLIENT_ID = process.env.AZURE_AD_CLIENT_ID;
const AZURE_AD_CLIENT_SECRET = process.env.AZURE_AD_CLIENT_SECRET;
const REDIRECT_URI = `${process.env.NEXT_PUBLIC_APP_URL}/dashboard/email-accounts/outlook-callback`;

// Encryption setup (Reuse from google/route.ts pattern)
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'default-key-change-in-production';

function encrypt(text: string): string {
    const iv = crypto.randomBytes(16);
    const key = crypto.scryptSync(ENCRYPTION_KEY, 'salt', 32);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { code, state } = body;

        if (!code || !state) {
            return NextResponse.json({ error: 'Missing code or state' }, { status: 400 });
        }

        if (!AZURE_AD_CLIENT_ID || !AZURE_AD_CLIENT_SECRET) {
            return NextResponse.json({ error: 'Outlook OAuth not configured' }, { status: 500 });
        }

        const { userId } = JSON.parse(Buffer.from(state, 'base64').toString());

        // Exchange code for tokens
        const tokenResponse = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                client_id: AZURE_AD_CLIENT_ID,
                client_secret: AZURE_AD_CLIENT_SECRET,
                code,
                redirect_uri: REDIRECT_URI,
                grant_type: 'authorization_code',
            }),
        });

        const tokens = await tokenResponse.json();

        if (tokens.error) {
            console.error('❌ Outlook Token exchange failed for user:', userId, tokens);
            return NextResponse.json({
                error: `OAuth Error: ${tokens.error_description || tokens.error}`,
            }, { status: 400 });
        }

        // Get user info from Graph API
        const userInfoResponse = await fetch('https://graph.microsoft.com/v1.0/me', {
            headers: { Authorization: `Bearer ${tokens.access_token}` },
        });
        const userInfo = await userInfoResponse.json();

        if (userInfo.error) {
            console.error('❌ Failed to fetch Outlook user info:', userInfo.error);
            return NextResponse.json({ error: 'Failed to fetch user info' }, { status: 400 });
        }

        const email = userInfo.mail || userInfo.userPrincipalName; // Outlook often puts email in userPrincipalName

        // Check if account already exists
        const existingAccount = await prisma.emailAccount.findFirst({
            where: {
                workspaceId: userId,
                email: email
            }
        });

        if (existingAccount) {
            // Update existing account
            const updateData: any = {
                oauthAccessToken: encrypt(tokens.access_token),
                oauthExpiresAt: new Date(Date.now() + (tokens.expires_in * 1000)),
                connectionStatus: 'connected',
                lastConnectionTest: new Date(),
            };

            if (tokens.refresh_token) {
                updateData.oauthRefreshToken = encrypt(tokens.refresh_token);
            }

            await prisma.emailAccount.update({
                where: { id: existingAccount.id },
                data: updateData
            });

            return NextResponse.json({
                success: true,
                data: { id: existingAccount.id, email: email, displayName: userInfo.displayName },
                updated: true,
            });
        }

        // Create new account
        const account = await prisma.emailAccount.create({
            data: {
                workspaceId: userId,
                email: email,
                displayName: userInfo.displayName || email,
                provider: 'outlook',
                authType: 'oauth',
                oauthAccessToken: encrypt(tokens.access_token),
                oauthRefreshToken: tokens.refresh_token ? encrypt(tokens.refresh_token) : undefined,
                oauthExpiresAt: new Date(Date.now() + (tokens.expires_in * 1000)),
                dailyLimit: 100,
                sentToday: 0,
                isActive: true,
                isWarming: false,
                connectionStatus: 'connected',
                lastConnectionTest: new Date(),
            }
        });

        return NextResponse.json({
            success: true,
            data: {
                id: account.id,
                email: email,
                displayName: userInfo.displayName,
                provider: 'outlook',
            },
        });

    } catch (error) {
        console.error('Error in Outlook OAuth:', error);
        return NextResponse.json({ error: 'OAuth failed' }, { status: 500 });
    }
}
