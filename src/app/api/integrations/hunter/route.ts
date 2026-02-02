import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

import crypto from 'crypto';

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'default-key-do-not-use-in-production';
const ALGORITHM = 'aes-256-gcm';

function encrypt(text: string): string {
    if (!text) return '';
    try {
        const iv = crypto.randomBytes(16);
        const key = crypto.scryptSync(ENCRYPTION_KEY, 'salt', 32);
        const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
        let encrypted = cipher.update(text, 'utf8', 'hex');
        encrypted += cipher.final('hex');
        const authTag = cipher.getAuthTag();
        return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
    } catch (error) {
        console.error('Encryption error:', error);
        return '';
    }
}

function decrypt(encryptedText: string): string {
    if (!encryptedText) return '';
    try {
        const parts = encryptedText.split(':');
        if (parts.length !== 3) return encryptedText; // Not encrypted or legacy format

        const [ivHex, authTagHex, encrypted] = parts;
        const iv = Buffer.from(ivHex, 'hex');
        const authTag = Buffer.from(authTagHex, 'hex');
        const key = crypto.scryptSync(ENCRYPTION_KEY, 'salt', 32);
        const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
        decipher.setAuthTag(authTag);
        let decrypted = decipher.update(encrypted, 'hex', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    } catch {
        return '';
    }
}

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function GET(request: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
        }


        const { searchParams } = new URL(request.url);
        const workspaceId = searchParams.get('workspaceId');

        if (!workspaceId) {
            return NextResponse.json({ success: false, error: 'Workspace ID required' }, { status: 400 });
        }

        const integration = await prisma.integration.findUnique({
            where: {
                workspaceId_slug: {
                    workspaceId,
                    slug: 'hunter'
                }
            }
        });

        if (!integration) {
            return NextResponse.json({ success: true, data: { apiKey: '' } });
        }

        const config = integration.config as any;
        const apiKey = decrypt(config?.apiKey || '');

        return NextResponse.json({ success: true, data: { apiKey } });

    } catch (error) {
        console.error('Error fetching Hunter settings:', error);
        return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
    }
}

export async function POST(request: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
        }


        const body = await request.json();
        const { workspaceId, apiKey } = body;

        if (!workspaceId) {
            return NextResponse.json({ success: false, error: 'Workspace ID required' }, { status: 400 });
        }

        const encryptedApiKey = encrypt(apiKey);

        const integration = await prisma.integration.upsert({
            where: {
                workspaceId_slug: {
                    workspaceId,
                    slug: 'hunter'
                }
            },
            update: {
                config: { apiKey: encryptedApiKey },
                isActive: true,
            },
            create: {
                workspaceId,
                slug: 'hunter',
                name: 'Hunter.io',
                config: { apiKey: encryptedApiKey },
                isActive: true,
            }
        });

        return NextResponse.json({ success: true, data: integration });

    } catch (error) {
        console.error('Error saving Hunter settings:', error);
        return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
    }
}
