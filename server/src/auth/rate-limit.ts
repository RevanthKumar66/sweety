export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

interface AttemptWindow {
  timestamps: number[];
}

export class AttemptLimiter {
  private readonly windows = new Map<string, AttemptWindow>();

  constructor(
    private readonly maxAttempts: number,
    private readonly windowMs: number,
    private readonly maxKeys = 5_000,
    private readonly now: () => number = () => Date.now(),
  ) {}

  check(key: string): RateLimitDecision {
    this.evictExpired();
    const current = this.now();
    const windowStart = current - this.windowMs;
    const existing = this.windows.get(key);
    if (!existing) {
      return { allowed: true, retryAfterSeconds: 0 };
    }

    existing.timestamps = existing.timestamps.filter((stamp) => stamp > windowStart);
    if (existing.timestamps.length === 0) {
      this.windows.delete(key);
      return { allowed: true, retryAfterSeconds: 0 };
    }

    if (existing.timestamps.length >= this.maxAttempts) {
      const oldest = existing.timestamps[0] ?? current;
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((oldest + this.windowMs - current) / 1000)),
      };
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }

  consume(key: string): RateLimitDecision {
    const decision = this.check(key);
    if (!decision.allowed) {
      return decision;
    }

    const current = this.now();
    const existing = this.windows.get(key) ?? { timestamps: [] };
    existing.timestamps.push(current);
    this.windows.set(key, existing);
    this.enforceBound();
    return { allowed: true, retryAfterSeconds: 0 };
  }

  reset(key: string): void {
    this.windows.delete(key);
  }

  release(key: string): void {
    const existing = this.windows.get(key);
    if (!existing || existing.timestamps.length === 0) {
      return;
    }

    existing.timestamps.pop();
    if (existing.timestamps.length === 0) {
      this.windows.delete(key);
    }
  }

  size(): number {
    this.evictExpired();
    return this.windows.size;
  }

  private evictExpired(): void {
    const windowStart = this.now() - this.windowMs;
    for (const [key, window] of this.windows) {
      window.timestamps = window.timestamps.filter((stamp) => stamp > windowStart);
      if (window.timestamps.length === 0) {
        this.windows.delete(key);
      }
    }
  }

  private enforceBound(): void {
    if (this.windows.size <= this.maxKeys) {
      return;
    }

    const overflow = this.windows.size - this.maxKeys;
    const keys = this.windows.keys();
    for (let index = 0; index < overflow; index += 1) {
      const next = keys.next();
      if (next.done) {
        break;
      }
      this.windows.delete(next.value);
    }
  }
}
