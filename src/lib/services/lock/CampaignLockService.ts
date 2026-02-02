
import { prisma } from '@/lib/db';
import crypto from 'crypto';

export class CampaignLockService {
    /**
     * Try to acquire a lock for a resource.
     * Returns the workerId (token) if successful, null if locked by someone else.
     */
    static async acquireLock(resourceId: string, ttlSeconds: number = 300): Promise<string | null> {
        const workerId = crypto.randomUUID();
        const now = new Date();
        const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);

        try {
            // 1. Clean up expired locks first (Lazy expiration)
            // We can do this atomically or optimistically.
            // Using a transaction to ensure we don't race condition delete-then-create too badly
            // but prisma create can throw unique constraint violation which is exactly what we want.

            await prisma.processingLock.deleteMany({
                where: {
                    resourceId,
                    expiresAt: { lt: now }
                }
            });

            // 2. Try to create the lock
            await prisma.processingLock.create({
                data: {
                    resourceId,
                    workerId,
                    expiresAt
                }
            });

            return workerId;
        } catch (error) {
            // Unique constraint violation means it's already locked and not expired
            return null;
        }
    }

    /**
     * Release the lock if we own it.
     */
    static async releaseLock(resourceId: string, workerId: string): Promise<void> {
        try {
            await prisma.processingLock.deleteMany({
                where: {
                    resourceId,
                    workerId
                }
            });
        } catch (error) {
            console.error('[LockService] Error releasing lock:', error);
        }
    }

    /**
     * Extend a lock if we own it (heartbeat).
     */
    static async extendLock(resourceId: string, workerId: string, ttlSeconds: number = 60): Promise<boolean> {
        try {
            const now = new Date();
            const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);

            const result = await prisma.processingLock.updateMany({
                where: {
                    resourceId,
                    workerId,
                    expiresAt: { gt: new Date() } // Only extend if valid
                },
                data: { expiresAt }
            });

            return result.count > 0;
        } catch (error) {
            return false;
        }
    }
}
