import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
    plugins: [react()],
    test: {
        environment: 'jsdom',
        globals: true,
        setupFiles: './src/test/setup.ts',
        alias: {
            '@': path.resolve(__dirname, './src')
        },
        env: {
            // Mock environment variables for testing
            DATABASE_URL: 'postgresql://postgres:password@localhost:5432/test_db',
            REDIS_URL: 'redis://localhost:6379',
            NEXT_PUBLIC_APP_URL: 'http://localhost:3001'
        }
    },
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src')
        }
    }
});
