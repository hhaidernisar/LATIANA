import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api-security';
import { PrismaClient } from '@prisma/client';
import { GmailActionService } from '@/lib/services/email/GmailActionService';
import { getSocket } from '@/lib/socket';

const prisma = new PrismaClient();

/**
 * POST /api/unified-inbox/actions
 * Perform bulk actions on emails (archive, delete, spam, star, label)
 */
export async function POST(request: NextRequest) {
    try {
        // Authenticate user
        const { error, user, workspaceId } = await requireAuth();
        if (error) return error;

        const body = await request.json();
        const { action, messageIds, accountId, labelIds, star } = body;

        // Validate input
        if (!action || !messageIds || !Array.isArray(messageIds) || !accountId) {
            return NextResponse.json(
                { error: 'action, messageIds (array), and accountId are required' },
                { status: 400 }
            );
        }

        // Verify account belongs to user
        const account = await prisma.emailAccount.findFirst({
            where: {
                id: accountId,
                workspaceId: workspaceId!,
                provider: 'gmail',
                isActive: true
            }
        });

        if (!account) {
            return NextResponse.json({ error: 'Account not found' }, { status: 404 });
        }

        const actionService = new GmailActionService(accountId);
        let results;

        // Perform the requested action
        switch (action) {
            case 'archive':
                results = await actionService.archiveMessages(messageIds);
                break;

            case 'unarchive':
                results = await actionService.unarchiveMessages(messageIds);
                break;

            case 'delete':
                results = await actionService.deleteMessages(messageIds);
                break;

            case 'spam':
                results = await actionService.markAsSpam(messageIds);
                break;

            case 'star':
                if (typeof star !== 'boolean') {
                    await actionService.cleanup();
                    return NextResponse.json(
                        { error: 'star parameter (boolean) is required for star action' },
                        { status: 400 }
                    );
                }
                results = await actionService.starMessages(messageIds, star);
                break;

            case 'apply-labels':
                if (!labelIds || !Array.isArray(labelIds)) {
                    await actionService.cleanup();
                    return NextResponse.json(
                        { error: 'labelIds (array) is required for apply-labels action' },
                        { status: 400 }
                    );
                }
                results = await actionService.applyLabels(messageIds, labelIds);
                break;

            case 'remove-labels':
                if (!labelIds || !Array.isArray(labelIds)) {
                    await actionService.cleanup();
                    return NextResponse.json(
                        { error: 'labelIds (array) is required for remove-labels action' },
                        { status: 400 }
                    );
                }
                results = await actionService.removeLabels(messageIds, labelIds);
                break;

            case 'permanent-delete':
                results = await actionService.permanentlyDelete(messageIds);
                break;

            default:
                await actionService.cleanup();
                return NextResponse.json(
                    { error: `Unknown action: ${action}` },
                    { status: 400 }
                );
        }

        await actionService.cleanup();

        // EMIT EVENT: Actions Performed
        try {
            const io = getSocket();
            if (io) {
                // Emit bulk update event to the workspace
                io.to(`workspace:${workspaceId}`).emit('email:update', {
                    action,
                    messageIds,
                    accountId,
                    success: true
                });
            }
        } catch (e) {
            console.error('[ActionsAPI] Failed to emit email:update', e);
        }

        // Count successes and failures
        const successCount = results.filter(r => r.success).length;
        const failureCount = results.filter(r => !r.success).length;

        return NextResponse.json({
            success: true,
            results,
            summary: {
                total: messageIds.length,
                succeeded: successCount,
                failed: failureCount
            }
        });
    } catch (error: any) {
        console.error('Error performing action:', error);
        return NextResponse.json(
            { error: error.message || 'Failed to perform action' },
            { status: 500 }
        );
    }
}

/**
 * GET /api/unified-inbox/actions/labels
 * Get available Gmail labels for an account
 */
export async function GET(request: NextRequest) {
    try {
        // Authenticate user
        const { error, user, workspaceId } = await requireAuth();
        if (error) return error;

        const searchParams = request.nextUrl.searchParams;
        const accountId = searchParams.get('accountId');

        if (!accountId) {
            return NextResponse.json({ error: 'accountId is required' }, { status: 400 });
        }

        // Verify account belongs to user
        const account = await prisma.emailAccount.findFirst({
            where: {
                id: accountId,
                workspaceId: workspaceId!,
                provider: 'gmail',
                isActive: true
            }
        });

        if (!account) {
            return NextResponse.json({ error: 'Account not found' }, { status: 404 });
        }

        const actionService = new GmailActionService(accountId);
        const labels = await actionService.getLabels();
        await actionService.cleanup();

        return NextResponse.json({ labels });
    } catch (error: any) {
        console.error('Error fetching labels:', error);
        return NextResponse.json(
            { error: error.message || 'Failed to fetch labels' },
            { status: 500 }
        );
    }
}
