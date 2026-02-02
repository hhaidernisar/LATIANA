
import { prisma } from '@/lib/db';
import { LeadAssignmentService } from '@/lib/services/contact/LeadAssignmentService';
import { sanitizeInput, isValidEmail } from '@/lib/api-security';

export class ContactService {
    /**
     * Helper to normalize emails for duplicate detection (handling aliases)
     */
    static getCanonicalEmail(email: string): string {
        if (!email) return '';
        const lower = email.toLowerCase();
        const [local, domain] = lower.split('@');
        if (!domain) return lower;

        const providers = ['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'protonmail.com'];

        if (providers.includes(domain)) {
            const cleanLocal = local.split('+')[0];
            return `${cleanLocal}@${domain}`;
        }

        return lower;
    }

    /**
     * Create a single contact
     */
    static async createContact(workspaceId: string, data: any) {
        const { email, firstName, lastName, company, jobTitle, phone, linkedinUrl, website, customFields, tags, listId } = data;

        if (!email || !isValidEmail(email)) {
            throw new Error('Valid email is required');
        }

        const emailLower = email.toLowerCase();
        const canonicalEmail = this.getCanonicalEmail(emailLower);

        // Duplicate Check
        const existingContact = await prisma.contact.findFirst({
            where: {
                workspaceId,
                OR: [
                    { email: emailLower },
                    { email: canonicalEmail }
                ]
            }
        });

        if (existingContact) {
            const error: any = new Error('Contact with this email (or alias) already exists');
            error.statusCode = 409;
            error.existingId = existingContact.id;
            throw error;
        }

        const assignedTo = await LeadAssignmentService.assignLead(workspaceId);

        const contact = await prisma.contact.create({
            data: {
                workspaceId,
                email: emailLower,
                firstName: firstName ? sanitizeInput(firstName) : null,
                lastName: lastName ? sanitizeInput(lastName) : null,
                company: company ? sanitizeInput(company) : null,
                jobTitle: jobTitle ? sanitizeInput(jobTitle) : null,
                phone: phone ? sanitizeInput(phone) : null,
                linkedinUrl: linkedinUrl ? sanitizeInput(linkedinUrl) : null,
                website: website ? sanitizeInput(website) : null,
                customFields: customFields || {},
                tags: tags || [],
                status: 'active',
                source: 'manual',
                assignedTo
            },
        });

        if (listId) {
            await prisma.contactListMember.create({
                data: {
                    contactId: contact.id,
                    listId,
                }
            });
            await this.syncToCampaigns(contact.id, listId);
        }

        return contact;
    }

    /**
     * Update a contact
     */
    static async updateContact(contactId: string, data: any) {
        const allowedFields = ['email', 'firstName', 'lastName', 'company', 'jobTitle', 'phone', 'linkedinUrl', 'website', 'tags', 'status'];
        const updates: Record<string, unknown> = {};

        allowedFields.forEach(field => {
            if (data[field] !== undefined) {
                if (field === 'email') {
                    if (!isValidEmail(data[field])) return;
                    updates[field] = data[field].toLowerCase();
                } else {
                    updates[field] = typeof data[field] === 'string' ? sanitizeInput(data[field]) : data[field];
                }
            }
        });

        // Merge custom fields logic requires fetching existing first usually, 
        // but here we can rely on the caller or do a fetch if needed.
        // The controller implementation fetched existing to merge.
        // Let's assume data.customFields is the *delta* or *new set*.
        // To be safe and match controller, we should fetch current customFields if merging is requested.

        if (data.customFields) {
            const current = await prisma.contact.findUnique({ where: { id: contactId }, select: { customFields: true } });
            if (current) {
                const existingCustomFields = (current.customFields as Record<string, unknown>) || {};
                updates.customFields = {
                    ...existingCustomFields,
                    ...data.customFields,
                };
            }
        }

        return prisma.contact.update({
            where: { id: contactId },
            data: updates,
        });
    }

    /**
     * Delete contacts
     */
    static async deleteContacts(workspaceId: string, ids?: string[], deleteAll: boolean = false) {
        if (deleteAll) {
            return prisma.contact.deleteMany({ where: { workspaceId } });
        }

        if (ids && ids.length > 0) {
            return prisma.contact.deleteMany({
                where: {
                    id: { in: ids },
                    workspaceId // Security check implicit
                }
            });
        }
    }

    /**
     * Bulk import contacts
     */
    static async importContacts(workspaceId: string, contacts: any[], listId?: string, skipDuplicates: boolean = false) {
        const standardFields = ['email', 'firstName', 'lastName', 'company', 'jobTitle', 'phone', 'linkedinUrl', 'website'];
        const results = { created: 0, duplicates: 0, errors: 0, updated: 0 };

        const validContacts = contacts.filter((c: any) => c.email && isValidEmail(c.email));
        if (validContacts.length === 0) return results;

        // 1. Pre-process payload
        const incomingEmails = new Set<string>();
        for (const contact of validContacts) {
            const lower = contact.email.toLowerCase();
            incomingEmails.add(lower);
            incomingEmails.add(this.getCanonicalEmail(lower));
        }

        // 2. Fetch existing
        const existingContactsList = await prisma.contact.findMany({
            where: {
                workspaceId,
                OR: [
                    { email: { in: Array.from(incomingEmails) } }
                ]
            },
            select: { id: true, email: true, customFields: true }
        });

        const existingMap = new Map<string, typeof existingContactsList[0]>();
        for (const c of existingContactsList) {
            existingMap.set(c.email.toLowerCase(), c);
            existingMap.set(this.getCanonicalEmail(c.email), c);
        }

        // 3. Process
        for (const contact of validContacts) {
            try {
                const email = contact.email.toLowerCase();
                const canonicalEmail = this.getCanonicalEmail(email);

                const standardData: Record<string, string | null> = {};
                const customFieldsData: Record<string, string> = {};

                Object.entries(contact).forEach(([key, value]) => {
                    if (value === null || value === undefined || value === '') return;
                    if (key === 'linkedin') standardData.linkedinUrl = sanitizeInput(value as string);
                    else if (standardFields.includes(key)) standardData[key] = sanitizeInput(value as string);
                    else if (key !== 'email') customFieldsData[key] = sanitizeInput(value as string);
                });

                let existingContact = existingMap.get(email);
                if (!existingContact && canonicalEmail !== email) {
                    existingContact = existingMap.get(canonicalEmail);
                }

                let targetContactId = null;

                if (existingContact) {
                    targetContactId = existingContact.id;
                    if (!skipDuplicates) {
                        const existingCustomFields = (existingContact.customFields as Record<string, string>) || {};
                        await prisma.contact.update({
                            where: { id: existingContact.id },
                            data: {
                                ...standardData,
                                customFields: { ...existingCustomFields, ...customFieldsData },
                            },
                        });
                        results.updated++;
                    } else {
                        results.duplicates++;
                    }

                    if (listId) {
                        try {
                            await prisma.contactListMember.create({
                                data: { contactId: existingContact.id, listId }
                            });
                            // results.created++; // See original note
                        } catch (e) {
                            // Already exists
                        }
                    }

                } else {
                    const assignedTo = await LeadAssignmentService.assignLead(workspaceId);
                    const newContact = await prisma.contact.create({
                        data: {
                            workspaceId,
                            email,
                            firstName: standardData.firstName || null,
                            lastName: standardData.lastName || null,
                            company: standardData.company || null,
                            jobTitle: standardData.jobTitle || null,
                            phone: standardData.phone || null,
                            linkedinUrl: standardData.linkedinUrl || null,
                            website: standardData.website || null,
                            customFields: customFieldsData,
                            tags: contact.tags || [],
                            status: 'active',
                            source: contact.source || 'import',
                            assignedTo
                        },
                    });
                    targetContactId = newContact.id;

                    // Update map
                    existingMap.set(email, newContact as any);
                    existingMap.set(canonicalEmail, newContact as any);

                    if (listId) {
                        await prisma.contactListMember.create({
                            data: { contactId: newContact.id, listId },
                        });
                    }
                    results.created++;
                }

                if (targetContactId && listId) {
                    await this.syncToCampaigns(targetContactId, listId);
                }

            } catch (err) {
                console.error('Import error for contact:', err);
                results.errors++;
            }
        }

        if (listId && results.created > 0) {
            const memberCount = await prisma.contactListMember.count({ where: { listId } });
            await prisma.contactList.update({
                where: { id: listId },
                data: { contactCount: memberCount }
            });
        }

        return results;
    }

    /**
     * Helper: Sync contact to campaigns linked to the list
     */
    private static async syncToCampaigns(contactId: string, listId: string) {
        try {
            const linkedCampaigns = await prisma.campaignContactList.findMany({
                where: { listId },
                select: { campaignId: true }
            });

            if (linkedCampaigns.length === 0) return;

            for (const linked of linkedCampaigns) {
                await prisma.campaignContact.create({
                    data: {
                        campaignId: linked.campaignId,
                        contactId: contactId,
                        status: 'pending',
                        currentStep: 1
                    }
                }).catch(() => {
                    // Ignore unique constraint violations
                });

                // Update analytics - potentially optimize this to not run on every insert
                // or use an increment operation if schema supports it/counter table
                // For now, keeping original logic
                const totalContacts = await prisma.campaignContact.count({
                    where: { campaignId: linked.campaignId }
                });

                await prisma.campaignAnalytics.upsert({
                    where: { campaignId: linked.campaignId },
                    create: {
                        campaignId: linked.campaignId,
                        totalContacts: totalContacts,
                        sentCount: 0
                    },
                    update: { totalContacts: totalContacts }
                });
            }
        } catch (err) {
            console.error(`Error auto-syncing contact ${contactId}:`, err);
        }
    }
}
