import { NextResponse } from 'next/server';
import { requireAuth, handleAuthError } from '@/lib/server-auth';
import prisma from '@/lib/db';
import { DashboardService } from '@/lib/services/dashboard/DashboardService';

// GET - Dashboard stats
export async function GET(request: Request) {
    try {
        const user = await requireAuth();
        const workspaceId = user.workspaceId;

        // Use DashboardService if available, else implement logic
        // The original code implemented logic directly, let's restore it adaptation to prisma
        // Wait, the original code used `prisma.contact.count` etc.
        // It imported `prisma` but also used `DashboardService` in my previous thought?
        // No, Step 204 showed direct Prisma calls.
        // I will restore the logic.

        // Get counts in parallel
        const [
            totalContacts,
            activeCampaigns,
            totalCampaigns,
            emailAccounts,
            warmingAccounts,
            recentCampaigns,
            emailsSentToday
        ] = await Promise.all([
            // Total contacts
            prisma.contact.count({ where: { workspaceId } }),

            // Active campaigns
            prisma.campaign.count({
                where: { workspaceId, status: 'active' }
            }),

            // Total campaigns
            prisma.campaign.count({ where: { workspaceId } }),

            // Email accounts
            prisma.emailAccount.count({ where: { workspaceId } }),

            // Warming accounts
            prisma.emailAccount.count({
                where: { workspaceId, isWarming: true }
            }),

            // Recent campaigns with stats
            prisma.campaign.findMany({
                where: { workspaceId },
                orderBy: { updatedAt: 'desc' },
                take: 5,
                include: {
                    _count: {
                        select: { contacts: true }
                    }
                }
            }),

            // Emails sent today (from campaign contacts)
            prisma.campaignContact.count({
                where: {
                    campaign: { workspaceId },
                    lastSentAt: {
                        gte: new Date(new Date().setHours(0, 0, 0, 0))
                    }
                }
            })
        ]);

        // Get warmup accounts with details
        const warmupAccountsList = await prisma.emailAccount.findMany({
            where: { workspaceId },
            orderBy: { createdAt: 'desc' },
            take: 5,
            select: {
                id: true,
                email: true,
                isWarming: true,
                warmupDayCount: true,
                connectionStatus: true
            }
        });

        // Transform recent campaigns
        const transformedCampaigns = recentCampaigns.map(campaign => ({
            id: campaign.id,
            name: campaign.name,
            status: campaign.status,
            totalContacts: campaign._count.contacts,
            sentCount: 0, // Would need aggregation
            openedCount: 0,
            repliedCount: 0
        }));

        // Calculate warmup progress (assume 30 days to fully warm)
        const warmupAccounts = warmupAccountsList.map(account => ({
            email: account.email,
            progress: Math.min(100, Math.round((account.warmupDayCount / 30) * 100)),
            status: account.isWarming ? 'warming' : (account.warmupDayCount >= 30 ? 'ready' : 'paused')
        }));

        return NextResponse.json({
            success: true,
            data: {
                stats: {
                    totalContacts,
                    activeCampaigns,
                    totalCampaigns,
                    emailAccounts,
                    warmingAccounts,
                    emailsSentToday
                },
                recentCampaigns: transformedCampaigns,
                warmupAccounts,
                performance: {
                    openRate: 0, // Would need real tracking
                    clickRate: 0,
                    replyRate: 0
                }
            }
        });
    } catch (error) {
        return handleAuthError(error);
    }
}
