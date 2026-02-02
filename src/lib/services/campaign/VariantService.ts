
import { prisma } from '@/lib/db';

export class VariantService {
    /**
     * Assign a variant to a contact for a specific campaign.
     * Uses a round-robin or weighted random approach based on available variants.
     */
    static async assignVariant(campaignId: string, contactId: string): Promise<string> {
        // 1. Get all active variants from CampaignSequence
        // We look at all sequences and find unique variant letters
        // Usually, A/B testing is defined by having multiple sequences for the same step,
        // or just by the existence of sequences with variant 'B', 'C', etc.
        const sequences = await prisma.campaignSequence.findMany({
            where: { campaignId },
            select: { variantLetter: true },
            distinct: ['variantLetter']
        });

        // 2. Determine available variants
        const variants = sequences.map(s => s.variantLetter);
        if (variants.length === 0) return 'A'; // Default fallback
        if (variants.length === 1) return variants[0];

        // 3. Selection Logic (Random for now)
        // In future, we can check 'distribution' settings or 'round-robin' by checking existing counts.
        // For simple A/B/C split, random is sufficient and stateless.
        const randomIndex = Math.floor(Math.random() * variants.length);
        const selectedVariant = variants[randomIndex];

        // 4. Update Contact
        await prisma.campaignContact.update({
            where: { campaignId_contactId: { campaignId, contactId } },
            data: { variant: selectedVariant }
        });

        return selectedVariant;
    }

    /**
     * Bulk assign variants to a list of contacts (e.g. after import)
     */
    static async bulkAssign(campaignId: string, contactIds: string[]) {
        const sequences = await prisma.campaignSequence.findMany({
            where: { campaignId },
            select: { variantLetter: true },
            distinct: ['variantLetter']
        });

        const variants = sequences.map(s => s.variantLetter);
        if (variants.length <= 1) return; // No A/B test active, default 'A' is fine

        // Round-robin assignment for bulk helps ensure even distribution
        const updates = contactIds.map((id, index) => {
            const variant = variants[index % variants.length];
            return prisma.campaignContact.update({
                where: { id },
                data: { variant }
            });
        });

        await Promise.all(updates);
    }


    /**
     * Check if a campaign step has a winning variant and mark it.
     */
    static async checkWinner(campaignId: string) {
        // 1. Get campaign settings & sequences
        const campaign = await prisma.campaign.findUnique({
            where: { id: campaignId },
            include: { settings: true, sequences: true }
        });

        if (!campaign || !campaign.settings || !campaign.settings.abTestingEnabled) return;

        const settings = campaign.settings;
        if (settings.abWinnerSelection !== 'auto') return;

        const minSample = settings.abMinSampleSize || 100;

        // Group by step
        const steps = new Map<number, typeof campaign.sequences>();
        campaign.sequences.forEach(s => {
            if (!steps.has(s.stepNumber)) steps.set(s.stepNumber, []);
            steps.get(s.stepNumber)!.push(s);
        });

        for (const [step, variants] of steps.entries()) {
            // Skip if already has a winner
            if (variants.some(v => v.isWinner)) continue;

            // Need at least 2 variants to test
            if (variants.length < 2) continue;

            // Check sample size
            const totalSent = variants.reduce((sum, v) => sum + v.sentCount, 0);
            if (totalSent < minSample) continue;

            // Calculate Metrics
            const metrics = variants.map(v => {
                const sent = v.sentCount || 1; // Avoid div 0
                return {
                    id: v.id,
                    variant: v.variantLetter,
                    openRate: v.openCount / sent,
                    replyRate: v.replyCount / sent,
                    clickRate: v.clickCount / sent,
                    sentCount: v.sentCount
                };
            });

            // Decide Winner based on settings
            const metricKey = settings.abWinningMetric === 'click_rate' ? 'clickRate' :
                settings.abWinningMetric === 'open_rate' ? 'openRate' : 'replyRate';

            // Find best
            metrics.sort((a, b) => b[metricKey] - a[metricKey]);
            const best = metrics[0];
            const runnerUp = metrics[1];

            // Simple "Significant" Check (Threshold based, e.g. 10% better? Or probability?)
            // User requested "95% confidence".
            // Implementing simplified Z-test approximation or just simple difference if library not available.
            // Let's use a simplified Z-score for difference of proportions.

            if (best[metricKey] > runnerUp[metricKey]) {
                const zScore = this.calculateZScore(
                    best[metricKey], best.sentCount,
                    runnerUp[metricKey], runnerUp.sentCount
                );

                // Z-score for 95% is ~1.96.
                // Let's use 1.645 (90%) if user is lenient, or 1.96. settings.abConfidenceLevel usually 0.90 or 0.95.
                const requiredZ = settings.abConfidenceLevel >= 0.95 ? 1.96 : 1.645;

                if (zScore > requiredZ) {
                    console.log(`[VariantService] Winner found for Campaign ${campaignId} Step ${step}: Variant ${best.variant}`);

                    // Update DB
                    await prisma.campaignSequence.update({
                        where: { id: best.id },
                        data: { isWinner: true }
                    });

                    // Notify? (Activity Log)
                    // ...
                }
            }
        }
    }

    private static calculateZScore(p1: number, n1: number, p2: number, n2: number): number {
        // Pooled sample proportion
        const p = (p1 * n1 + p2 * n2) / (n1 + n2);
        // Standard error
        const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
        if (se === 0) return 0;
        return (p1 - p2) / se;
    }
}
