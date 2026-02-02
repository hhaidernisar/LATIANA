
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { SettingsSection } from '@/lib/settings/types';

export async function PUT(
    req: Request,
    { params }: { params: Promise<{ section: string }> }
) {
    try {
        const session = await getServerSession(authOptions);

        if (!session?.user?.email) {
            return new NextResponse('Unauthorized', { status: 401 });
        }

        const { section } = await params;
        const sectionTyped = section as SettingsSection;
        const body = await req.json();
        const { data } = body; // SettingsApi sends { data: ... }

        if (!data) {
            return new NextResponse('Missing settings data', { status: 400 });
        }

        const user = await prisma.user.findUnique({
            where: { email: session.user.email },
        });

        if (!user) {
            return new NextResponse('User not found', { status: 404 });
        }

        // Get existing settings to merge
        const userSettings = await prisma.userSettings.findUnique({
            where: { userId: user.id },
        });

        let currentData: any = userSettings?.data || {};

        // Merge the new section data
        currentData = {
            ...currentData,
            [sectionTyped]: {
                ...(currentData[sectionTyped] || {}), // existing section data
                ...data, // new updates
            }
        };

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
        console.error('Error updating settings section:', error);
        return new NextResponse('Internal Server Error', { status: 500 });
    }
}
