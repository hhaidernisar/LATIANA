import { prisma } from '@/lib/db';

export type NotificationType = 'info' | 'warning' | 'error' | 'success';

export interface CreateNotificationParams {
    workspaceId: string;
    title: string;
    message: string;
    type?: NotificationType;
    userId?: string;
    metadata?: any;
}

export class NotificationService {
    static async create(params: CreateNotificationParams) {
        try {
            // Check for duplicate recent notifications to avoid spam
            // e.g. same title/workspace in last 5 minutes?
            const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
            const duplicate = await prisma.notification.findFirst({
                where: {
                    workspaceId: params.workspaceId,
                    title: params.title,
                    type: params.type || 'info',
                    createdAt: { gt: fiveMinutesAgo },
                    isRead: false
                }
            });

            if (duplicate) {
                // Determine if we should update it or ignore
                console.log('[NotificationService] duplicate suppressed:', params.title);
                return duplicate;
            }

            const notification = await prisma.notification.create({
                data: {
                    workspaceId: params.workspaceId,
                    title: params.title,
                    message: params.message,
                    type: params.type || 'info',
                    userId: params.userId,
                    metadata: params.metadata || {},
                    isRead: false
                }
            });

            return notification;
        } catch (error) {
            console.error('[NotificationService] Failed to create notification', error);
            return null;
        }
    }

    static async getAll(workspaceId: string, userId?: string, limit = 50) {
        return prisma.notification.findMany({
            where: {
                workspaceId,
                OR: userId ? [
                    { userId: null },
                    { userId: userId }
                ] : [
                    { userId: null }
                ] // If no userId, only show workspace global ones? Or usually user is required for fetching.
            },
            orderBy: { createdAt: 'desc' },
            take: limit
        });
    }

    static async getUnreadCount(workspaceId: string, userId?: string) {
        return prisma.notification.count({
            where: {
                workspaceId,
                isRead: false,
                OR: userId ? [
                    { userId: null },
                    { userId: userId }
                ] : [
                    { userId: null }
                ]
            }
        });
    }

    static async markAsRead(id: string) {
        return prisma.notification.update({
            where: { id },
            data: { isRead: true }
        });
    }

    static async markAllAsRead(workspaceId: string, userId?: string) {
        return prisma.notification.updateMany({
            where: {
                workspaceId,
                isRead: false,
                OR: userId ? [
                    { userId: null },
                    { userId: userId }
                ] : [
                    { userId: null }
                ]
            },
            data: { isRead: true }
        });
    }
}
