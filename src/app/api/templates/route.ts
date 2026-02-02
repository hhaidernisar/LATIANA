import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, isValidUUID } from '@/lib/api-security';
import { TemplateService } from '@/lib/services/templates/TemplateService';

/**
 * GET /api/templates
 * List templates for authenticated user's workspace
 */
export async function GET(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category') || undefined;

    try {
        const templates = await TemplateService.getTemplates(workspaceId, category);
        return NextResponse.json({ success: true, data: templates });
    } catch (error) {
        console.error('Error fetching templates:', error);
        return NextResponse.json({ error: 'Failed to fetch templates' }, { status: 500 });
    }
}

/**
 * POST /api/templates
 * Create template in user's workspace
 */
export async function POST(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const body = await request.json();
        const template = await TemplateService.createTemplate(workspaceId, body);
        return NextResponse.json({ success: true, data: template });
    } catch (error) {
        console.error('Error creating template:', error);
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Failed to create template' }, { status: 400 });
    }
}

/**
 * PUT /api/templates
 * Update template - verify ownership
 */
export async function PUT(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const body = await request.json();
        const { id, ...updates } = body;

        if (!id || !isValidUUID(id)) {
            return NextResponse.json({ error: 'Valid template ID required' }, { status: 400 });
        }

        await TemplateService.updateTemplate(id, workspaceId, updates);
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error updating template:', error);
        return NextResponse.json({ error: 'Failed to update template' }, { status: 500 });
    }
}

/**
 * DELETE /api/templates
 * Delete template - verify ownership
 */
export async function DELETE(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');

        if (!id || !isValidUUID(id)) {
            return NextResponse.json({ error: 'Valid template ID required' }, { status: 400 });
        }

        await TemplateService.deleteTemplate(id, workspaceId);
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting template:', error);
        return NextResponse.json({ error: 'Failed to delete template' }, { status: 500 });
    }
}

