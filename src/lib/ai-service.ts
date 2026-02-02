
import OpenAI from 'openai';

// Initialize OpenAI client
// Ensure OPENAI_API_KEY is set in .env
const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY || '',
    dangerouslyAllowBrowser: false, // Server-side only
});

export interface AIAnalysisResult {
    intent: 'interested' | 'not_interested' | 'meeting_booked' | 'maybe_later' | 'out_of_office' | 'auto_reply' | 'unsubscribe' | 'bounce' | 'complaint' | 'neutral' | 'spam' | 'other';
    sentiment: 'positive' | 'negative' | 'neutral' | 'mixed';
    confidence: number;
    summary: string;
    reasoning: string;
    suggestedLeadStatus?: string;
    language?: string;
}

export async function analyzeEmailContent(
    subject: string,
    body: string,
    senderEmail: string,
    recipientEmail: string
): Promise<AIAnalysisResult | null> {
    if (!process.env.OPENAI_API_KEY) {
        console.warn('OPENAI_API_KEY is missing. Skipping AI analysis.');
        return null;
    }

    try {
        const prompt = `
You are an expert sales assistant analyzing an inbound cold email reply.
Analyze the following email and categorize it.

Sender: ${senderEmail}
Recipient: ${recipientEmail}
Subject: ${subject}
Body:
${body}

---
Task:
1. Determine the **Intent** of the sender.
   Options: 
   - 'interested': Wants to learn more, proceed, or engage.
   - 'meeting_booked': explicitly confirms a time or asks for a calendar link positively.
   - 'maybe_later': Not now, check back in X months.
   - 'not_interested': Polite decline, "not for us".
   - 'unsubscribe': "Remove me", "Stop", "Unsubscribe".
   - 'out_of_office': Automated vacation response.
   - 'auto_reply': Generic system response (not OOO).
   - 'bounce': Delivery failure.
   - 'complaint': Angry response, spam report.
   - 'neutral': Unclear or purely informational.
   - 'spam': Irrelevant marketing or junk.

2. Determine the **Sentiment**.
   Options: 'positive', 'negative', 'neutral', 'mixed'.

3. Provide a **Confidence Score** (0.0 to 1.0) for your classification.

4. **Summarize** the email in 1 short sentence.

5. Suggest a **Lead Status** based on intent.
   - 'interested' -> 'interested'
   - 'meeting_booked' -> 'meeting_booked'
   - 'not_interested' -> 'not_interested'
   - 'unsubscribe' -> 'unsubscribed'
   - 'out_of_office' -> 'out_of_office'
   - Otherwise null.

6. Provide **Reasoning** (1 sentence why you chose this).

Respond ONLY in valid JSON format:
{
  "intent": "string",
  "sentiment": "string",
  "confidence": number,
  "summary": "string",
  "reasoning": "string",
  "suggestedLeadStatus": "string" | null,
  "language": "string" ("en", "es", etc)
}
`;

        const response = await openai.chat.completions.create({
            model: "gpt-4o-mini", // Cost-effective and fast
            messages: [
                { role: "system", content: "You are a helpful assistant that outputs JSON only." },
                { role: "user", content: prompt }
            ],
            response_format: { type: "json_object" },
            temperature: 0.1, // Low temp for consistency
        });

        const content = response.choices[0].message.content;
        if (!content) return null;

        const result = JSON.parse(content) as AIAnalysisResult;
        return result;

    } catch (error) {
        console.error('Error in AI Analysis:', error);
        return null;
    }
}

export async function generateSmartReply(
    threadMessages: { body: string; from: string; isMine: boolean }[]
): Promise<string | null> {
    if (!process.env.OPENAI_API_KEY) return null;

    try {
        const conversation = threadMessages.map(m =>
            `${m.isMine ? 'Me' : 'Prospect (${m.from})'}: ${m.body}`
        ).join('\n---\n');

        const prompt = `
You are an expert sales representative. Draft a short, professional, and improved reply to the following email thread.
The goal is to move the deal forward (book a meeting, answer a question, or confirm interest).
Match the tone of the prospect. Keep it under 100 words.

Conversation:
${conversation}

Draft Reply:
`;

        const response = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [
                { role: "system", content: "You are a top-tier sales copywriter." },
                { role: "user", content: prompt }
            ],
            temperature: 0.7,
        });

        return response.choices[0].message.content;
    } catch (error) {
        console.error('Error generating reply:', error);
        return null;
    }
}
