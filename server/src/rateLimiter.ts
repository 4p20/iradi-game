interface BucketState {
  tokens: number;
  lastRefillMs: number;
}

/**
 * Per-socket token bucket rate limiter (max 15 events/sec by default).
 * Excess bursts are silently dropped so the event loop stays responsive.
 */
export class SocketRateLimiter {
  private readonly capacity: number;
  private readonly refillPerMs: number;
  private readonly buckets = new Map<string, BucketState>();

  constructor(maxEventsPerSecond = 15) {
    this.capacity = maxEventsPerSecond;
    this.refillPerMs = maxEventsPerSecond / 1000;
  }

  allow(socketId: string, nowMs = Date.now()): boolean {
    let bucket = this.buckets.get(socketId);
    if (!bucket) {
      bucket = {
        tokens: this.capacity,
        lastRefillMs: nowMs,
      };
      this.buckets.set(socketId, bucket);
    } else {
      const elapsedMs = Math.max(0, nowMs - bucket.lastRefillMs);
      if (elapsedMs > 0) {
        bucket.tokens = Math.min(this.capacity, bucket.tokens + elapsedMs * this.refillPerMs);
        bucket.lastRefillMs = nowMs;
      }
    }

    if (bucket.tokens < 1) {
      return false;
    }

    bucket.tokens -= 1;
    return true;
  }

  remove(socketId: string): void {
    this.buckets.delete(socketId);
  }

  size(): number {
    return this.buckets.size;
  }
}
