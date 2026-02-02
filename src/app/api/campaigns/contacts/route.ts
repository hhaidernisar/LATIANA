import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { ListHygieneService } from '@/lib/services/hygiene/ListHygieneService';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

// GET - Get contacts for a campaign
export async function GET(request: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const user = { ...session.user, uid: session.user.id };

    const { searchParams } = new URL(request.url);
    const campaignId = searchParams.get('campaignId');
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '50');
    const search = searchParams.get('search') || '';
    const statusParam = searchParams.get('status');
    const statusFilter = statusParam ? statusParam.split(',') : [];

    if (!campaignId) {
        return NextResponse.json({ error: 'Campaign ID required' }, { status: 400 });
    }

    try {
        const [campaignContacts, totalCount] = await Promise.all([
            prisma.campaignContact.findMany({
                where: {
                    campaignId,
                    ...(statusFilter.length > 0 ? { status: { in: statusFilter } } : {}),
                    ...(search ? {
                        OR: [
                            { contact: { email: { contains: search, mode: 'insensitive' } } },
                            { contact: { firstName: { contains: search, mode: 'insensitive' } } },
                            { contact: { lastName: { contains: search, mode: 'insensitive' } } },
                            { contact: { company: { contains: search, mode: 'insensitive' } } },
                        ]
                    } : {})
                },
                skip: (page - 1) * pageSize,
                take: pageSize,
                include: {
                    contact: {
                        select: {
                            id: true,
                            email: true,
                            firstName: true,
                            lastName: true,
                            company: true,
                            jobTitle: true,
                            phone: true,
                            linkedinUrl: true,
                            website: true,
                            customFields: true,
                        }
                    }
                },
                orderBy: { createdAt: 'desc' }
            }),
            prisma.campaignContact.count({
                where: {
                    campaignId,
                    ...(statusFilter.length > 0 ? { status: { in: statusFilter } } : {}),
                    ...(search ? {
                        OR: [
                            { contact: { email: { contains: search, mode: 'insensitive' } } },
                            { contact: { firstName: { contains: search, mode: 'insensitive' } } },
                            { contact: { lastName: { contains: search, mode: 'insensitive' } } },
                            { contact: { company: { contains: search, mode: 'insensitive' } } },
                        ]
                    } : {})
                }
            })
        ]);

        return NextResponse.json({
            success: true,
            data: campaignContacts.map(cc => ({
                ...cc.contact,
                campaignStatus: cc.status,
                currentStep: cc.currentStep,
            })),
            total: totalCount,
            page,
            pageSize,
            totalPages: Math.ceil(totalCount / pageSize)
        });
    } catch (error) {
        console.error('Error fetching campaign contacts:', error);
        return NextResponse.json({ error: 'Failed to fetch contacts' }, { status: 500 });
    }
}

// POST - Add contacts to campaign (evergreen support)
export async function POST(request: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const user = { ...session.user, uid: session.user.id };

    try {
        const body = await request.json();
        const { campaignId, listId } = body;

        if (!campaignId) {
            return NextResponse.json({ error: 'Campaign ID required' }, { status: 400 });
        }

        if (!listId) {
            return NextResponse.json({ error: 'List ID required' }, { status: 400 });
        }

        // Get all contacts from the list
        const contactsInList = await prisma.contactListMember.findMany({
            where: { listId },
            select: { contactId: true }
        });

        if (contactsInList.length === 0) {
            return NextResponse.json({
                success: true,
                message: 'No contacts in list',
                addedCount: 0
            });
        }

        // Get existing campaign contacts to avoid duplicates
        const existingContacts = await prisma.campaignContact.findMany({
            where: { campaignId },
            select: { contactId: true }
        });
        const existingContactIds = new Set(existingContacts.map(c => c.contactId));

        // Filter out contacts already in campaign
        const newContactIds = contactsInList
            .map(c => c.contactId)
            .filter(id => !existingContactIds.has(id));

        if (newContactIds.length === 0) {
            return NextResponse.json({
                success: true,
                message: 'All contacts already in campaign',
                addedCount: 0
            });
        }

        // Fetch active email accounts for this campaign
        const emailAccounts = await prisma.campaignEmailAccount.findMany({
            where: {
                campaignId,
                emailAccount: {
                    isActive: true,
                    // valid connection?
                }
            },
            select: { emailAccountId: true }
        });

        const accountIds = emailAccounts.map(ea => ea.emailAccountId);

        // Initialize Hygiene Service
        // Ideally get workspaceId from User context. For now, assuming campaign -> workspace linkage.
        const campaign = await prisma.campaign.findUnique({
            where: { id: campaignId },
            select: {
                workspaceId: true,
                sequences: {
                    select: { stepNumber: true, variantLetter: true }
                }
            }
        });

        if (!campaign) throw new Error('Campaign not found');

        // Pre-compute available variants per step
        // Map<StepNumber, AvailableVariants[]>
        const variantsPerStep = new Map<number, string[]>();
        campaign.sequences.forEach(seq => {
            const current = variantsPerStep.get(seq.stepNumber) || [];
            if (!current.includes(seq.variantLetter)) {
                current.push(seq.variantLetter);
            }
            variantsPerStep.set(seq.stepNumber, current);
        });

        const hygieneService = new ListHygieneService(campaign.workspaceId);

        // Filter valid contacts using Hygiene Service
        const contactsToAdd: any[] = [];
        let skippedCount = 0;
        let accountIndex = 0;

        for (const contactId of newContactIds) {
            // We need email to check
            const contact = await prisma.contact.findUnique({ where: { id: contactId } });
            if (!contact) continue;

            // Perform Hygiene Check
            const hygiene = await hygieneService.validateContact(contact.email, {
                checkRoles: true,
                checkGlobal: true,
                checkDuplicates: false // We are adding existing contacts, so duplicate check will always fail
            });

            if (hygiene.valid) {
                // Generate Variant Assignments
                const variantAssignments: Record<string, string> = {};
                variantsPerStep.forEach((variants, step) => {
                    const randomVariant = variants[Math.floor(Math.random() * variants.length)];
                    variantAssignments[step.toString()] = randomVariant;
                });

                // Assign Email Account (Round Robin)
                let assignedEmailAccountId = null;
                let emailAccountAssignedAt = null;

                if (accountIds.length > 0) {
                    assignedEmailAccountId = accountIds[accountIndex % accountIds.length];
                    emailAccountAssignedAt = new Date();
                    accountIndex++;
                }

                contactsToAdd.push({
                    campaignId,
                    contactId,
                    status: 'pending',
                    currentStep: 0,
                    variantAssignments, // Save the random assignment
                    assignedEmailAccountId, // Assign account immediately
                    emailAccountAssignedAt
                });
            } else {
                skippedCount++;
                console.log(`[Hygiene] Skipped ${contact.email}: ${hygiene.reason}`);
                // Optionally tag contact as 'risky' or 'invalid' in main DB?
            }
        }

        if (contactsToAdd.length === 0) {
            return NextResponse.json({
                success: true,
                message: `All ${newContactIds.length} new contacts failed hygiene checks.`,
                addedCount: 0,
                skippedCount
            });
        }

        // Add filtered contacts to campaign
        await prisma.campaignContact.createMany({
            data: contactsToAdd,
            skipDuplicates: true
        });

        // Link the list to the campaign if not already linked
        const existingLink = await prisma.campaignContactList.findFirst({
            where: { campaignId, listId }
        });

        if (!existingLink) {
            await prisma.campaignContactList.create({
                data: { campaignId, listId }
            });
        }

        // Get updated total count
        const totalContacts = await prisma.campaignContact.count({
            where: { campaignId }
        });

        return NextResponse.json({
            success: true,
            message: `Added ${newContactIds.length} contacts to campaign`,
            addedCount: newContactIds.length,
            totalContacts
        });
    } catch (error) {
        console.error('Error adding contacts to campaign:', error);
        return NextResponse.json({ error: 'Failed to add contacts' }, { status: 500 });
    }
}

