import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { requireAuth, verifyResourceAccess, isValidUUID } from '@/lib/api-security';

/**
 * GET /api/campaigns
 * List campaigns for authenticated user's workspace
 */
export async function GET(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');

    try {
        const where: Record<string, unknown> = { workspaceId };
        if (status) {
            where.status = status;
        }

        const campaigns = await prisma.campaign.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            include: {
                sequences: {
                    orderBy: { stepNumber: 'asc' }
                },
                contactLists: {
                    include: {
                        list: { select: { id: true, name: true } }
                    }
                },
                emailAccounts: {
                    include: {
                        emailAccount: { select: { id: true, email: true, displayName: true } }
                    }
                },
                analytics: true,
                _count: {
                    select: { contacts: true }
                }
            }
        });

        // Transform for frontend
        const transformedCampaigns = campaigns.map((campaign) => ({
            ...campaign,
            contactListIds: campaign.contactLists.map((cl) => cl.listId),
            emailAccountIds: campaign.emailAccounts.map((ea) => ea.emailAccountId),
            totalContacts: campaign._count.contacts,
            contactLists: campaign.contactLists.map((cl) => cl.list),
            emailAccounts: campaign.emailAccounts.map((ea) => ea.emailAccount),
            sentCount: campaign.analytics?.sentCount || 0,
            openCount: campaign.analytics?.openCount || 0,
            clickCount: campaign.analytics?.clickCount || 0,
            replyCount: campaign.analytics?.replyCount || 0,
            bounceCount: campaign.analytics?.bounceCount || 0,
            _count: undefined
        }));

        return NextResponse.json({ success: true, data: transformedCampaigns });
    } catch (error) {
        console.error('Error fetching campaigns:', error);
        return NextResponse.json({ error: 'Failed to fetch campaigns' }, { status: 500 });
    }
}

/**
 * POST /api/campaigns
 * Create new campaign in user's workspace
 */
