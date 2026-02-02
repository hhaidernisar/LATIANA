import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

/**
 * GET /api/hunter/sessions/[id]
 * Get a specific Hunter.io session with all its results
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        const workspaceId = (session.user as any).workspaceId || session.user.id;

        const { id: sessionId } = await params;

        // Fetch session with results
        const hunterSession = await prisma.hunterSession.findUnique({
            where: { id: sessionId },
            include: {
                results: {
                    orderBy: { createdAt: 'desc' }
                }
            }
        });

        if (!hunterSession) {
            return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }

        // Verify workspace ownership
        if (hunterSession.workspaceId !== workspaceId) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        return NextResponse.json(hunterSession);
    } catch (error: any) {
        console.error('Error fetching Hunter session:', error);
        return NextResponse.json(
            { error: 'Internal server error', details: error.message },
            { status: 500 }
        );
    }
}

/**
 * PATCH /api/hunter/sessions/[id]
 * Update a Hunter.io session
 * Body: { status?, urls?, processedUrls?, failedUrls?, results? }
 */
export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        // Authenticate user
        const authHeader = request.headers.get('authorization');
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const token = authHeader.split('Bearer ')[1];
        const decodedToken = await adminAuth.verifyIdToken(token);
        const workspaceId = decodedToken.uid;

        const { id: sessionId } = await params;

        // Verify session exists and user owns it
        const existingSession = await prisma.hunterSession.findUnique({
            where: { id: sessionId }
        });

        if (!existingSession) {
            return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }

        if (existingSession.workspaceId !== workspaceId) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        // Parse body
        const body = await request.json();
        const { status, urls, processedUrls, failedUrls, results } = body;

        // Build update data
        const updateData: any = {};

        if (status) updateData.status = status;
        if (urls) {
            updateData.urls = urls;
            updateData.totalUrls = urls.length;
        }
        if (processedUrls) {
            updateData.processedUrls = processedUrls;
            updateData.processedCount = processedUrls.length;
        }
        if (failedUrls) {
            updateData.failedUrls = failedUrls;
            updateData.failedCount = failedUrls.length;
        }

        // If adding results, create them
        if (results && Array.isArray(results)) {
            await prisma.hunterResult.createMany({
                data: results.map((result: any) => ({
                    sessionId,
                    domain: result.domain,
                    email: result.email,
                    firstName: result.firstName,
                    lastName: result.lastName,
                    position: result.position,
                    seniority: result.seniority,
                    department: result.department,
                    confidence: result.confidence,
                    phone: result.phone,
                    linkedin: result.linkedin,
                    twitter: result.twitter,
                    isExecutive: result.isExecutive || false
                })),
                skipDuplicates: true
            });

            // Update email counts
            const totalResults = await prisma.hunterResult.count({
                where: { sessionId }
            });
            const executiveResults = await prisma.hunterResult.count({
                where: { sessionId, isExecutive: true }
            });

            updateData.emailsFound = totalResults;
            updateData.executivesFound = executiveResults;
        }

        // Update session
        const updatedSession = await prisma.hunterSession.update({
            where: { id: sessionId },
            data: updateData,
            include: {
                results: {
                    orderBy: { createdAt: 'desc' }
                }
            }
        });

        return NextResponse.json(updatedSession);
    } catch (error: any) {
        console.error('Error updating Hunter session:', error);
        return NextResponse.json(
            { error: 'Internal server error', details: error.message },
            { status: 500 }
        );
    }
}

/**
 * DELETE /api/hunter/sessions/[id]
 * Delete a Hunter.io session and all its results
 */
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        // Authenticate user
        const authHeader = request.headers.get('authorization');
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const token = authHeader.split('Bearer ')[1];
        const decodedToken = await adminAuth.verifyIdToken(token);
        const workspaceId = decodedToken.uid;

        const { id: sessionId } = await params;

        // Verify session exists and user owns it
        const existingSession = await prisma.hunterSession.findUnique({
            where: { id: sessionId }
        });

        if (!existingSession) {
            return NextResponse.json({ error: 'Session not found' }, { status: 404 });
        }

        if (existingSession.workspaceId !== workspaceId) {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }

        // Delete session (results will cascade delete)
        await prisma.hunterSession.delete({
            where: { id: sessionId }
        });

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error('Error deleting Hunter session:', error);
        return NextResponse.json(
            { error: 'Internal server error', details: error.message },
            { status: 500 }
        );
    }
}
