
import { getSocket } from '@/lib/socket';

type WrappedEvent = {
    campaignId: string;
    contactId: string;
    sentEmailId: string;
    type: string;
    timestamp: string;
    [key: string]: any;
}

export class EventAggregator {
    private buffer: WrappedEvent[] = [];
    private flushInterval: NodeJS.Timeout | null = null;
    private readonly BATCH_SIZE = 50;
    private readonly FLUSH_MS = 2000;
    private workspaceId: string;

    constructor(workspaceId: string) {
        this.workspaceId = workspaceId;
        this.startTimer();
    }

    public add(event: WrappedEvent) {
        this.buffer.push(event);
        if (this.buffer.length >= this.BATCH_SIZE) {
            this.flush();
        }
    }

    private startTimer() {
        if (this.flushInterval) clearInterval(this.flushInterval);
        this.flushInterval = setInterval(() => {
            if (this.buffer.length > 0) this.flush();
        }, this.FLUSH_MS);
    }

    public flush() {
        if (this.buffer.length === 0) return;

        const eventsToSend = [...this.buffer];
        this.buffer = []; // Clear buffer immediately

        try {
            const io = getSocket();
            if (io) {
                // Group by campaign if needed, but usually we just send batch
                // The frontend listeners filter by campaignId anyway.
                io.to(`workspace:${this.workspaceId}`).emit('campaign:internal:batch-events', {
                    workspaceId: this.workspaceId,
                    events: eventsToSend,
                    timestamp: new Date().toISOString()
                });
            }
        } catch (error) {
            console.error('[EventAggregator] Failed to flush events:', error);
        }
    }

    public stop() {
        if (this.flushInterval) {
            clearInterval(this.flushInterval);
            this.flushInterval = null;
        }
        this.flush(); // Flush remaining
    }
}