export async function POST(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const body = await request.json();

        // Verify contact lists belong to user's workspace
        if (body.contactListIds && body.contactListIds.length > 0) {
            const lists = await prisma.contactList.findMany({
                where: { id: { in: body.contactListIds } },
                select: { id: true, workspaceId: true }
            });

            for (const list of lists) {
                const accessError = verifyResourceAccess(list.workspaceId, workspaceId);
                if (accessError) return accessError;
            }
        }

        // Verify email accounts belong to user's workspace
        if (body.emailAccountIds && body.emailAccountIds.length > 0) {
            const accounts = await prisma.emailAccount.findMany({
                where: { id: { in: body.emailAccountIds } },
                select: { id: true, workspaceId: true }
            });

            for (const account of accounts) {
                const accessError = verifyResourceAccess(account.workspaceId, workspaceId);
                if (accessError) return accessError;
            }
        }

        // --- DUPLICATION LOGIC ---
        if (body.sourceCampaignId) {
            // Verify source campaign existence and access
            const sourceCampaign = await prisma.campaign.findUnique({
                where: { id: body.sourceCampaignId },
                include: {
                    settings: true,
                    sequences: true,
                    emailAccounts: { select: { emailAccountId: true, isPrimary: true, dailyLimit: true } },
                    contactLists: { select: { listId: true } },
                    // parsing contacts separately to avoid massive query if possible, or just copy from lists
                }
            });

            if (!sourceCampaign) {
                return NextResponse.json({ error: 'Source campaign not found' }, { status: 404 });
            }

            // Verify access to source campaign
            const accessError = verifyResourceAccess(sourceCampaign.workspaceId, workspaceId);
            if (accessError) return accessError;

            // Create new campaign based on source
            const campaign = await prisma.campaign.create({
                data: {
                    workspaceId,
                    name: body.name || `${sourceCampaign.name} (Copy)`,
                    status: 'draft',
                    settings: sourceCampaign.settings ? {
                        create: {
                            scheduleTimezone: sourceCampaign.settings.scheduleTimezone,
                            scheduleStart: sourceCampaign.settings.scheduleStart,
                            scheduleEnd: sourceCampaign.settings.scheduleEnd,
                            scheduleDays: sourceCampaign.settings.scheduleDays,
                            dailyLimit: sourceCampaign.settings.dailyLimit,
                            stopOnReply: sourceCampaign.settings.stopOnReply,
                            stopOnBounce: sourceCampaign.settings.stopOnBounce,
                            trackOpens: sourceCampaign.settings.trackOpens,
                            trackClicks: sourceCampaign.settings.trackClicks,
                            autoPauseOnOoo: sourceCampaign.settings.autoPauseOnOoo,
                            includeUnsubscribe: sourceCampaign.settings.includeUnsubscribe,
                            useCustomDomain: sourceCampaign.settings.useCustomDomain,
                            warmupMode: sourceCampaign.settings.warmupMode,
                            minInterval: sourceCampaign.settings.minInterval,
                            sendRate: sourceCampaign.settings.sendRate,
                            optimizeDelivery: sourceCampaign.settings.optimizeDelivery,
                            naturalTiming: sourceCampaign.settings.naturalTiming,
                            evergreen: sourceCampaign.settings.evergreen,
                            ccEmail: sourceCampaign.settings.ccEmail,
                            bccEmail: sourceCampaign.settings.bccEmail,
                            rotatingIps: sourceCampaign.settings.rotatingIps,
                            minTimeGap: sourceCampaign.settings.minTimeGap
                        }
                    } : undefined,
                    analytics: { create: {} }
                }
            });

            // 1. Copy Sequences
            if (sourceCampaign.sequences && sourceCampaign.sequences.length > 0) {
                await prisma.campaignSequence.createMany({
                    data: sourceCampaign.sequences.map(seq => ({
                        campaignId: campaign.id,
                        stepNumber: seq.stepNumber,
                        variantLetter: seq.variantLetter,
                        subject: seq.subject,
                        body: seq.body,
                        waitDays: seq.waitDays,
                        isActive: seq.isActive
                    }))
                });
            }

            // 2. Copy Email Accounts
            if (sourceCampaign.emailAccounts && sourceCampaign.emailAccounts.length > 0) {
                await prisma.campaignEmailAccount.createMany({
                    data: sourceCampaign.emailAccounts.map(acc => ({
                        campaignId: campaign.id,
                        emailAccountId: acc.emailAccountId,
                        isPrimary: acc.isPrimary,
                        dailyLimit: acc.dailyLimit
                    }))
                });
            }

            // 3. Copy Contact Lists
            if (sourceCampaign.contactLists && sourceCampaign.contactLists.length > 0) {
                await prisma.campaignContactList.createMany({
                    data: sourceCampaign.contactLists.map(list => ({
                        campaignId: campaign.id,
                        listId: list.listId
                    }))
                });
            }

            // 4. Deep Copy Contacts (The heavy part)
            // Strategy: Check if we should copy from CampaignContact directly to preserve the exact set of people
            // Even if they were removed from the original lists.
            // YES, duplication should copy the current state of contacts in the campaign.

            // We'll process in chunks to avoid memory issues
            let skip = 0;
            const take = 1000;
            let hasMore = true;

            while (hasMore) {
                const sourceContacts = await prisma.campaignContact.findMany({
                    where: { campaignId: sourceCampaign.id },
                    select: { contactId: true, assignedEmailAccountId: true, variantAssignments: true },
                    take,
                    skip
                });

                if (sourceContacts.length > 0) {
                    await prisma.campaignContact.createMany({
                        data: sourceContacts.map(c => ({
                            campaignId: campaign.id,
                            contactId: c.contactId,
                            status: 'pending', // Reset status
                            currentStep: 1, // Reset step
                            assignedEmailAccountId: c.assignedEmailAccountId, // Keep assignment if any
                            variantAssignments: c.variantAssignments || undefined // Keep variant assignments? Maybe reset. Let's keep for stability.
                        })),
                        skipDuplicates: true
                    });
                    skip += take;
                } else {
                    hasMore = false;
                }
            }

            return NextResponse.json({ success: true, data: campaign });
        }
        // --- END DUPLICATION LOGIC ---

        // Create campaign with server-verified workspaceId
        const campaign = await prisma.campaign.create({
            data: {
                workspaceId,
                name: body.name,
                status: 'draft',
                settings: {
                    create: {
                        scheduleTimezone: body.scheduleTimezone || 'America/New_York',
                        scheduleStart: body.scheduleStart || '09:00',
                        scheduleEnd: body.scheduleEnd || '17:00',
                        scheduleDays: body.scheduleDays || [1, 2, 3, 4, 5],
                        dailyLimit: body.dailyLimit || null,
                        stopOnReply: body.stopOnReply !== false,
                        stopOnBounce: body.stopOnBounce !== false,
                        trackOpens: body.trackOpens !== false,
                        trackClicks: body.trackClicks !== false,
                    }
                },
                analytics: {
                    create: {}
                }
            }
        });

        // Create campaign sequences if provided
        if (body.steps && body.steps.length > 0) {
            await prisma.campaignSequence.createMany({
                data: body.steps.map((step: Record<string, unknown>, index: number) => ({
                    campaignId: campaign.id,
                    stepNumber: index + 1,
                    variantLetter: 'A',
                    subject: step.subject || '',
                    body: step.body || '',
                    waitDays: (step.delayDays as number) || 0,
                    isActive: true,
                }))
            });
        }

        // Link contact lists if provided
        if (body.contactListIds && body.contactListIds.length > 0) {
            await prisma.campaignContactList.createMany({
                data: body.contactListIds.map((listId: string) => ({
                    campaignId: campaign.id,
                    listId
                }))
            });
        }

        // Link email accounts if provided
        if (body.emailAccountIds && body.emailAccountIds.length > 0) {
            await prisma.campaignEmailAccount.createMany({
                data: body.emailAccountIds.map((emailAccountId: string) => ({
                    campaignId: campaign.id,
                    emailAccountId
                }))
            });
        }

        // Copy contacts from contact lists into CampaignContact
        if (body.contactListIds && body.contactListIds.length > 0) {
            const contactsInLists = await prisma.contactListMember.findMany({
                where: {
                    listId: { in: body.contactListIds }
                },
                select: { contactId: true }
            });

            // Get unique contact IDs
            const contactIdSet = new Set(contactsInLists.map((c) => c.contactId));
            const uniqueContactIds = Array.from(contactIdSet);

            if (uniqueContactIds.length > 0) {
                // Chunk implementation
                const chunkSize = 1000;
                for (let i = 0; i < uniqueContactIds.length; i += chunkSize) {
                    const chunk = uniqueContactIds.slice(i, i + chunkSize);
                    await prisma.campaignContact.createMany({
                        data: chunk.map((contactId) => ({
                            campaignId: campaign.id,
                            contactId,
                            status: 'pending',
                            currentStep: 1
                        })),
                        skipDuplicates: true
                    });
                }
            }
        }

        return NextResponse.json({
            success: true,
            data: campaign,
        });
    } catch (error) {
        console.error('Error creating campaign:', error);
        return NextResponse.json({
            error: 'Failed to create campaign',
            details: error instanceof Error ? error.message : String(error)
        }, { status: 500 });
    }
}