// DELETE - Remove contact from campaign
export async function DELETE(request: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const user = { ...session.user, uid: session.user.id };

    try {
        const { searchParams } = new URL(request.url);
        const campaignId = searchParams.get('campaignId');
        const contactId = searchParams.get('contactId');
        const listId = searchParams.get('listId');

        console.log('[DELETE CampaignContact] Params:', { campaignId, contactId, listId });

        if (!campaignId) {
            return NextResponse.json({ error: 'Campaign ID required' }, { status: 400 });
        }

        // Remove specific contact
        if (contactId) {
            await prisma.campaignContact.deleteMany({
                where: { campaignId, contactId }
            });
            return NextResponse.json({ success: true, message: 'Contact removed' });
        }

        // Remove all contacts from a list
        if (listId) {
            console.log(`[DELETE CampaignContact] Removing list ${listId} from campaign ${campaignId}`);

            // Get contacts in the list
            const contactsInList = await prisma.contactListMember.findMany({
                where: { listId },
                select: { contactId: true }
            });
            const contactIds = contactsInList.map(c => c.contactId);
            console.log(`[DELETE CampaignContact] Found ${contactIds.length} contacts in list`);

            if (contactIds.length > 0) {
                const deleted = await prisma.campaignContact.deleteMany({
                    where: {
                        campaignId,
                        contactId: { in: contactIds }
                    }
                });
                console.log(`[DELETE CampaignContact] Deleted ${deleted.count} campaign contacts`);
            }

            // Remove list link
            const deletedLink = await prisma.campaignContactList.deleteMany({
                where: { campaignId, listId }
            });
            console.log(`[DELETE CampaignContact] Deleted ${deletedLink.count} list links`);

            return NextResponse.json({
                success: true,
                message: `Removed list and ${contactIds.length} contacts`
            });
        }

        return NextResponse.json({ error: 'Contact ID or List ID required' }, { status: 400 });
    } catch (error) {
        console.error('Error removing contact from campaign:', error);
        return NextResponse.json({ error: 'Failed to remove contact' }, { status: 500 });
    }
}

// PATCH - Update contact status
export async function PATCH(request: NextRequest) {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const user = { ...session.user, uid: session.user.id };

    try {
        const body = await request.json();
        const { campaignId, contactId, status, globalStatus } = body;

        if (!campaignId || !contactId) {
            return NextResponse.json({ error: 'Campaign ID and Contact ID required' }, { status: 400 });
        }

        // Update CampaignContact status if provided
        if (status) {
            await prisma.campaignContact.updateMany({
                where: { campaignId, contactId },
                data: { status }
            });
        }

        // Update Global Contact status if provided
        if (globalStatus) {
            // Validate global status
            const validGlobalStatuses = ['active', 'unsubscribed', 'bounced'];
            if (validGlobalStatuses.includes(globalStatus)) {
                await prisma.contact.update({
                    where: { id: contactId },
                    data: { status: globalStatus }
                });
            }

            // If global status is 'unsubscribed' or 'bounced', also update ALL campaign contacts for this user
            if (globalStatus === 'unsubscribed' || globalStatus === 'bounced') {
                await prisma.campaignContact.updateMany({
                    where: { contactId },
                    data: { status: globalStatus }
                });
            }
        }

        return NextResponse.json({ success: true, message: 'Contact status updated' });
    } catch (error) {
        console.error('Error updating contact status:', error);
        return NextResponse.json({ error: 'Failed to update status' }, { status: 500 });
    }
}
