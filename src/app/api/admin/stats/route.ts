
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export async function GET(request: Request) {
    try {
        // Simple auth simulation - real app should check admin role
        // const session = await getCurrentUser();
        // if (!session) return new NextResponse('Unauthorized', { status: 401 });

        const [
            contactCount,
            emailAccountCount,
            campaignCount,
            recentContacts,
            recentAccounts,
            recentCampaigns
        ] = await Promise.all([
            prisma.contact.count(),
            prisma.emailAccount.count(),
            prisma.campaign.count(),
            prisma.contact.findMany({
                take: 5,
                orderBy: { createdAt: 'desc' },
                select: { id: true, email: true, firstName: true, lastName: true, status: true, createdAt: true }
            }),
            prisma.emailAccount.findMany({
                take: 5,
                orderBy: { createdAt: 'desc' },
                select: { id: true, email: true, provider: true, isActive: true, connectionStatus: true, createdAt: true }
            }),
            prisma.campaign.findMany({
                take: 5,
                orderBy: { createdAt: 'desc' },
                select: { id: true, name: true, status: true, progress: true, createdAt: true }
            })
        ]);

        return NextResponse.json({
            counts: {
                contacts: contactCount,
                emailAccounts: emailAccountCount,
                campaigns: campaignCount
            },
            recent: {
                contacts: recentContacts,
                emailAccounts: recentAccounts,
                campaigns: recentCampaigns
            },
            dbStatus: 'connected'
        });

    } catch (error: any) {
        console.error('Database stats error:', error);
        return NextResponse.json(
            { error: 'Failed to fetch database stats', dbStatus: 'disconnected' },
            { status: 500 }
        );
    }
}
