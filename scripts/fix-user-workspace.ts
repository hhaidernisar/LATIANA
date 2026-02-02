
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    const email = 'bbrandify@gmail.com';
    const workspaceId = 'oUdG5bP30Shz3Rfhei9VOOPwJkK2'; // From debug output

    console.log(`Creating/Updating user for ${email} with Workspace ID: ${workspaceId}`);

    const user = await prisma.user.upsert({
        where: { email },
        update: {
            workspaceId,
            role: 'ADMIN' // Give them admin access to be safe
        },
        create: {
            email,
            workspaceId,
            role: 'ADMIN',
            name: 'Admin User'
        }
    });

    console.log('User created/updated:', user);
}

main()
    .catch(e => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
