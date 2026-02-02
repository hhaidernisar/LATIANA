import { UserRole } from '@prisma/client';

export const PERMISSIONS = {
    [UserRole.ADMIN]: [
        'manage_users',
        'manage_team',
        'manage_billing',
        'view_all_campaigns',
        'create_campaign',
        'approve_campaign',
        'delete_campaign',
        'export_data',
        'manage_integrations',
    ],
    [UserRole.MANAGER]: [
        'view_all_campaigns',
        'create_campaign',
        'approve_campaign',
        'manage_assignments',
        'view_team_analytics',
    ],
    [UserRole.SDR]: [
        'view_assigned_campaigns',
        'create_campaign_draft',
        'manage_assigned_contacts',
        'view_personal_analytics',
    ],
};

export type Permission =
    | 'manage_users'
    | 'manage_team'
    | 'manage_billing'
    | 'view_all_campaigns'
    | 'create_campaign'
    | 'create_campaign_draft'
    | 'approve_campaign'
    | 'delete_campaign'
    | 'export_data'
    | 'manage_integrations'
    | 'manage_assignments'
    | 'view_team_analytics'
    | 'view_assigned_campaigns'
    | 'manage_assigned_contacts'
    | 'view_personal_analytics';

export function hasPermission(role: UserRole, permission: Permission): boolean {
    if (!role) return false;
    // Admin has all permissions implicitly or explicitly
    if (role === UserRole.ADMIN) return true;

    const rolePermissions = PERMISSIONS[role];
    return rolePermissions.includes(permission);
}

export function canApproveCampaign(role: UserRole): boolean {
    return hasPermission(role, 'approve_campaign');
}

export function canViewAllCampaigns(role: UserRole): boolean {
    return hasPermission(role, 'view_all_campaigns');
}
