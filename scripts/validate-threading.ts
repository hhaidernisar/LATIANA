import { PrismaClient } from '@prisma/client';
import { UniboxSyncService } from '../src/lib/services/email/UniboxSyncService';

const prisma = new PrismaClient(); // Initialize directly for script to avoid module allocation issues

/**
 * Validation Script for Unibox Threading Logic
 * Usage: npx tsx scripts/validate-threading.ts
 */

async function main() {
    console.log('Starting Threading Validation...');

    try {
        await prisma.$connect();
        console.log('Connected to DB');
    } catch (e) {
        console.error('DB Connection Failed', e);
        return;
    }

    // Setup Test Data
    let workspace = await prisma.workspace.findFirst();
    if (!workspace) {
        console.log('No workspace found, creating test workspace...');
        workspace = await prisma.workspace.create({
            data: {
                name: 'Test Workspace (Threading Validation)',
            }
        });
        console.log('Created test workspace:', workspace.id);
    }

    const account = await prisma.emailAccount.create({
        data: {
            email: `test-threading-${Date.now()}@example.com`,
            oauthAccessToken: 'mock',
            oauthRefreshToken: 'mock',
            provider: 'custom',
            displayName: 'Thread Tester',
            workspaceId: workspace.id,
            dailyLimit: 100
        }
    });

    try {
        // SCENARIO 1: Basic Threading via References
        console.log('\n--- Scenario 1: Header/Reference Threading ---');

        const msgId1 = `<msg1-${Date.now()}@sender.com>`;
        const msg1 = await UniboxSyncService.syncMessage(account, {
            id: 'ext-1',
            threadId: 'th-1',
            messageId: msgId1,
            subject: 'Project Update',
            from: 'client@example.com',
            to: account.email,
            receivedAt: new Date()
        });
        console.log('Msg 1 Convo ID:', msg1?.conversationId);

        const msgId2 = `<msg2-${Date.now()}@sender.com>`;
        const msg2 = await UniboxSyncService.syncMessage(account, {
            id: 'ext-2',
            threadId: 'th-1', // Same thread ID from provider
            messageId: msgId2,
            inReplyTo: msgId1, // Explicit Reply
            subject: 'Re: Project Update',
            from: account.email,
            to: 'client@example.com',
            receivedAt: new Date()
        });
        console.log('Msg 2 Convo ID:', msg2?.conversationId);

        if (msg1?.conversationId === msg2?.conversationId) {
            console.log('✅ SUCCESS: Messages threaded by Reference/ID');
        } else {
            console.error('❌ FAIL: Messages split into different conversations');
        }

        // SCENARIO 2: Fuzzy Subject Match
        console.log('\n--- Scenario 2: Fuzzy Subject Threading ---');

        const msgId3 = `<msg3-${Date.now()}@other.com>`;
        const msg3 = await UniboxSyncService.syncMessage(account, {
            id: 'ext-3',
            threadId: 'th-2',
            messageId: msgId3,
            subject: 'Urgent Issue',
            from: 'boss@example.com',
            to: account.email,
            receivedAt: new Date()
        });
        console.log('Msg 3 Convo ID:', msg3?.conversationId);

        // Reply with DIFFERENT thread ID and NO headers, but subject "Re: Urgent Issue"
        const msgId4 = `<msg4-${Date.now()}@other.com>`;
        const msg4 = await UniboxSyncService.syncMessage(account, {
            id: 'ext-4',
            threadId: 'th-new-random', // Different thread ID
            messageId: msgId4,
            subject: 'Re: Urgent Issue  ', // Variation with whitespace
            from: 'boss@example.com', // Must match lead
            to: account.email,
            receivedAt: new Date()
        });
        console.log('Msg 4 Convo ID:', msg4?.conversationId);

        if (msg3?.conversationId === msg4?.conversationId) {
            console.log('✅ SUCCESS: Messages threaded by Fuzzy Subject');
        } else {
            console.error('❌ FAIL: Messages split (Subject match failed)');
        }

        // SCENARIO 3: Distinct Conversation
        console.log('\n--- Scenario 3: Distinct Conversation ---');
        const msgId5 = `<msg5-${Date.now()}@other.com>`;
        const msg5 = await UniboxSyncService.syncMessage(account, {
            id: 'ext-5',
            threadId: 'th-3',
            messageId: msgId5,
            subject: 'Completely Different Topic',
            from: 'boss@example.com',
            to: account.email,
            receivedAt: new Date()
        });

        if (msg5?.conversationId !== msg3?.conversationId) {
            console.log('✅ SUCCESS: New topic created new conversation');
        } else {
            console.error('❌ FAIL: Merged incorrectly with previous thread');
        }


    } catch (e) {
        console.error('Validation Error:', e);
    } finally {
        // Cleanup
        console.log('\nCleaning up test data...');
        await prisma.uniboxMessage.deleteMany({ where: { emailAccountId: account.id } });
        await prisma.uniboxConversation.deleteMany({ where: { emailAccountId: account.id } });
        await prisma.emailAccount.delete({ where: { id: account.id } });

        // Clean up test workspace if it has no other data
        if (workspace.name.includes('Threading Validation')) {
            const otherAccounts = await prisma.emailAccount.count({ where: { workspaceId: workspace.id } });
            if (otherAccounts === 0) {
                console.log('Removing test workspace...');
                await prisma.workspace.delete({ where: { id: workspace.id } });
            }
        }

        await prisma.$disconnect();
    }
}

main();
