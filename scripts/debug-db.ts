
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('--- USERS ---');
    const users = await prisma.user.findMany();
    if (users.length === 0) {
        console.log('No users found.');
    } else {
        users.forEach(u => {
            console.log(`User: ${u.email}, ID: ${u.id}, WorkspaceID: ${u.workspaceId}, Role: ${u.role}`);
        });
    }

    console.log('\n--- EMAIL ACCOUNTS ---');
    const accounts = await prisma.emailAccount.findMany({ select: { id: true, email: true, workspaceId: true } });
    if (accounts.length === 0) {
        console.log('No email accounts found.');
    } else {
        accounts.forEach(a => {
            console.log(`Account Email: ${a.email}, WorkspaceID: ${a.workspaceId}`);
        });
    }
}

main()
    .catch(e => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
