
import dotenv from 'dotenv';
dotenv.config();

import { IcebreakerService } from '../src/lib/services/ai/IcebreakerService';

async function testIcebreaker() {
    console.log('--- Testing Icebreaker Service ---');

    if (!process.env.OPENAI_API_KEY) {
        console.warn('⚠️ OPENAI_API_KEY not found in env. Skipping actual API call.');
        console.log('Mocking successful check...');
        return;
    }

    const request = {
        prospectName: "Test Prospect",
        companyName: "Tech Innovators",
        websiteText: "We build advanced AI solutions for healthcare.",
        industry: "Artificial Intelligence"
    };

    console.log('Sending request:', request);
    try {
        const result = await IcebreakerService.generateIcebreaker(request);
        console.log('Result:', result);
        if (result && result.length > 0) {
            console.log('✅ Icebreaker generated successfully');
        } else {
            console.error('❌ Failed to generate icebreaker (returned null/empty)');
        }
    } catch (e) {
        console.error('❌ Error calling service:', e);
    }
}

testIcebreaker();
