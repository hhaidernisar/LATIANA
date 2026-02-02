import { prisma } from '@/lib/db';
import { WebhookService } from '@/lib/services/integration/WebhookService';

export type ActivityAction =
    | 'CAMPAIGN_CREATED'
    | 'CAMPAIGN_APPROVED'
    | 'CAMPAIGN_REJECTED'
    | 'EMAIL_SENT'
    | 'LEAD_ASSIGNED'
    | 'MENTIONED_USER'
    | 'NOTE_CREATED';

export type EntityType =
    | 'CAMPAIGN'
    | 'CONTACT'
    | 'EMAIL_ACCOUNT'
    | 'NOTE'
    | 'USER';

export class ActivityService {
    /**
     * Log a system activity
     */
    static async logActivity(data: {
        workspaceId: string;
        userId?: string;
        action: ActivityAction | string;
        entityType: EntityType | string;
        entityId?: string;
        metadata?: any;
    }) {
        try {
            await prisma.activityLog.create({
                data: {
                    workspaceId: data.workspaceId,
                    userId: data.userId,
                    action: data.action,
                    entityType: data.entityType,
                    entityId: data.entityId,
                    metadata: data.metadata || {}
                }
            });

            // Trigger webhooks
            await WebhookService.triggerWebhook(data.workspaceId, data.action, {
                entityType: data.entityType,
                entityId: data.entityId,
                userId: data.userId,
                ...data.metadata
            });

        } catch (error) {
            console.error('[ActivityService] Failed to log activity:', error);
            // Non-blocking error
        }
    }
}
