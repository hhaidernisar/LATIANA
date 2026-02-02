
const { initializeApp, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

require('dotenv').config();

async function createAdminUser() {
    const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY
        ? process.env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, '\n')
        : undefined;

    const app = initializeApp({
        credential: cert({
            projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
            clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
            privateKey: privateKey,
        }),
    });

    const auth = getAuth(app);
    const email = 'khizar@zevensai.com';
    const password = 'Tiktok@123';
    const displayName = 'Khizar';

    try {
        try {
            const userRecord = await auth.getUserByEmail(email);
            console.log('User already exists:', userRecord.uid);
            // Update password just in case
            await auth.updateUser(userRecord.uid, {
                password: password,
                displayName: displayName,
                emailVerified: true,
            });
            console.log('Updated existing user password and profile.');
        } catch (error) {
            if (error.code === 'auth/user-not-found') {
                const userRecord = await auth.createUser({
                    email: email,
                    password: password,
                    displayName: displayName,
                    emailVerified: true,
                });
                console.log('Successfully created new user:', userRecord.uid);
            } else {
                throw error;
            }
        }

        console.log(`\nSUCCESS! User ${email} is ready.`);
        console.log(`Password: ${password}`);

    } catch (error) {
        console.error('Error managing user:', error);
    } finally {
        process.exit();
    }
}

createAdminUser();
