
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { BatchUpdateRequest } from '@/lib/settings/types';

export async function PUT(req: Request) {
    try {
        const session = await getServerSession(authOptions);

        if (!session?.user?.email) {
            return new NextResponse('Unauthorized', { status: 401 });
        }

        const body: BatchUpdateRequest = await req.json();
        const { updates } = body;

        if (!updates || !Array.isArray(updates)) {
            return new NextResponse('Invalid batch request', { status: 400 });
        }

        const user = await prisma.user.findUnique({
            where: { email: session.user.email },
        });

        if (!user) {
            return new NextResponse('User not found', { status: 404 });
        }

        // Get existing
        const userSettings = await prisma.userSettings.findUnique({
            where: { userId: user.id },
        });

        let currentData: any = userSettings?.data || {};

        // Apply all updates
        for (const update of updates) {
            const { section, data } = update;
            currentData = {
                ...currentData,
                [section]: {
                    ...(currentData[section] || {}),
                    ...data,
                }
            };
        }

        // Upsert
        const updated = await prisma.userSettings.upsert({
            where: { userId: user.id },
            create: {
                userId: user.id,
                data: currentData,
            },
            update: {
                data: currentData,
            },
        });

        return NextResponse.json({ success: true, data: updated.data });

    } catch (error) {
        console.error('Error batch updating settings:', error);
        return new NextResponse('Internal Server Error', { status: 500 });
    }
}
