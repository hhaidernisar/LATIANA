import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { NotificationService } from '@/lib/services/notification/NotificationService';

export async function GET(req: Request) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Attempt to get workspaceId from session
    // Adjust logic based on your actual session structure
    const workspaceId = (session.user as any).workspaceId || (session.user as any).activeWorkspaceId;

    if (!workspaceId) {
        // Fallback: If no workspace in session, return empty or error?
        // User should likely have a workspace.
        return NextResponse.json({ error: 'No workspace active' }, { status: 400 });
    }

    const { searchParams } = new URL(req.url);
    const limit = parseInt(searchParams.get('limit') || '50');

    const notifications = await NotificationService.getAll(workspaceId, session.user.id, limit);
    return NextResponse.json(notifications);
}

export async function PUT(req: Request) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const workspaceId = (session.user as any).workspaceId || (session.user as any).activeWorkspaceId;
    if (!workspaceId) return NextResponse.json({ error: 'No workspace active' }, { status: 400 });

    await NotificationService.markAllAsRead(workspaceId, session.user.id);
    return NextResponse.json({ success: true });
}
