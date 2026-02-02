import { prisma } from '@/lib/db';
import { UserRole } from '@prisma/client';
import { ActivityService } from '@/lib/services/activity/ActivityService';

export class LeadAssignmentService {
    /**
     * Assign a lead to an SDR based on availability and load.
     * Strategy: Least Loaded (Assign to SDR with fewest assigned contacts)
     * This approximates Round Robin over time and handles new team members automatically.
     */
    static async assignLead(workspaceId: string): Promise<string | null> {
        try {
            // 1. Find all eligible SDRs in the workspace
            // Note: workspaceId is currently implicit (userId), so this logic implies 
            // we are looking for users *managed* by the current user or in the same "Team".
            // Since the current Schema assumes `workspaceId` is the owner's ID, 
            // we need to find users who share this workspaceId or are linked to it.
            // 
            // In the current single-tenant-ish setup per workspace:
            // We need to query users where `workspaceId` matches.

            const sdrs = await prisma.user.findMany({
                where: {
                    workspaceId: workspaceId,
                    role: UserRole.SDR
                },
                select: { id: true }
            });

            if (sdrs.length === 0) {
                return null;
            }

            // 2. Find assign counts for each SDR
            // We can optimize this with a groupBy query
            const assignments = await prisma.contact.groupBy({
                by: ['assignedTo'],
                where: {
                    workspaceId: workspaceId,
                    assignedTo: { in: sdrs.map(s => s.id) },
                    status: 'active' // Only count active leads
                },
                _count: { id: true }
            });

            const assignmentMap = new Map<string, number>();
            assignments.forEach(a => {
                if (a.assignedTo) assignmentMap.set(a.assignedTo, a._count.id);
            });

            // 3. Find SDR with minimum load
            let minCount = Infinity;
            let candidateId = sdrs[0].id;

            for (const sdr of sdrs) {
                const count = assignmentMap.get(sdr.id) || 0;
                if (count < minCount) {
                    minCount = count;
                    candidateId = sdr.id;
                }
            }

            // Log the assignment decision (optional, maybe only when actually assigning?)
            // This method creates a "candidate", the caller (API) does the updating.
            // So we shouldn't log "LEAD_ASSIGNED" here yet because it hasn't happened.
            // Wait, the API calls this then creates the contact with `assignedTo`.
            // So technically this service just "Recommends" a lead.
            // Let's NOT log here.

            return candidateId;

        } catch (error) {
            console.error('[LeadAssignment] Error assigning lead:', error);
            return null;
        }
    }
}
