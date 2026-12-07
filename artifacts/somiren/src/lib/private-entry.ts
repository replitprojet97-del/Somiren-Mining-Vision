type Profile = { role: string; permissions: readonly string[] };

export function canAccessAdministration(profile: Profile): boolean {
  return profile.role === "ADMIN" || profile.permissions.includes("MANAGE_USERS") || profile.permissions.includes("MANAGE_PERMISSIONS");
}

export function privateEntry(profile: Profile): string {
  return canAccessAdministration(profile) ? "/admin" : "/espace-collaborateur";
}
