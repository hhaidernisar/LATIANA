
import { prisma } from '@/lib/db';
import Papa from 'papaparse';

export class BlocklistSyncService {
    async syncFromUrl(workspaceId: string, url: string) {
        // 1. Convert Google Sheets URL to CSV export if needed
        let syncUrl = url;
        if (url.includes('docs.google.com/spreadsheets')) {
            // Replace /edit... with /export?format=csv
            syncUrl = url.replace(/\/edit.*$/, '/export?format=csv');
        }

        console.log(`[BlocklistSync] Syncing for ${workspaceId} from ${syncUrl}`);

        try {
            // 2. Fetch Content
            const response = await fetch(syncUrl);
            if (!response.ok) throw new Error(`Failed to fetch CSV: ${response.statusText}`);

            const csvText = await response.text();

            // 3. Parse CSV
            const parseResult = Papa.parse(csvText, { header: true, skipEmptyLines: true });
            const rows = parseResult.data as any[];

            // 4. Extract Emails
            // Support common headers: email, Email, EMAIL
            let syncedCount = 0;

            for (const row of rows) {
                const email = (row.email || row.Email || row.EMAIL || Object.values(row)[0]) as string;

                if (email && typeof email === 'string' && email.includes('@')) {
                    const cleanEmail = email.trim().toLowerCase();
                    const domain = cleanEmail.split('@')[1];

                    // 5. Upsert into GlobalBlacklist
                    await prisma.globalBlacklist.upsert({
                        where: { email_workspaceId: { email: cleanEmail, workspaceId } },
                        create: {
                            email: cleanEmail,
                            workspaceId,
                            domain,
                            source: 'remote_sync',
                            reason: 'Imported from Remote Blocklist'
                        },
                        update: {
                            updatedAt: new Date()
                        }
                    });
                    syncedCount++;
                }
            }

            // 6. Update Config Status
            await prisma.blocklistSyncConfig.update({
                where: { workspaceId },
                data: {
                    lastSyncAt: new Date(),
                    lastSyncStatus: 'success',
                    lastSyncCount: syncedCount
                }
            });

            return { success: true, count: syncedCount };

        } catch (error) {
            console.error('[BlocklistSync] Failed:', error);
            await prisma.blocklistSyncConfig.update({
                where: { workspaceId },
                data: {
                    lastSyncAt: new Date(),
                    lastSyncStatus: 'failed',
                }
            });
            throw error;
        }
    }
}
