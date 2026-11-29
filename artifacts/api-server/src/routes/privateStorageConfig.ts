export type PrivateStorageConfig = { baseUrl: string; secret: string };

export function resolvePrivateStorageConfig(env: Record<string, string | undefined>): PrivateStorageConfig | undefined {
  const isProduction = env.NODE_ENV === "production";
  const baseUrl = (isProduction ? env.SUPABASE_URL : env.SUPABASE_DEV_URL)?.trim().replace(/\/+$/, "");
  const secret = isProduction ? env.SUPABASE_SECRET_KEY : env.SUPABASE_DEV_SECRET_KEY;
  return baseUrl && secret ? { baseUrl, secret } : undefined;
}
