
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { Settings } from '@/lib/settings/types';
import { requireAuth } from '@/lib/api-security';

const defaultSettings: Settings = {
    profile: {
        name: '',
        email: '',
        timezone: 'America/New_York',
        avatarUrl: '',
    },
    notifications: {
        emailReplies: true,
        emailBounces: true,
        campaignComplete: true,
        warmupReady: true,
        weeklyReport: true,
        productUpdates: false,
    },
    email: {
        defaultSignature: '',
        trackingDomain: '',
        unsubscribeText: 'Unsubscribe from this list',
    },
    workspace: {
        workspaceName: 'My Workspace',
        teamCollaborationEnabled: false,
    },
    security: {
        twoFactorEnabled: false,
    },
};

export async function GET(req: Request) {
    try {
        const { user, error } = await requireAuth();

        if (error || !user) {
            return error || new NextResponse('Unauthorized', { status: 401 });
        }

        const dbUser = await prisma.user.findUnique({
            where: { email: user.email! },
            include: {
                // Assuming we might link UserSettings if relationship existed, 
                // but we defined UserSettings with loose relation via userId string.
            }
        });

        if (!dbUser) {
            return new NextResponse('User not found', { status: 404 });
        }

        const userSettings = await prisma.userSettings.findUnique({
            where: { userId: dbUser.id },
        });

        if (userSettings && userSettings.data) {
            // Merge with defaults to ensure all fields exist if schema evolved
            const merged = { ...defaultSettings, ...(userSettings.data as object) };
            return NextResponse.json({ success: true, data: merged });
        }

        return NextResponse.json({ success: true, data: defaultSettings });
    } catch (error) {
        console.error('Error fetching settings:', error);
        return new NextResponse('Internal Server Error', { status: 500 });
    }
}

export async function PUT(req: Request) {
    try {
        const { user, error } = await requireAuth();

        if (error || !user) {
            return error || new NextResponse('Unauthorized', { status: 401 });
        }

        const body = await req.json();
        const { settings } = body; // Expecting { settings: ... } wrapper from saveAll logic
        // OR { data: ... } from updateSection logic which wraps it differently.
        // Let's check SettingsApi format:
        // saveAll sends { settings }
        // updateSection sends { data } (for section partial) but calls a different route usually /api/settings/[section]
        // But SettingsApi also defines fetch from /api/settings.

        // Wait, SettingsApi calls:
        // saveAll => PUT /api/settings body: { settings }

        if (!settings) {
            return new NextResponse('Missing settings data', { status: 400 });
        }

        const dbUser = await prisma.user.findUnique({
            where: { email: user.email! },
        });

        if (!dbUser) {
            return new NextResponse('User not found', { status: 404 });
        }

        // Upsert settings
        const updated = await prisma.userSettings.upsert({
            where: { userId: dbUser.id },
            create: {
                userId: dbUser.id,
                data: settings as any, // Cast to any or InputJsonValue
            },
            update: {
                data: settings as any,
            },
        });

        return NextResponse.json({ success: true, data: updated.data });
    } catch (error) {
        console.error('Error updating settings:', error);
        return new NextResponse('Internal Server Error', { status: 500 });
    }
}
