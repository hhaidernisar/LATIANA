import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/api-security';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(request: NextRequest) {
    try {
        const { error, user, workspaceId } = await requireAuth();
        if (error) return error;

        const accounts = await prisma.emailAccount.findMany({
            where: {
                workspaceId: workspaceId!,
                isActive: true
            },
            select: {
                id: true,
                email: true,
                provider: true,
                connectionStatus: true
            }
        });

        const formattedAccounts = accounts.map(acc => ({
            id: acc.id,
            email: acc.email,
            provider: acc.provider,
            status: acc.connectionStatus
        }));

        return NextResponse.json({ accounts: formattedAccounts });
    } catch (error: any) {
        console.error('Error fetching accounts:', error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
