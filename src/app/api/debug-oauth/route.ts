import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db';
import crypto from 'crypto';

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'default-key-change-in-production';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

function decrypt(encryptedText: string): string {
    if (!encryptedText) return 'EMPTY';
    try {
        const parts = encryptedText.split(':');
        if (parts.length !== 3) return 'INVALID_FORMAT';

        const [ivHex, authTagHex, encrypted] = parts;
        const iv = Buffer.from(ivHex, 'hex');
        const authTag = Buffer.from(authTagHex, 'hex');

        const key = crypto.scryptSync(ENCRYPTION_KEY, 'salt', 32);

        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(authTag);

        let decrypted = decipher.update(encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    } catch (e: any) {
        return `DECRYPT_FAILED: ${e.message}`;
    }
}

export async function GET(request: NextRequest) {
    try {
        const accounts = await prisma.emailAccount.findMany({
            where: { authType: 'oauth' },
        });

        const results = [];

        for (const account of accounts) {
            const result: any = {
                email: account.email,
                id: account.id,
                status: account.connectionStatus,
                provider: account.provider,
                hasAccessToken: !!account.oauthAccessToken,
                hasRefreshToken: !!account.oauthRefreshToken,
                expiresAt: account.oauthExpiresAt,
            };

            // Decrypt tokens
            let refreshToken = null;
            if (account.oauthRefreshToken) {
                const decrypted = decrypt(account.oauthRefreshToken);
                result.refreshTokenDecrypted = decrypted.startsWith('DECRYPT_FAILED') ? decrypted : `OK (len=${decrypted.length})`;
                if (!decrypted.startsWith('DECRYPT_FAILED') && decrypted !== 'EMPTY') {
                    refreshToken = decrypted;
                }
            } else {
                result.refreshTokenDecrypted = 'MISSING';
            }

            // Test Refresh
            if (refreshToken) {
                try {
                    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                        body: new URLSearchParams({
                            client_id: GOOGLE_CLIENT_ID || '',
                            client_secret: GOOGLE_CLIENT_SECRET || '',
                            refresh_token: refreshToken,
                            grant_type: 'refresh_token',
                        }),
                    });

                    const tokenData = await tokenResponse.json();
                    if (tokenData.error) {
                        result.refreshTest = { success: false, error: tokenData };
                    } else {
                        result.refreshTest = { success: true, gotNewAccessToken: !!tokenData.access_token };
                    }
                } catch (e: any) {
                    result.refreshTest = { success: false, error: e.message };
                }
            } else {
                result.refreshTest = { success: false, error: 'No valid refresh token' };
            }

            results.push(result);
        }

        return NextResponse.json({ success: true, accounts: results });

    } catch (error: any) {
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
