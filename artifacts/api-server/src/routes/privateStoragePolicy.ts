export const PRIVATE_BUCKET_ID = "somiren-private";

export function isPrivateBucketResponse(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;
  const bucketData = payload as { id?: unknown; public?: unknown };
  return bucketData.id === PRIVATE_BUCKET_ID && bucketData.public === false;
}
