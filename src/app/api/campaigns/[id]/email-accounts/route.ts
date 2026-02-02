import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { z } from 'zod';

const updateEmailAccountsSchema = z.object({
    emailAccountId: z.string(),
    dailyLimit: z.number().optional()
});

export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session?.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const campaignEmailAccounts = await prisma.campaignEmailAccount.findMany({
            where: { campaignId },
            include: {
                emailAccount: {
                    select: {
                        id: true,
                        email: true,
                        displayName: true,
                        provider: true,
                        dailyLimit: true,
                        sentToday: true
                    }
                }
            }
        });

        // Format to match expected frontend structure (array of email accounts with extra campaign-specific props if needed)
        const accounts = campaignEmailAccounts.map(cea => ({
            ...cea.emailAccount,
            campaignDailyLimit: cea.dailyLimit, // Specific limit for this campaign if we want to expose it
            campaignEmailAccountId: cea.id
        }));

        return NextResponse.json(accounts);
    } catch (error) {
        console.error('Error fetching campaign email accounts:', error);
        return NextResponse.json({ error: 'Failed' }, { status: 500 });
    }
}

export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session?.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await request.json();

        // Handle if body is just `{ emailAccountIds: [...] }` (legacy/bulk assumption)
        if (body.emailAccountIds && Array.isArray(body.emailAccountIds)) {
            const { emailAccountIds } = body;

            // Get existing assignments to preserve settings and calculate diff
            const existingAssignments = await prisma.campaignEmailAccount.findMany({
                where: { campaignId },
                select: { emailAccountId: true }
            });

            const existingIds = existingAssignments.map(ea => ea.emailAccountId);

            // Filter out any null/undefined/empty string IDs from the input
            const validNewIds = (emailAccountIds as string[]).filter(id => id && typeof id === 'string' && id.length > 0);

            // Calculate To Add (New - Existing)
            const toAdd = validNewIds.filter(id => !existingIds.includes(id));

            // Calculate To Remove (Existing - New)
            const toRemove = existingIds.filter(id => !validNewIds.includes(id));

            const operations = [];

            // 1. Remove unselected accounts
            if (toRemove.length > 0) {
                operations.push(
                    prisma.campaignEmailAccount.deleteMany({
                        where: {
                            campaignId,
                            emailAccountId: { in: toRemove }
                        }
                    })
                );
            }

            // 2. Add new accounts
            if (toAdd.length > 0) {
                operations.push(
                    prisma.campaignEmailAccount.createMany({
                        data: toAdd.map(id => ({
                            campaignId,
                            emailAccountId: id,
                            dailyLimit: 50 // Default limit for new assignments
                        }))
                    })
                );
            }

            if (operations.length > 0) {
                await prisma.$transaction(operations);
            }

            return NextResponse.json({ success: true });
        }

        // Single Toggle Add Mode
        let emailAccountId = body.emailAccountId;
        let dailyLimit = body.dailyLimit || 50;

        if (!emailAccountId) {
            return NextResponse.json({ error: 'Missing emailAccountId' }, { status: 400 });
        }

        await prisma.campaignEmailAccount.upsert({
            where: {
                campaignId_emailAccountId: {
                    campaignId,
                    emailAccountId
                }
            },
            create: {
                campaignId,
                emailAccountId,
                dailyLimit
            },
            update: {
                dailyLimit
            }
        });

        return NextResponse.json({ success: true });

    } catch (error) {
        console.error('Error updating campaign email accounts:', error);
        return NextResponse.json({
            error: 'Failed to update email accounts',
            details: error instanceof Error ? error.message : 'Unknown error'
        }, { status: 500 });
    }
}

export async function DELETE(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id: campaignId } = await params;
    const session = await getServerSession(authOptions);
    if (!session?.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const url = new URL(request.url);
    const accountId = url.searchParams.get('accountId');

    if (!accountId) {
        return NextResponse.json({ error: 'Missing accountId' }, { status: 400 });
    }

    try {
        await prisma.campaignEmailAccount.deleteMany({
            where: {
                campaignId,
                emailAccountId: accountId
            }
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error removing email account from campaign:', error);
        return NextResponse.json({ error: 'Failed to remove' }, { status: 500 });
    }
}
