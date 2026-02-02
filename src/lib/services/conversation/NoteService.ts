import { prisma } from '@/lib/db';
import { ActivityService } from '@/lib/services/activity/ActivityService';

export class NoteService {
    /**
     * Create a new note and process mentions
     */
    static async createNote(data: {
        conversationId: string;
        userId: string;
        content: string;
        isPrivate: boolean;
    }) {
        const note = await prisma.uniboxNote.create({
            data: {
                conversationId: data.conversationId,
                userId: data.userId,
                content: data.content,
                isPrivate: data.isPrivate
            }
        });

        // Async process mentions to not block response
        this.processMentions(note.id, data.content, data.conversationId, data.userId).catch(console.error);

        return note;
    }

    /**
     * Process @mentions in content
     * For now, we support @User Name or similar, but ideally we'd use IDs.
     * Let for simplicity assume format @[Name](userId) or just raw text pattern matching.
     * We'll implement a simple text matching for now or a regex for likely names.
     */
    private static async processMentions(noteId: string, content: string, conversationId: string, authorId: string) {
        // Regex to find @mentions. Assumes format @username or similar.
        // Let's look for @ followed by word characters.
        const mentionRegex = /@(\w+)/g;
        const matches = content.match(mentionRegex);

        if (!matches) return;

        const workspaceId = (await prisma.uniboxNote.findUnique({
            where: { id: noteId },
            include: { conversation: { select: { workspaceId: true } } }
        }))?.conversation.workspaceId;

        if (!workspaceId) return;

        for (const match of matches) {
            const username = match.substring(1); // remove @

            // fuzzy match user
            const mentionedUser = await prisma.user.findFirst({
                where: {
                    OR: [
                        { name: { contains: username, mode: 'insensitive' } },
                        { email: { contains: username, mode: 'insensitive' } }
                    ]
                }
            });

            if (mentionedUser) {
                // Log activity
                await ActivityService.logActivity({
                    workspaceId,
                    userId: authorId,
                    action: 'MENTIONED_USER',
                    entityType: 'NOTE',
                    entityId: noteId,
                    metadata: {
                        mentionedUserId: mentionedUser.id,
                        conversationId
                    }
                });

                // TODO: Send notification (Email/Slack/System)
                console.log(`[NoteService] User ${authorId} mentioned ${mentionedUser.email} in note ${noteId}`);
            }
        }
    }
}
