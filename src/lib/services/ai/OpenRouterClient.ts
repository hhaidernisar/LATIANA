
import { OpenAI } from 'openai';

// OpenRouter Client using OpenAI Compatibility
export class OpenRouterClient {
    private client: OpenAI;
    private model: string;

    constructor() {
        // Use user provided key or fallback to env
        const apiKey = process.env.OPENROUTER_API_KEY;
        if (!apiKey) {
            console.warn('OPENROUTER_API_KEY is not set. AI features will be disabled.');
        }

        this.client = new OpenAI({
            baseURL: "https://openrouter.ai/api/v1",
            apiKey: apiKey || "dummy-key",
            defaultHeaders: {
                "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001",
                "X-Title": "Cold Email App",
            }
        });

        // specific free model requested: "google/gemini-2.0-flash-exp:free"
        this.model = "google/gemini-2.0-flash-exp:free";
    }

    async complete(prompt: string, systemPrompt?: string): Promise<string | null> {
        if (!process.env.OPENROUTER_API_KEY) return null;

        try {
            const completion = await this.client.chat.completions.create({
                model: this.model,
                messages: [
                    { role: "system", content: systemPrompt || "You are a helpful AI assistant." },
                    { role: "user", content: prompt }
                ],
            });

            return completion.choices[0]?.message?.content || null;
        } catch (error) {
            console.error('[OpenRouter] Completion failed:', error);
            return null;
        }
    }
}
