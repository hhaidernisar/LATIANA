import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { z } from 'zod';

const conversionSchema = z.object({
    campaignId: z.string().uuid(),
    contactId: z.string().uuid(),
    emailAccountId: z.string().uuid().optional(),
    amount: z.number().min(0),
    currency: z.string().default('USD'),
    timestamp: z.string().datetime().optional()
});

/**
 * POST /api/track/conversion
 * Record a revenue conversion event
 */
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const validation = conversionSchema.safeParse(body);

        if (!validation.success) {
            return NextResponse.json({ error: 'Invalid data', details: validation.error.format() }, { status: 400 });
        }

        const { campaignId, contactId, emailAccountId, amount, currency, timestamp } = validation.data;

        // Verify entities exist
        const campaign = await prisma.campaign.findUnique({
            where: { id: campaignId }
        });

        if (!campaign) {
            return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
        }

        // Create conversion record
        const conversion = await prisma.conversion.create({
            data: {
                campaignId,
                contactId,
                emailAccountId,
                amount,
                currency,
                convertedAt: timestamp ? new Date(timestamp) : new Date()
            }
        });

        // Update campaign total revenue
        await prisma.campaignAnalytics.upsert({
            where: { campaignId },
            create: {
                campaignId,
                totalRevenue: amount
            },
            update: {
                totalRevenue: { increment: amount }
            }
        });

        return NextResponse.json({ success: true, id: conversion.id });

    } catch (error) {
        console.error('Error tracking conversion:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
