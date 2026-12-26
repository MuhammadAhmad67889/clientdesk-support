// Small in-memory rate limit for public routes. On serverless hosting
// each instance keeps its own count, so this slows abuse rather than
// stopping it outright; a shared store is the stronger fix later.

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "unknown";
}

export function rateLimited(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): Response | null {
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }
  bucket.count += 1;
  if (bucket.count <= limit) return null;
  const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
  return Response.json(
    { error: "Too many requests. Please wait a moment and try again." },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}

export function resetRateLimitsForTests() {
  buckets.clear();
}
