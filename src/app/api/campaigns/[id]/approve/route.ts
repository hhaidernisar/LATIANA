import { NextRequest, NextResponse } from 'next/server';
import { requireAuth, verifyResourceAccess, isValidUUID } from '@/lib/api-security';
import { CampaignService } from '@/lib/services/campaign/CampaignService';
import { canApproveCampaign } from '@/lib/permissions';
import { UserRole } from '@prisma/client';

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id } = await params;
    const { error, user, workspaceId } = await requireAuth();
    if (error) return error;

    if (!user) {
        return NextResponse.json({ error: 'User not found' }, { status: 401 });
    }

    try {
        const body = await request.json();
        const { action, reason } = body; // action: 'approve' | 'reject'

        if (!id || !isValidUUID(id)) {
            return NextResponse.json({ error: 'Valid campaign ID required' }, { status: 400 });
        }

        // Verify permissions
        // We cast role to UserRole to make TS happy (assuming migration applied & client generated)
        const userRole = (user.role as UserRole) || UserRole.SDR;

        if (!canApproveCampaign(userRole)) {
            return NextResponse.json({ error: 'Insufficient permissions' }, { status: 403 });
        }

        const campaignService = new CampaignService(id);
        const campaign = await campaignService.loadCampaign();

        const accessError = verifyResourceAccess(campaign.workspaceId, workspaceId);
        if (accessError) return accessError;

        if (action === 'approve') {
            await campaignService.approveCampaign(user.id);
            return NextResponse.json({ success: true, message: 'Campaign approved' });
        } else if (action === 'reject') {
            await campaignService.rejectCampaign(user.id, reason || 'No reason provided');
            return NextResponse.json({ success: true, message: 'Campaign rejected' });
        } else {
            return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
        }

    } catch (error) {
        console.error('Error in campaign approval:', error);
        return NextResponse.json({ error: 'Failed to process approval' }, { status: 500 });
    }
}
