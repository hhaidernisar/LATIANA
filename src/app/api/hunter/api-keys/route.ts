import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

/**
 * GET /api/hunter/api-keys
 * List all Hunter.io API keys for the authenticated user's workspace
 */
export async function GET(request: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const workspaceId = (session.user as any).workspaceId || session.user.id;

        // Fetch API keys (without actual key values for security)
        const apiKeys = await prisma.hunterApiKey.findMany({
            where: { workspaceId },
            orderBy: { addedAt: 'desc' },
            select: {
                id: true,
                hasError: true,
                markedBadAt: true,
                requestCount: true,
                successCount: true,
                errorCount: true,
                remaining: true,
                lastUsed: true,
                addedAt: true,
                // Return masked key for display
                key: true
            }
        });

        // Mask keys (show first 8 and last 6 chars)
        const maskedKeys = apiKeys.map(k => ({
            ...k,
            key: k.key.length > 20
                ? `${k.key.slice(0, 8)}...${k.key.slice(-6)}`
                : k.key
        }));

        return NextResponse.json({ apiKeys: maskedKeys });
    } catch (error: any) {
        console.error('Error fetching Hunter API keys:', error);
        return NextResponse.json(
            { error: 'Internal server error', details: error.message },
            { status: 500 }
        );
    }
}

/**
 * POST /api/hunter/api-keys
 * Add new Hunter.io API keys
 * Body: { keys: string[] }
 */
export async function POST(request: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const workspaceId = (session.user as any).workspaceId || session.user.id;

        // Parse body
        const body = await request.json();
        const { keys } = body;

        if (!keys || !Array.isArray(keys) || keys.length === 0) {
            return NextResponse.json(
                { error: 'API keys array is required' },
                { status: 400 }
            );
        }

        // Validate keys are strings and not empty
        const validKeys = keys.filter(k => typeof k === 'string' && k.trim().length > 0);

        if (validKeys.length === 0) {
            return NextResponse.json(
                { error: 'No valid API keys provided' },
                { status: 400 }
            );
        }

        // Check for duplicates
        const existingKeys = await prisma.hunterApiKey.findMany({
            where: {
                workspaceId,
                key: { in: validKeys }
            }
        });

        const existingKeySet = new Set(existingKeys.map(k => k.key));
        const newKeys = validKeys.filter(k => !existingKeySet.has(k));

        if (newKeys.length === 0) {
            return NextResponse.json(
                { error: 'All keys already exist', added: 0 },
                { status: 400 }
            );
        }

        // Create new keys
        await prisma.hunterApiKey.createMany({
            data: newKeys.map(key => ({
                workspaceId,
                key
            }))
        });

        return NextResponse.json({
            success: true,
            added: newKeys.length,
            duplicates: validKeys.length - newKeys.length
        }, { status: 201 });
    } catch (error: any) {
        console.error('Error adding Hunter API keys:', error);
        return NextResponse.json(
            { error: 'Internal server error', details: error.message },
            { status: 500 }
        );
    }
}

/**
 * PATCH /api/hunter/api-keys
 * Update API key stats (used internally after API calls)
 * Body: { keyId: string, stats: { requestCount?, successCount?, errorCount?, remaining?, hasError?, markedBadAt? } }
 */
export async function PATCH(request: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const workspaceId = (session.user as any).workspaceId || session.user.id;

        // Parse body
        const body = await request.json();
        const { keyId, stats } = body;

        if (!keyId || !stats) {
            return NextResponse.json(
                { error: 'keyId and stats are required' },
                { status: 400 }
            );
        }

        // Verify key exists and belongs to user
        const existingKey = await prisma.hunterApiKey.findUnique({
            where: { id: keyId }
        });

        if (!existingKey) {
            return NextResponse.json({ error: 'API key not found' }, { status: 404 });
        }

        if (existingKey.workspaceId !== workspaceId) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        // Update key
        const updateData: any = { lastUsed: new Date() };

        if (typeof stats.requestCount === 'number') updateData.requestCount = stats.requestCount;
        if (typeof stats.successCount === 'number') updateData.successCount = stats.successCount;
        if (typeof stats.errorCount === 'number') updateData.errorCount = stats.errorCount;
        if (typeof stats.remaining === 'number') updateData.remaining = stats.remaining;
        if (typeof stats.hasError === 'boolean') updateData.hasError = stats.hasError;
        if (stats.markedBadAt) updateData.markedBadAt = new Date(stats.markedBadAt);

        const updatedKey = await prisma.hunterApiKey.update({
            where: { id: keyId },
            data: updateData
        });

        return NextResponse.json({ success: true, key: updatedKey });
    } catch (error: any) {
        console.error('Error updating Hunter API key:', error);
        return NextResponse.json(
            { error: 'Internal server error', details: error.message },
            { status: 500 }
        );
    }
}

/**
 * DELETE /api/hunter/api-keys
 * Delete API key(s)
 * Body: { keyIds: string[] } or { deleteAll: true }
 */
export async function DELETE(request: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const workspaceId = (session.user as any).workspaceId || session.user.id;

        // Parse body
        const body = await request.json();
        const { keyIds, deleteAll } = body;

        if (deleteAll) {
            // Delete all keys for this workspace
            const result = await prisma.hunterApiKey.deleteMany({
                where: { workspaceId }
            });

            return NextResponse.json({
                success: true,
                deleted: result.count
            });
        } else if (keyIds && Array.isArray(keyIds)) {
            // Delete specific keys (verify ownership)
            const result = await prisma.hunterApiKey.deleteMany({
                where: {
                    id: { in: keyIds },
                    workspaceId
                }
            });

            return NextResponse.json({
                success: true,
                deleted: result.count
            });
        } else {
            return NextResponse.json(
                { error: 'Either keyIds array or deleteAll flag is required' },
                { status: 400 }
            );
        }
    } catch (error: any) {
        console.error('Error deleting Hunter API keys:', error);
        return NextResponse.json(
            { error: 'Internal server error', details: error.message },
            { status: 500 }
        );
    }
}
