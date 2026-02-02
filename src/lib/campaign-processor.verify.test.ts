
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { processCampaign } from './campaign-processor';
import { prisma } from '@/lib/prisma';

const { mockPrisma } = vi.hoisted(() => {
    const mock = {
        campaign: {
            findUnique: vi.fn(),
            findMany: vi.fn(),
            update: vi.fn()
        },
        campaignContact: {
            findMany: vi.fn(),
            update: vi.fn(),
            count: vi.fn()
        },
        emailAccount: {
            findUnique: vi.fn()
        },
        sentEmail: {
            create: vi.fn()
        },
        campaignEvent: {
            create: vi.fn()
        },
        campaignAnalytics: {
            upsert: vi.fn()
        },
        contact: {
            update: vi.fn()
        },
        $transaction: vi.fn((callback) => callback(mock))
    };
    return { mockPrisma: mock };
});

vi.mock('@prisma/client', () => ({
    PrismaClient: class {
        constructor() {
            return mockPrisma;
        }
    }
}));

// Also mock the local instance just in case
vi.mock('@/lib/prisma', () => ({
    prisma: mockPrisma
}));


// Mock Nodemailer
vi.mock('nodemailer', () => ({
    default: {
        createTransport: vi.fn().mockReturnValue({
            sendMail: vi.fn().mockResolvedValue({ messageId: 'test-message-id' })
        })
    }
}));

// Mock Email Services
vi.mock('@/lib/services/email/GmailSendService', () => ({
    GmailSendService: vi.fn().mockImplementation(() => ({
        send: vi.fn().mockResolvedValue({ success: true, messageId: 'gmail-id' })
    }))
}));

describe('Campaign Processor Logic Verification', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('should send Step 1 first (not next step) and schedule Step 2 correctly', async () => {
        const campaignId = 'test-campaign';
        const contactId = 'test-contact';

        // Mock Campaign Data with 2 Steps
        const mockCampaign = {
            id: campaignId,
            sequences: [
                { id: 'seq1', stepNumber: 1, variantLetter: 'A', subject: 'Step 1', body: 'Body 1', waitDays: 0 },
                { id: 'seq2', stepNumber: 2, variantLetter: 'A', subject: 'Step 2', body: 'Body 2', waitDays: 0, waitHours: 0, waitMinutes: 10 } // 10 min delay
            ],
            emailAccounts: [
                { emailAccount: { id: 'acc1', email: 'sender@example.com', dailyLimit: 100, sentToday: 0 } }
            ],
            settings: {
                scheduleTimezone: 'UTC',
                scheduleDays: [0, 1, 2, 3, 4, 5, 6],
                scheduleStart: '00:00',
                scheduleEnd: '23:59',
                rotatingIps: false
            }
        };

        // Mock Campaign Contact (New Contact)
        const mockContact = {
            id: 'cc1',
            campaignId,
            contactId,
            currentStep: 1, // New contact starts at 1
            status: 'pending',
            variantAssignments: { '1': 'A', '2': 'A' },
            contact: { id: contactId, email: 'test@example.com' },
            campaign: mockCampaign
        };

        // Setup Mocks
        (prisma.campaign.findUnique as any).mockResolvedValue(mockCampaign);
        (prisma.campaignContact.findMany as any).mockResolvedValue([mockContact]);
        (prisma.emailAccount.findUnique as any).mockResolvedValue({ id: 'acc1', dailyLimit: 100, sentToday: 0 });

        // Run Processor
        await processCampaign(campaignId);

        // Assert Step 1 Sent
        // Assert Step 1 Sent
        expect(prisma.sentEmail.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                subject: 'Step 1', // Should send Step 1, not Step 2
                sequenceId: 'seq1'
            })
        }));

        // Assert Contact Update (Moving to Step 2)
        const updateCalls = (prisma.campaignContact.update as any).mock.calls;
        console.log('Update Calls:', JSON.stringify(updateCalls, null, 2));

        expect(prisma.campaignContact.update).toHaveBeenCalledWith(expect.objectContaining({
            where: { id: 'cc1' },
            data: expect.objectContaining({
                currentStep: 2, // Should increment to 2
                status: 'active'
            })
        }));

        // Verify Next Scheduled Time (Delay Logic)
        const updateCall = updateCalls[0][0];
        const nextScheduledAt = updateCall.data.nextScheduledAt;

        console.log('Next Scheduled At:', nextScheduledAt);

        expect(nextScheduledAt).toBeDefined();

        // Check if delay is approx 10 minutes
        const now = Date.now();
        const scheduledTime = nextScheduledAt.getTime();
        const diffMinutes = (scheduledTime - now) / 60000;
        console.log('Diff Minutes:', diffMinutes);

        // Vitest might run fast, so difference should be close to 10
        expect(diffMinutes).toBeGreaterThan(9.9);
        expect(diffMinutes).toBeLessThan(10.1);
    });

    it('should correctly handle hours and minutes in delay', async () => {
        const campaignId = 'test-campaign-delay';
        console.log('Starting Test 2');

        // Sequence with 1 day, 2 hours, 30 minutes delay for Step 3
        const mockCampaign = {
            id: campaignId,
            sequences: [
                { id: 'seq2', stepNumber: 2, variantLetter: 'A', subject: 'Step 2', body: 'Body 2' },
                { id: 'seq3', stepNumber: 3, variantLetter: 'A', subject: 'Step 3', body: 'Body 3', waitDays: 1, waitHours: 2, waitMinutes: 30 }
            ],
            emailAccounts: [{ emailAccount: { id: 'acc1', email: 'sender@example.com' } }],
            settings: {
                scheduleTimezone: 'UTC',
                scheduleDays: [0, 1, 2, 3, 4, 5, 6],
                scheduleStart: '00:00',
                scheduleEnd: '23:59'
            }
        };

        const mockContact = {
            id: 'cc2',
            campaignId,
            contactId: 'c2',
            currentStep: 2, // Ready for Step 2
            status: 'active',
            variantAssignments: {},
            contact: { id: 'c2', email: 'test2@example.com' },
            campaign: mockCampaign
        };

        (prisma.campaign.findUnique as any).mockResolvedValue(mockCampaign);
        (prisma.campaignContact.findMany as any).mockResolvedValue([mockContact]);
        (prisma.emailAccount.findUnique as any).mockResolvedValue({ id: 'acc1', dailyLimit: 100, sentToday: 0 });

        await processCampaign(campaignId);

        // Verify Scheduling for Step 3
        const updateCalls = (prisma.campaignContact.update as any).mock.calls;
        console.log('Test 2 Update Calls:', JSON.stringify(updateCalls, null, 2));

        if (updateCalls.length === 0) {
            throw new Error('No update calls made');
        }

        const updateCall = updateCalls[0][0];
        const nextScheduledAt = updateCall.data.nextScheduledAt;
        console.log('Test 2 NextScheduledAt:', nextScheduledAt);

        const now = Date.now();
        const expectedDelayMs = (1 * 24 * 60 * 60 * 1000) + (2 * 60 * 60 * 1000) + (30 * 60 * 1000); // 1d 2h 30m
        console.log('Expected Delay Ms:', expectedDelayMs);

        if (!nextScheduledAt) {
            throw new Error('nextScheduledAt is null');
        }

        const diff = nextScheduledAt.getTime() - now;
        console.log('Actual Diff Ms:', diff);

        expect(Math.abs(diff - expectedDelayMs)).toBeLessThan(5000); // Within 5s tolerance
    });
});