/**
 * PUT /api/campaigns
 * Update existing campaign - verify ownership
 */
export async function PUT(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const body = await request.json();
        const { id, contactListIds, emailAccountIds, steps, ...updates } = body;

        if (!id || !isValidUUID(id)) {
            return NextResponse.json({ error: 'Valid campaign ID required' }, { status: 400 });
        }

        // Verify campaign belongs to user's workspace
        const campaign = await prisma.campaign.findUnique({
            where: { id },
            select: { workspaceId: true }
        });

        if (!campaign) {
            return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
        }

        const accessError = verifyResourceAccess(campaign.workspaceId, workspaceId);
        if (accessError) return accessError;

        // Verify contact lists belong to user's workspace
        if (contactListIds && contactListIds.length > 0) {
            const lists = await prisma.contactList.findMany({
                where: { id: { in: contactListIds } },
                select: { id: true, workspaceId: true }
            });

            for (const list of lists) {
                const listAccessError = verifyResourceAccess(list.workspaceId, workspaceId);
                if (listAccessError) return listAccessError;
            }
        }

        // Verify email accounts belong to user's workspace
        if (emailAccountIds && emailAccountIds.length > 0) {
            const accounts = await prisma.emailAccount.findMany({
                where: { id: { in: emailAccountIds } },
                select: { id: true, workspaceId: true }
            });

            for (const account of accounts) {
                const accountAccessError = verifyResourceAccess(account.workspaceId, workspaceId);
                if (accountAccessError) return accountAccessError;
            }
        }

        await prisma.campaign.update({
            where: { id },
            data: updates,
        });

        if (contactListIds) {
            await prisma.campaignContactList.deleteMany({ where: { campaignId: id } });
            if (contactListIds.length > 0) {
                await prisma.campaignContactList.createMany({
                    data: contactListIds.map((listId: string) => ({
                        campaignId: id,
                        listId
                    }))
                });

                // SYNC contacts from these lists into CampaignContact
                const contactsInLists = await prisma.contactListMember.findMany({
                    where: {
                        listId: { in: contactListIds }
                    },
                    select: { contactId: true }
                });

                const contactIdSet = new Set(contactsInLists.map((c) => c.contactId));
                const uniqueContactIds = Array.from(contactIdSet);

                if (uniqueContactIds.length > 0) {
                    const chunkSize = 1000;
                    for (let i = 0; i < uniqueContactIds.length; i += chunkSize) {
                        const chunk = uniqueContactIds.slice(i, i + chunkSize);

                        // We use createMany with skipDuplicates to avoid restarting existing contacts
                        // This relies on @@unique([campaignId, contactId]) in the schema
                        await prisma.campaignContact.createMany({
                            data: chunk.map((contactId) => ({
                                campaignId: id,
                                contactId,
                                status: 'pending',
                                currentStep: 1
                            })),
                            skipDuplicates: true
                        });
                    }
                }
            }
        }

        // Update email account associations if provided
        if (emailAccountIds) {
            await prisma.campaignEmailAccount.deleteMany({ where: { campaignId: id } });
            if (emailAccountIds.length > 0) {
                await prisma.campaignEmailAccount.createMany({
                    data: emailAccountIds.map((emailAccountId: string) => ({
                        campaignId: id,
                        emailAccountId
                    }))
                });
            }
        }

        // Update sequences safely (Upsert pattern)
        if (steps) {
            const existingSequences = await prisma.campaignSequence.findMany({
                where: { campaignId: id },
                select: { id: true }
            });

            const existingIds = new Set(existingSequences.map(s => s.id));
            const incomingIds = new Set(steps.map((s: any) => s.id).filter(Boolean));

            const idsToDelete = existingSequences
                .filter(s => !incomingIds.has(s.id))
                .map(s => s.id);

            if (idsToDelete.length > 0) {
                await prisma.campaignSequence.deleteMany({
                    where: { id: { in: idsToDelete } }
                });
            }

            for (let i = 0; i < steps.length; i++) {
                const step = steps[i];
                const stepData = {
                    stepNumber: i + 1,
                    variantLetter: (step.variantLetter as string) || 'A',
                    subject: step.subject || '',
                    body: step.body || '',
                    waitDays: (step.delayDays as number) || (step.waitDays as number) || 0,
                    isActive: step.isActive !== false,
                    campaignId: id
                };

                if (step.id && existingIds.has(step.id)) {
                    await prisma.campaignSequence.update({
                        where: { id: step.id },
                        data: stepData
                    });
                } else {
                    await prisma.campaignSequence.create({
                        data: stepData
                    });
                }
            }
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error updating campaign:', error);
        return NextResponse.json({ error: 'Failed to update campaign' }, { status: 500 });
    }
}

/**
 * DELETE /api/campaigns
 * Delete campaign - verify ownership
 */
export async function DELETE(request: NextRequest) {
    const { error, workspaceId } = await requireAuth();
    if (error) return error;

    try {
        const { searchParams } = new URL(request.url);
        const id = searchParams.get('id');

        if (!id || !isValidUUID(id)) {
            return NextResponse.json({ error: 'Valid campaign ID required' }, { status: 400 });
        }

        // Verify campaign belongs to user's workspace
        const campaign = await prisma.campaign.findUnique({
            where: { id },
            select: { workspaceId: true }
        });

        if (!campaign) {
            return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
        }

        const accessError = verifyResourceAccess(campaign.workspaceId, workspaceId);
        if (accessError) return accessError;

        // Delete campaign (cascade will handle related records)
        await prisma.campaign.delete({ where: { id } });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting campaign:', error);
        return NextResponse.json({ error: 'Failed to delete campaign' }, { status: 500 });
    }
}
