import { NextRequest, NextResponse } from 'next/server';

import prisma from '@/lib/db';
import { encrypt } from '@/lib/security';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

async function verifyAuth() {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return null;
    }
    return { ...session.user, uid: session.user.id };
}

// GET - Get single email account
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const user = await verifyAuth();
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const { id } = await params;
        const account = await prisma.emailAccount.findFirst({
            where: { id, workspaceId: user.uid }
        });

        if (!account) {
            return NextResponse.json({ error: 'Account not found' }, { status: 404 });
        }

        return NextResponse.json({ success: true, data: account });
    } catch (error) {
        console.error('Error fetching account:', error);
        return NextResponse.json({ error: 'Failed to fetch account' }, { status: 500 });
    }
}

// PUT - Update single email account
export async function PUT(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const user = await verifyAuth();
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const { id } = await params;
        const body = await request.json();

        // Verify account belongs to user
        const existing = await prisma.emailAccount.findFirst({
            where: { id, workspaceId: user.uid }
        });

        if (!existing) {
            return NextResponse.json({ error: 'Account not found' }, { status: 404 });
        }

        // Build update data - only allow specific fields
        const allowedFields = [
            'displayName', 'fromName', 'signature', 'dailyLimit', 'sendRate',
            'isActive', 'isWarming', 'warmupTargetReply', 'warmupGradualIncrease',
            'warmupMaxDaily', 'scheduleData', 'language', 'dateFormat', 'timezone',
            'trackingDomain', 'imapHost', 'imapPort', 'imapUsername',
            'smtpHost', 'smtpPort', 'smtpUsername', 'imapSecure', 'smtpSecure'
        ];

        const updateData: Record<string, unknown> = {};
        for (const field of allowedFields) {
            if (body[field] !== undefined) {
                updateData[field] = body[field];
            }
        }

        // Handle password encryption
        if (body.imapPassword) {
            updateData.imapPassword = encrypt(body.imapPassword);
        }
        if (body.smtpPassword) {
            updateData.smtpPassword = encrypt(body.smtpPassword);
        }

        const account = await prisma.emailAccount.update({
            where: { id },
            data: updateData
        });

        return NextResponse.json({ success: true, data: account });
    } catch (error) {
        console.error('Error updating account:', error);
        return NextResponse.json({ error: 'Failed to update account' }, { status: 500 });
    }
}

// DELETE - Delete single email account
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const user = await verifyAuth();
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const { id } = await params;

        // Verify account belongs to user
        const existing = await prisma.emailAccount.findFirst({
            where: { id, workspaceId: user.uid }
        });

        if (!existing) {
            return NextResponse.json({ error: 'Account not found' }, { status: 404 });
        }

        // Check if account has campaigns
        const campaignCount = await prisma.campaignEmailAccount.count({
            where: { emailAccountId: id }
        });

        if (campaignCount > 0) {
            // Deactivate instead of delete to preserve campaign data
            await prisma.emailAccount.update({
                where: { id },
                data: { isActive: false, connectionStatus: 'deactivated' }
            });
            return NextResponse.json({
                success: true,
                message: 'Account deactivated (has associated campaigns)',
                deactivated: true
            });
        }

        // Delete account if no campaigns
        await prisma.emailAccount.delete({ where: { id } });
        return NextResponse.json({ success: true, deleted: true });
    } catch (error) {
        console.error('Error deleting account:', error);
        return NextResponse.json({ error: 'Failed to delete account' }, { status: 500 });
    }
}
