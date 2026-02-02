import 'dotenv/config'; // Load env vars
import '@/workers/email.worker'; // Import the worker to start it

// Keep process alive
console.log('Worker process started. Press separate worker terminal to run.');

// Handle graceful shutdown
const signals = ['SIGTERM', 'SIGINT', 'SIGQUIT'];
signals.forEach(signal => {
    process.on(signal, async () => {
        console.log(`Received ${signal}, closing worker...`);
        process.exit(0);
    });
});
