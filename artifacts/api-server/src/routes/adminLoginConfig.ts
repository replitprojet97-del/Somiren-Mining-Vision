import { createHash, timingSafeEqual } from "node:crypto";

export function resolveAdminLoginPassword(env: Record<string, string | undefined>): string | undefined {
  return env.NODE_ENV === "production" ? env.ADMIN_PASSWORD : env.DEV_ADMIN_PASSWORD;
}

/** Preserve the initial account while routing it through the normal lockout/session flow. */
export function matchesInitialAdministrator(
  account: { email: string; role: string; passwordHash: string | null },
  candidate: string, env: Record<string, string | undefined>,
): boolean {
  if (account.email !== "admin@somiren.local" || account.role !== "ADMIN" || account.passwordHash !== null) return false;
  const configured = resolveAdminLoginPassword(env);
  return !!configured && timingSafeEqual(createHash("sha256").update(candidate).digest(), createHash("sha256").update(configured).digest());
}
