import { createHash, timingSafeEqual } from "node:crypto";

export const INITIAL_ADMIN_ACCOUNT_EMAIL = "admin@somiren.local";

export function resolveAdminLoginPassword(env: Record<string, string | undefined>): string | undefined {
  return env.NODE_ENV === "production" ? env.ADMIN_PASSWORD : env.DEV_ADMIN_PASSWORD;
}

export function resolveAdminLoginEmail(env: Record<string, string | undefined>): string {
  return env.ADMIN_LOGIN_EMAIL?.trim().toLowerCase() || INITIAL_ADMIN_ACCOUNT_EMAIL;
}

export function resolveAdminAccountEmail(
  submittedEmail: string,
  env: Record<string, string | undefined>,
): string | undefined {
  const normalizedEmail = submittedEmail.trim().toLowerCase();
  const configuredLoginEmail = resolveAdminLoginEmail(env);

  if (normalizedEmail === configuredLoginEmail) return INITIAL_ADMIN_ACCOUNT_EMAIL;
  if (normalizedEmail === INITIAL_ADMIN_ACCOUNT_EMAIL && configuredLoginEmail !== INITIAL_ADMIN_ACCOUNT_EMAIL) {
    return undefined;
  }

  return normalizedEmail;
}

/** Preserve the initial account while routing it through the normal lockout/session flow. */
export function matchesInitialAdministrator(
  account: { email: string; role: string; passwordHash: string | null },
  candidate: string, env: Record<string, string | undefined>,
): boolean {
  if (account.email !== INITIAL_ADMIN_ACCOUNT_EMAIL || account.role !== "ADMIN" || account.passwordHash !== null) return false;
  const configured = resolveAdminLoginPassword(env);
  return !!configured && timingSafeEqual(createHash("sha256").update(candidate).digest(), createHash("sha256").update(configured).digest());
}
