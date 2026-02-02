
import { NextResponse } from 'next/server';
import { AdvancedEmailValidator } from '@/lib/advanced-email-validator';

export const runtime = 'nodejs';

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { email } = body;

        if (!email) {
            return NextResponse.json(
                { error: 'Email is required' },
                { status: 400 }
            );
        }

        const validator = new AdvancedEmailValidator(email);
        const result = await validator.validate();

        return NextResponse.json(result);

    } catch (error) {
        console.error('Email validation error:', error);
        return NextResponse.json(
            { error: 'Internal server error during validation' },
            { status: 500 }
        );
    }
}
