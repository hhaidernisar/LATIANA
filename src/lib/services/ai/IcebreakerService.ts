
import OpenAI from 'openai';

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY || '',
    dangerouslyAllowBrowser: false,
});

export interface IcebreakerRequest {
    prospectName: string;
    companyName: string;
    websiteText?: string;
    linkedInBio?: string;
    industry?: string;
}

export class IcebreakerService {

    static async generateIcebreaker(data: IcebreakerRequest): Promise<string | null> {
        if (!process.env.OPENAI_API_KEY) return null;

        const context = this.buildContext(data);
        if (!context) return null;

        try {
            const prompt = `
You are an SDR writing a cold email icebreaker.
Prospect: ${data.prospectName}
Company: ${data.companyName}

Context:
${context}

Task: Write a 1-sentence personalized compliment based on the context. Max 20 words. No fluff.
`;

            const response = await openai.chat.completions.create({
                model: "gpt-4o-mini",
                messages: [
                    { role: "system", content: "Expert cold email copywriter." },
                    { role: "user", content: prompt }
                ],
                temperature: 0.7,
                max_tokens: 60,
            });

            return response.choices[0].message.content?.trim() || null;

        } catch (error) {
            console.error('Error in Icebreaker:', error);
            return null;
        }
    }

    private static buildContext(data: IcebreakerRequest): string | null {
        let context = '';
        if (data.linkedInBio) context += `Bio: ${data.linkedInBio}\n`;
        if (data.websiteText) context += `Web: ${data.websiteText.substring(0, 500)}\n`;
        if (data.industry) context += `Ind: ${data.industry}\n`;
        return context.trim() || null;
    }
}
