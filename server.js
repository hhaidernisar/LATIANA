const { createServer } = require('http');
const { parse } = require('url');
const next = require('next');
const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const { createClient } = require('redis');

const dev = process.env.NODE_ENV !== 'production';
const hostname = 'localhost';
const port = parseInt(process.env.PORT || '3000', 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

// Redis setup for Adapter
const pubClient = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
const subClient = pubClient.duplicate();

app.prepare().then(async () => {
    // Try to connect to Redis with a timeout
    let useRedis = false;
    try {
        await Promise.race([
            Promise.all([pubClient.connect(), subClient.connect()]),
            new Promise((_, reject) => setTimeout(() => reject(new Error('Redis connection timeout')), 2000))
        ]);
        useRedis = true;
        console.log('> Redis connected, using Redis adapter');
    } catch (err) {
        console.log('> Redis connection failed or timed out, falling back to in-memory adapter');
        console.error('  Error:', err.message);
    }

    const httpServer = createServer((req, res) => {
        const parsedUrl = parse(req.url, true);
        handle(req, res, parsedUrl);
    });

    const ioConfig = {
        cors: {
            origin: "*", // Adjust for production
            methods: ["GET", "POST"]
        }
    };

    if (useRedis) {
        // Create adapter using the connected clients
        // Config: pubClient and subClient must be connected
        ioConfig.adapter = createAdapter(pubClient, subClient);
        console.log('> Socket.io configured with Redis Adapter');
    } else {
        console.log('> Socket.io using default in-memory adapter');
    }

    const io = new Server(httpServer, ioConfig);

    io.on('connection', (socket) => {
        // console.log('Client connected:', socket.id);

        socket.on('join-workspace', (workspaceId) => {
            socket.join(`workspace:${workspaceId}`);
            // console.log(`Socket ${socket.id} joined workspace:${workspaceId}`);
        });

        socket.on('join-user', (userId) => {
            socket.join(`user:${userId}`);
        });

        socket.on('disconnect', () => {
            // console.log('Client disconnected:', socket.id);
        });
    });

    httpServer.listen(port, () => {
        console.log(`> Ready on http://${hostname}:${port}`);
        console.log('> Socket.io server initialized');

        // Background Worker removed (Now using synchronous processing via API)
        // Background Worker removed (Now using synchronous processing via API)
        console.log('[Server] Background worker disabled (using direct API processing).');

        // [FIX] Auto-Polling for Dev/Local Mode
        // Since we don't have Vercel Cron in local dev, we simulate it here.
        if (dev) {
            const CRON_URL = `http://${hostname}:${port}/api/cron/process-campaigns`;
            console.log(`[Server] Initializing local cron trigger to ${CRON_URL} (every 60s)`);

            setInterval(async () => {
                try {
                    console.log('[Server] Triggering local campaign processing...');
                    // Add secret header if needed, defaulting to 'dev-secret' as seen in cron route
                    await fetch(CRON_URL, {
                        headers: { 'Authorization': 'Bearer dev-secret' }
                    });
                } catch (e) {
                    console.error('[Server] Local cron trigger failed:', e.message);
                }
            }, 60 * 1000); // Check every 1 minute
        }
    });
}).catch(err => {
    console.error('Error starting server:', err);
    process.exit(1);
});
