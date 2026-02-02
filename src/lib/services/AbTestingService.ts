
import { prisma } from '@/lib/db';

type AbMetric = 'open_rate' | 'click_rate' | 'reply_rate';

interface VariantStats {
    variant: string;
    sent: number;
    converted: number; // open, click, or reply count depending on metric
}

export class AbTestingService {

    /**
     * Calculate statistical significance between two variants using Z-test for proportions.
     * Returns the confidence level (0.0 to 1.0) that the difference is real.
     */
    static calculateSignificance(control: VariantStats, treatment: VariantStats): number {
        // If sample size is too small, return 0
        if (control.sent < 10 || treatment.sent < 10) return 0;

        const p1 = control.converted / control.sent;
        const p2 = treatment.converted / treatment.sent;
        const n1 = control.sent;
        const n2 = treatment.sent;

        // Pooled sample proportion
        const p = (control.converted + treatment.converted) / (n1 + n2);

        // Standard error
        const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));

        if (se === 0) return 0;

        // Z-score
        const z = (p1 - p2) / se;

        // Cumulative distribution function for normal distribution
        // We want two-tailed probability, but usually A/B tools show "Chance to beat baseline"
        // Let's return the probability corresponding to the absolute Z-score (confidence level)
        // using an approximation for the error function (erf)

        return this.normalCdf(Math.abs(z)); // Returns area under curve from -inf to |z|
        // If z is 1.96, cdf is 0.975. Two-tailed significance is 2*(1-0.975) = 0.05 p-value -> 95% confidence
    }

    /**
     * Check for a winner in a campaign step
     */
    static async checkForWinner(campaignId: string, stepNumber: number): Promise<{
        winnerDeclared: boolean;
        winnerVariant?: string;
        stats?: any;
    }> {
        // 1. Get Campaign Settings
        const settings = await prisma.campaignSettings.findUnique({
            where: { campaignId }
        });

        if (!settings?.abTestingEnabled) return { winnerDeclared: false };
        if (settings.abWinnerSelection === 'manual') return { winnerDeclared: false };

        const metric = (settings.abWinningMetric as AbMetric) || 'open_rate';
        const confidenceThreshold = settings.abConfidenceLevel || 0.95;
        const minSampleSize = settings.abMinSampleSize || 100;

        // 2. Get Sequence Stats for this Step
        const sequences = await prisma.campaignSequence.findMany({
            where: { campaignId, stepNumber }
        });

        if (sequences.length < 2) return { winnerDeclared: false }; // No A/B test

        // Check if winner already declared
        const existingWinner = sequences.find(s => s.isWinner);
        if (existingWinner) {
            return { winnerDeclared: true, winnerVariant: existingWinner.variantLetter };
        }

        // 3. Prepare Stats
        const variants: VariantStats[] = sequences.map(s => ({
            variant: s.variantLetter,
            sent: s.sentCount,
            converted: this.getConversionCount(s, metric)
        }));

        // Sort by conversion rate descending
        variants.sort((a, b) => (b.converted / b.sent) - (a.converted / a.sent));

        const best = variants[0];
        const runnerUp = variants[1];

        // 4. Check Criteria
        if (best.sent < minSampleSize || runnerUp.sent < minSampleSize) {
            return { winnerDeclared: false, stats: variants };
        }

        // 5. Calculate Significance against the runner up
        // (Simplified: assuming best vs second best is the key comparison)
        const confidence = this.calculateSignificance(runnerUp, best);

        // Convert CDF to confidence level (e.g. Z=1.96 -> 95%)
        // The normalCdf returns P(X < x).
        // For two-tailed 95%, we look for Z > 1.96. normalCdf(1.96) ~= 0.975. P = 0.05.
        // Let's use standard formulation: Probability that B > A

        // Let's assume we want classic "Confidence" like VWO/Optimizely
        // If Z is high, confidence is high.
        // Z=1.65 -> ~90%, Z=1.96 -> ~95%

        // Map Z to probability
        // With normalCdf(z), if z=1.96, result is 0.975.
        // Significance = (2 * (cdf - 0.5)) ? No.
        // Standard normal table:
        // 1.645 -> 0.95 (one-tailed) or 0.90 (two-tailed) coverage
        // In A/B testing usually we want "Chance to declare winner" 
        // Let's use the cumulative probability of the z-score.

        // Actually, let's simplify: if we use 2-tailed text.
        // Confidence = 1 - (2 * (1 - cdf(|z|)))
        // Example: z=1.96. cdf=0.975. 1-0.975=0.025. 2*0.025=0.05. 1-0.05=0.95 (95%).

        // Re-calculate Z inside helper properly
        const p1 = best.converted / best.sent;
        const p2 = runnerUp.converted / runnerUp.sent;
        // Standard Error of Difference
        const seDiff = Math.sqrt(
            (p1 * (1 - p1) / best.sent) +
            (p2 * (1 - p2) / runnerUp.sent)
        );
        const zScore = Math.abs((p1 - p2) / seDiff);

        // Approx confidence
        const calculatedConfidence = this.zToConfidence(zScore);

        if (calculatedConfidence >= confidenceThreshold) {
            // DECLARE WINNER
            await prisma.campaignSequence.updateMany({
                where: { campaignId, stepNumber, variantLetter: best.variant },
                data: { isWinner: true }
            });

            // Log it
            await prisma.activityLog.create({
                data: {
                    workspaceId: settings.campaign?.workspaceId || 'system', // Need to fetch workspaceId if possible, or just 'system'
                    action: 'AB_TEST_WINNER_DECLARED',
                    entityType: 'CAMPAIGN',
                    entityId: campaignId,
                    metadata: {
                        step: stepNumber,
                        winner: best.variant,
                        metric,
                        confidence: calculatedConfidence
                    }
                }
            });

            return { winnerDeclared: true, winnerVariant: best.variant };
        }

        return { winnerDeclared: false, stats: variants };
    }

    private static getConversionCount(sequence: any, metric: AbMetric): number {
        switch (metric) {
            case 'open_rate': return sequence.openCount;
            case 'click_rate': return sequence.clickCount;
            case 'reply_rate': return sequence.replyCount;
            default: return sequence.openCount;
        }
    }

    private static zToConfidence(z: number): number {
        // Approximation of erf
        // Using a simple lookup or formula
        // Error function approx:
        // https://stackoverflow.com/questions/457408/is-there-an-easily-available-implementation-of-erf-for-python
        // Using standard Z to probability
        if (z < 0) z = -z;
        if (z > 6) return 1;

        // Constants for approximation of Normal CDF
        // We want P(-z < X < z) which is the confidence interval coverage
        // = 2 * CDF(z) - 1

        const cdf = this.normalCdf(z);
        return 2 * cdf - 1;
    }

    private static normalCdf(x: number): number {
        // HASTINGS.  MAX ERROR = .000001
        var t = 1 / (1 + .2316419 * Math.abs(x));
        var d = .3989423 * Math.exp(-x * x / 2);
        var prob = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
        if (x > 0) prob = 1 - prob;
        return prob;
    }
}
