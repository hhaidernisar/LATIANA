
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { BlocklistSyncService } from '@/lib/services/deliverability/BlocklistSyncService';

// GET: Run Sync for Enabled Configs (Cron Job)
export async function GET(request: Request) {
    try {
        // Find all enabled sync configs
        // Ideally we check if 'next sync due' but for now we just sync enabled ones?
        // Or check lastSyncAt < frequency.
        // Simplified: Sync all daily. 

        const configs = await prisma.blocklistSyncConfig.findMany({
            where: { enabled: true }
        });

        const service = new BlocklistSyncService();
        const results = [];

        for (const config of configs) {
            // Check frequency (simplified logic)
            // If synced less than 24h ago and frequency is daily, skip?
            // Implementing strict check:
            const now = new Date();
            const lastSync = config.lastSyncAt || new Date(0);
            const hoursSince = (now.getTime() - lastSync.getTime()) / (1000 * 60 * 60);

            let shouldSync = false;
            if (config.syncFrequency === 'hourly' && hoursSince >= 1) shouldSync = true;
            else if (config.syncFrequency === 'daily' && hoursSince >= 24) shouldSync = true;
            else if (config.syncFrequency === 'manual') shouldSync = false; // Only manual trigg

            if (shouldSync || !config.lastSyncAt) {
                if (config.remoteUrl) {
                    try {
                        const res = await service.syncFromUrl(config.workspaceId, config.remoteUrl);
                        results.push({ workspaceId: config.workspaceId, status: 'success', count: res.count });
                    } catch (e) {
                        results.push({ workspaceId: config.workspaceId, status: 'failed', error: String(e) });
                    }
                }
            } else {
                results.push({ workspaceId: config.workspaceId, status: 'skipped', reason: 'Not due' });
            }
        }

        return NextResponse.json({ success: true, results });
    } catch (error) {
        console.error('Cron Blocklist Sync Error:', error);
        return NextResponse.json({ error: 'Failed' }, { status: 500 });
    }
}
