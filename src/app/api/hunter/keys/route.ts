
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function GET(request: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
        }
        // const workspaceId = (session.user as any).workspaceId || session.user.id;

        const { searchParams } = new URL(request.url);
        const workspaceId = searchParams.get('workspaceId');

        if (!workspaceId) {
            return NextResponse.json({ success: false, error: 'Workspace ID required' }, { status: 400 });
        }

        const keys = await prisma.hunterApiKey.findMany({
            where: { workspaceId },
            orderBy: { addedAt: 'desc' }
        });

        return NextResponse.json({ success: true, data: keys });

    } catch (error) {
        console.error('Error fetching Hunter keys:', error);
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
        const { workspaceId, keys } = body;

        if (!workspaceId || !Array.isArray(keys)) {
            return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
        }

        // Bulk create keys
        const createdKeys = await Promise.all(keys.map(async (keyStr: string) => {
            // Check if exists
            const exists = await prisma.hunterApiKey.findFirst({
                where: { workspaceId, key: keyStr }
            });

            if (exists) return exists;

            return prisma.hunterApiKey.create({
                data: {
                    workspaceId,
                    key: keyStr,
                    addedAt: new Date()
                }
            });
        }));

        return NextResponse.json({ success: true, data: createdKeys });

    } catch (error) {
        console.error('Error adding Hunter keys:', error);
        return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
    }
}

export async function DELETE(request: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');
        const workspaceId = searchParams.get('workspaceId');

        if (!id || !workspaceId) {
            return NextResponse.json({ success: false, error: 'ID and Workspace ID required' }, { status: 400 });
        }

        await prisma.hunterApiKey.deleteMany({
            where: { id, workspaceId }
        });

        return NextResponse.json({ success: true });

    } catch (error) {
        console.error('Error deleting Hunter key:', error);
        return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
    }
}

export async function PATCH(request: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json();
        const { id, updates } = body;

        if (!id || !updates) {
            return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
        }

        const updatedKey = await prisma.hunterApiKey.update({
            where: { id },
            data: updates
        });

        return NextResponse.json({ success: true, data: updatedKey });

    } catch (error) {
        console.error('Error updating Hunter key:', error);
        return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
    }
}
