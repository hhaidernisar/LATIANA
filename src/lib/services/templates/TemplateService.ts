import { prisma } from '@/lib/db';
import { EmailTemplate, Prisma } from '@prisma/client';
import { sanitizeInput } from '@/lib/api-security';

export class TemplateService {

    /**
     * Create a new template in the workspace
     */
    static async createTemplate(workspaceId: string, data: Partial<EmailTemplate>) {
        if (!data.name) throw new Error('Template name is required');

        return prisma.emailTemplate.create({
            data: {
                workspaceId,
                name: sanitizeInput(data.name),
                subject: data.subject ? sanitizeInput(data.subject) : '',
                body: data.body ? sanitizeInput(data.body) : '',
                category: data.category || 'custom',
                isDefault: data.isDefault || false,
            }
        });
    }

    /**
     * Get templates for a workspace with optional category filter
     */
    static async getTemplates(workspaceId: string, category?: string) {
        const where: Prisma.EmailTemplateWhereInput = { workspaceId };
        if (category && category !== 'all') {
            where.category = category;
        }

        return prisma.emailTemplate.findMany({
            where,
            orderBy: { createdAt: 'desc' }
        });
    }

    /**
     * Update an existing template
     */
    static async updateTemplate(id: string, workspaceId: string, updates: Partial<EmailTemplate>) {
        // Verify ownership
        const existing = await prisma.emailTemplate.findUnique({
            where: { id },
            select: { workspaceId: true }
        });

        if (!existing || existing.workspaceId !== workspaceId) {
            throw new Error('Template not found or unauthorized');
        }

        const sanitizedUpdates: any = {};
        if (updates.name) sanitizedUpdates.name = sanitizeInput(updates.name);
        if (updates.subject) sanitizedUpdates.subject = sanitizeInput(updates.subject);
        if (updates.body) sanitizedUpdates.body = sanitizeInput(updates.body);
        if (updates.category) sanitizedUpdates.category = updates.category;

        return prisma.emailTemplate.update({
            where: { id },
            data: sanitizedUpdates
        });
    }

    /**
     * Delete a template
     */
    static async deleteTemplate(id: string, workspaceId: string) {
        const existing = await prisma.emailTemplate.findUnique({
            where: { id },
            select: { workspaceId: true }
        });

        if (!existing || existing.workspaceId !== workspaceId) {
            throw new Error('Template not found or unauthorized');
        }

        return prisma.emailTemplate.delete({ where: { id } });
    }

    /**
     * Duplicate a template
     */
    static async duplicateTemplate(id: string, workspaceId: string) {
        const existing = await prisma.emailTemplate.findUnique({
            where: { id }
        });

        if (!existing || existing.workspaceId !== workspaceId) {
            throw new Error('Template not found or unauthorized');
        }

        return prisma.emailTemplate.create({
            data: {
                workspaceId,
                name: `${existing.name} (Copy)`,
                subject: existing.subject,
                body: existing.body,
                category: existing.category,
                isDefault: false
            }
        });
    }
}
