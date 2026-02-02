import prisma from '@/lib/db';

export class WebhookService {
    /**
     * Trigger webhook notifications for subscribed events
     */
    static async triggerWebhook(workspaceId: string, event: string, payload: any) {
        try {
            // Find active integrations that subscribe to webhooks -> In this app, maybe assumed all 'slack-webhook' integrations want events?
            // Or config has 'subscribedEvents'.
            // Let's assume 'slack_webhook' integration slug.

            const integrations = await prisma.integration.findMany({
                where: {
                    workspaceId,
                    isActive: true,
                    slug: { in: ['slack_webhook', 'teams_webhook'] }
                }
            });

            for (const integration of integrations) {
                const config = integration.config as any;
                if (!config?.url) continue;

                // Optional: Check if event is subscribed
                // if (config.events && !config.events.includes(event)) continue;

                await this.sendPayload(config.url, event, payload, integration.slug);
            }

        } catch (error) {
            console.error('[WebhookService] Error triggering webhooks:', error);
        }
    }

    private static async sendPayload(url: string, event: string, data: any, type: string) {
        try {
            // Format payload based on destination type
            let body: any;

            if (type === 'slack_webhook') {
                body = {
                    text: `[Cold Email App] New Event: ${event}`,
                    blocks: [
                        {
                            type: 'section',
                            text: {
                                type: 'mrkdwn',
                                text: `*New Event: ${event}*\n${JSON.stringify(data, null, 2)}`
                            }
                        }
                    ]
                };
            } else if (type === 'teams_webhook') {
                body = {
                    "@type": "MessageCard",
                    "@context": "http://schema.org/extensions",
                    "themeColor": "0076D7",
                    "summary": `New Event: ${event}`,
                    "sections": [{
                        "activityTitle": `New Event: ${event}`,
                        "text": JSON.stringify(data, null, 2)
                    }]
                };
            } else {
                body = { event, data, timestamp: new Date().toISOString() };
            }

            await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            });

        } catch (error) {
            console.error(`[WebhookService] Failed to send to ${url}:`, error);
        }
    }
}
