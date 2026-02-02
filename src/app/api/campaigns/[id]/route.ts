import { NextResponse } from 'next/server';
import { requireAuth, handleAuthError } from '@/lib/server-auth';
import { CampaignService, CampaignNotFoundError } from '@/lib/services/campaign/CampaignService';

// GET: Fetch single campaign
export async function GET(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id: campaignId } = await params;
        await requireAuth();

        const campaign = await CampaignService.getCampaignWithDetails(campaignId);
        return NextResponse.json({ success: true, data: campaign });
    } catch (error) {
        if (error instanceof CampaignNotFoundError) {
            return NextResponse.json({ error: error.message }, { status: 404 });
        }
        return handleAuthError(error);
    }
}

// PUT: Update Campaign (Status, Name, etc.)
export async function PUT(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id: campaignId } = await params;
        await requireAuth();

        const body = await request.json();
        const updated = await CampaignService.updateCampaign(campaignId, body);
        return NextResponse.json({ success: true, data: updated });
    } catch (error) {
        return handleAuthError(error);
    }
}

// DELETE: Delete Campaign
export async function DELETE(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id: campaignId } = await params;
        await requireAuth();

        await CampaignService.deleteCampaign(campaignId);
        return NextResponse.json({ success: true });
    } catch (error) {
        return handleAuthError(error);
    }
}
