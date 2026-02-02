import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import prisma from '@/lib/db';

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { email, password, name } = body;

        if (!email || !password) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        // Check if user exists
        const existingUser = await prisma.user.findUnique({
            where: { email }
        });

        if (existingUser) {
            return NextResponse.json({ error: 'User already exists' }, { status: 400 });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 12);

        // Create user
        const user = await prisma.user.create({
            data: {
                email,
                name,
                password: hashedPassword,
                // We implicitly assume workspaceId = user.id for now if not set, 
                // or we could set it to user.id after creation, but circular dependency.
                // The app logic seems to fallback to user.id if workspaceId is null.
                role: 'ADMIN', // Default role for new signup? Or 'SDR'? Let's go with 'ADMIN' or 'OWNER' for a personal signup.
                // Schema default is 'SDR'. Let's explicitly set 'ADMIN' for the first user of a "workspace" (themselves).
            }
        });

        // Optional: Create a default Workspace entity if the app relies on it existing in the Workspace table.
        // But per previous context, relations were removed/relaxed. 
        // Let's stick to just User creation to minimalize side effects, unless we know we need a Workspace record.

        return NextResponse.json({
            success: true,
            user: {
                id: user.id,
                email: user.email,
                name: user.name
            }
        });

    } catch (error) {
        console.error('Registration error:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
