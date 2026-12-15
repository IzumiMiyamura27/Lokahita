/**
 * Lokahita Enterprise Sliding-Window Rate Limiter
 *
 * Protects authentication endpoints against credential stuffing and brute force attacks,
 * donation endpoints against card testing/fraud, and public APIs against denial-of-service.
 */

export interface RateLimitPolicy {
  windowMs: number; // Time window in milliseconds
  maxRequests: number; // Maximum allowed requests within the window
}

export const RATE_LIMIT_POLICIES: Record<string, RateLimitPolicy> = {
  auth_login: {
    windowMs: 60_000, // 1 minute
    maxRequests: 10, // 10 attempts / minute per IP
  },
  auth_register: {
    windowMs: 60_000,
    maxRequests: 5, // 5 registrations / minute per IP
  },
  donation_create: {
    windowMs: 60_000,
    maxRequests: 15, // 15 order creations / minute per IP
  },
  api_global: {
    windowMs: 60_000,
    maxRequests: 120, // 120 requests / minute
  },
};

interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  resetMs: number;
}

// In-memory sliding window bucket store: key -> array of timestamps
const hitMap = new Map<string, number[]>();
let lastSweep = Date.now();

function sweepOldEntries(): void {
  const now = Date.now();
  if (now - lastSweep < 60_000) return; // Sweep at most once per minute
  lastSweep = now;

  for (const [key, timestamps] of hitMap.entries()) {
    // Keep timestamps from the last 5 minutes
    const valid = timestamps.filter((t) => now - t < 300_000);
    if (valid.length === 0) {
      hitMap.delete(key);
    } else {
      hitMap.set(key, valid);
    }
  }
}

/**
 * Extracts client IP safely from common reverse proxy headers.
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const ip = forwarded.split(",")[0].trim();
    if (ip) return ip;
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();

  const cfIp = req.headers.get("cf-connecting-ip");
  if (cfIp) return cfIp.trim();

  return "127.0.0.1";
}

/**
 * Checks and records a request against a sliding-window rate limit policy.
 */
export function checkRateLimit(key: string, policy: RateLimitPolicy): RateLimitResult {
  sweepOldEntries();
  const now = Date.now();
  const windowStart = now - policy.windowMs;

  const existing = hitMap.get(key) ?? [];
  const currentWindowHits = existing.filter((t) => t > windowStart);

  if (currentWindowHits.length >= policy.maxRequests) {
    const oldestHit = currentWindowHits[0];
    const resetMs = Math.max(1, oldestHit + policy.windowMs - now);
    return {
      success: false,
      limit: policy.maxRequests,
      remaining: 0,
      resetMs,
    };
  }

  currentWindowHits.push(now);
  hitMap.set(key, currentWindowHits);

  const resetMs = policy.windowMs;
  return {
    success: true,
    limit: policy.maxRequests,
    remaining: policy.maxRequests - currentWindowHits.length,
    resetMs,
  };
}

/**
 * Enforces rate limiting on a Next.js API Request.
 * Returns a 429 Response if rate limited, or null if the request may proceed.
 */
export function enforceRateLimit(
  req: Request,
  policyName: keyof typeof RATE_LIMIT_POLICIES = "api_global",
): Response | null {
  // Allow bypassing in explicit local automated test environments if configured
  if (process.env.DISABLE_RATE_LIMIT === "1") {
    return null;
  }

  const policy = RATE_LIMIT_POLICIES[policyName] || RATE_LIMIT_POLICIES.api_global;
  const ip = getClientIp(req);
  const key = `${policyName}:${ip}`;

  const result = checkRateLimit(key, policy);

  if (!result.success) {
    const retryAfterSec = Math.ceil(result.resetMs / 1000);
    return Response.json(
      {
        error: "Too many requests. Please slow down and try again later.",
        retryAfterSeconds: retryAfterSec,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfterSec),
          "X-RateLimit-Limit": String(result.limit),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": String(Math.ceil((Date.now() + result.resetMs) / 1000)),
        },
      },
    );
  }

  return null;
}
