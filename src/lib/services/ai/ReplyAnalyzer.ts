
import { OpenRouterClient } from './OpenRouterClient';

export type ReplyCategory =
    | 'interested'
    | 'not_interested'
    | 'meeting_booked'
    | 'more_information'
    | 'out_of_office'
    | 'wrong_person'
    | 'spam'
    | 'other';

export interface ReplyAnalysis {
    category: ReplyCategory;
    confidence: number;
    reasoning: string;
    suggestedAction?: string;
}

export class ReplyAnalyzer {
    private ai: OpenRouterClient;

    constructor() {
        this.ai = new OpenRouterClient();
    }

    async analyzeReply(emailBody: string, subject: string): Promise<ReplyAnalysis> {
        const systemPrompt = `
            You are an expert sales email analyst. Your job is to categorize incoming email replies from cold outreach campaigns.
            
            Categorize the email into exactly one of these categories:
            - "interested": Positive response, wants to talk, asks for a meeting, or asks buying questions.
            - "not_interested": Negative response, says no, stop emailing, or decline.
            - "meeting_booked": Explicitly confirms a specific time or says "I booked a slot".
            - "more_information": Asks for pricing, deck, website, or case studies but isn't a hard yes yet.
            - "out_of_office": Automated auto-responder.
            - "wrong_person": Says to contact someone else.
            - "spam": Marketing spam or unrelated.
            - "other": Ambiguous or doesn't fit specific categories.

            Output ONLY valid JSON matching this structure:
            {
                "category": "category_name",
                "confidence": number (0-1),
                "reasoning": "short explanation",
                "suggestedAction": "brief action recommendation"
            }
        `;

        const userPrompt = `
            Subject: ${subject}
            Body:
            ${emailBody.substring(0, 1000)} // Truncate to save tokens if needed
            
            Analyze this email reply.
        `;

        try {
            const result = await this.ai.complete(userPrompt, systemPrompt);
            if (!result) return { category: 'other', confidence: 0, reasoning: 'AI failed to respond' };

            // Strip markdown code blocks if present
            const cleanJson = result.replace(/```json/g, '').replace(/```/g, '').trim();

            const analysis = JSON.parse(cleanJson);
            return {
                category: analysis.category || 'other',
                confidence: analysis.confidence || 0,
                reasoning: analysis.reasoning || '',
                suggestedAction: analysis.suggestedAction
            };

        } catch (error) {
            console.error('[ReplyAnalyzer] Analysis failed:', error);
            return { category: 'other', confidence: 0, reasoning: 'Optimization/Parsing error' };
        }
    }
}
