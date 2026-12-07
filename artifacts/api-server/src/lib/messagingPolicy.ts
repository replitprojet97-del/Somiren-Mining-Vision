/** Messaging is a built-in collaborator capability, not an individual grant.
 * Authentication, active-account and workspace-read checks still apply.
 * This does not grant access to anyone else's conversations.
 */
export function hasDefaultMessagingAccess(role: string): boolean {
  return role === "COLLABORATOR" || role === "EXECUTIVE_ASSISTANT_STRATEGIC_ADVISOR";
}

export function effectiveWorkspacePermissions(role: string, permissions: string[]): string[] {
  return hasDefaultMessagingAccess(role) && !permissions.includes("USE_INTERNAL_MESSAGING")
    ? [...permissions, "USE_INTERNAL_MESSAGING"]
    : [...permissions];
}
