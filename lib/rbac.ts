export type WorkspaceRole = "owner" | "admin" | "member";

/** True if role is at least the required minimum (owner > admin > member) */
export function hasRole(userRole: WorkspaceRole | null, required: WorkspaceRole): boolean {
  if (!userRole) return false;
  const rank: Record<WorkspaceRole, number> = { member: 1, admin: 2, owner: 3 };
  return rank[userRole] >= rank[required];
}
