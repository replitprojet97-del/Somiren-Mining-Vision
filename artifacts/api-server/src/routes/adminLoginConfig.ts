export function resolveAdminLoginPassword(env: Record<string, string | undefined>): string | undefined {
  return env.NODE_ENV === "production" ? env.ADMIN_PASSWORD : env.DEV_ADMIN_PASSWORD;
}
