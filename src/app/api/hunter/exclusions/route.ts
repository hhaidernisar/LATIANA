
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

export async function GET(request: Request) {
    try {
        const authHeader = request.headers.get('Authorization');
        if (!authHeader?.startsWith('Bearer ')) {
            return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const workspaceId = searchParams.get('workspaceId');

        if (!workspaceId) {
            return NextResponse.json({ success: false, error: 'Workspace ID required' }, { status: 400 });
        }

        const exclusions = await prisma.exclusionDomain.findMany({
            where: { workspaceId },
            orderBy: { domain: 'asc' }
        });

        return NextResponse.json({ success: true, data: exclusions.map(e => e.domain) });

    } catch (error) {
        console.error('Error fetching exclusions:', error);
        return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
    }
}

export async function POST(request: Request) {
    try {
        const authHeader = request.headers.get('Authorization');
        if (!authHeader?.startsWith('Bearer ')) {
            return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json();
        const { workspaceId, domains } = body;

        if (!workspaceId || !Array.isArray(domains)) {
            return NextResponse.json({ success: false, error: 'Invalid request' }, { status: 400 });
        }

        // Bulk create exclusions
        const created = await Promise.all(domains.map(async (domain: string) => {
            const exists = await prisma.exclusionDomain.findUnique({
                where: { workspaceId_domain: { workspaceId, domain } }
            });

            if (exists) return exists;

            return prisma.exclusionDomain.create({
                data: {
                    workspaceId,
                    domain
                }
            });
        }));

        return NextResponse.json({ success: true, data: created });

    } catch (error) {
        console.error('Error adding exclusions:', error);
        return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
    }
}

export async function DELETE(request: Request) {
    try {
        const authHeader = request.headers.get('Authorization');
        if (!authHeader?.startsWith('Bearer ')) {
            return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const domain = searchParams.get('domain');
        const workspaceId = searchParams.get('workspaceId');

        if (!domain || !workspaceId) {
            return NextResponse.json({ success: false, error: 'Domain and Workspace ID required' }, { status: 400 });
        }

        await prisma.exclusionDomain.delete({
            where: { workspaceId_domain: { workspaceId, domain } }
        });

        return NextResponse.json({ success: true });

    } catch (error) {
        console.error('Error deleting exclusion:', error);
        return NextResponse.json({ success: false, error: 'Internal Server Error' }, { status: 500 });
    }
}
