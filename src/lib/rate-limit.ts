interface BucketEntry {
  timestamps: number[];
}

declare global {
  // eslint-disable-next-line no-var
  var __jaringOsisRateLimit: Map<string, BucketEntry> | undefined;
}

function getStore(): Map<string, BucketEntry> {
  if (!global.__jaringOsisRateLimit) {
    global.__jaringOsisRateLimit = new Map();
  }
  return global.__jaringOsisRateLimit;
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const store = getStore();
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = store.get(key) ?? { timestamps: [] };
  const recent = existing.timestamps.filter((t) => t > cutoff);

  if (recent.length >= limit) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    store.set(key, { timestamps: recent });
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  recent.push(now);
  store.set(key, { timestamps: recent });
  return {
    allowed: true,
    remaining: Math.max(0, limit - recent.length),
    retryAfterSec: 0,
  };
}

export function clearRateLimit(key: string): void {
  getStore().delete(key);
}
