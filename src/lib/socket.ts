import { Emitter } from '@socket.io/redis-emitter';
import { createClient } from 'redis';

// Global emitter instance to prevent multiple connections in serverless environment
let io: Emitter | null = null;

export const getSocket = () => {
    if (io) return io;

    const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    const redisClient = createClient({ url: redisUrl });

    // Emitter doesn't need to connect usually if just publishing? 
    // Actually documentation says: "The redis client must be connected" typically for some libs, 
    // but @socket.io/redis-emitter wraps it. 
    // Wait, Emitter constructor takes a redis client.
    // We need to ensure it's connected if we are using `node-redis` v4+.

    redisClient.on('error', (err) => console.error('Redis Emitter Error', err));

    // We don't await connect here because it might be sync/async depending on usage context,
    // but for node-redis v4 we MUST connect.
    redisClient.connect().catch(err => {
        console.error('Failed to connect Redis for Emitter:', err);
    });

    io = new Emitter(redisClient);
    return io;
};
