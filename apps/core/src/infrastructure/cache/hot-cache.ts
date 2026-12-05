export type CacheLookupStatus = 'HIT' | 'STALE' | 'MISS';

export interface HotCacheOptions {
  maxEntries: number;
  defaultTtlMs: number;
  staleWhileRevalidateMs: number;
}

export interface HotCacheStats {
  size: number;
  maxEntries: number;
  hits: number;
  staleHits: number;
  misses: number;
  coalesced: number;
  evictions: number;
}

interface CacheEntry<T> {
  value: T;
  freshUntil: number;
  staleUntil: number;
}

/**
 * Bounded LRU cache with TTL, Stale-While-Revalidate (SWR), and singleflight
 * request coalescing to eliminate thundering herds under high concurrency.
 */
export class HotCache {
  private readonly entries = new Map<string, CacheEntry<unknown>>();
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private readonly maxEntries: number;
  private readonly defaultTtlMs: number;
  private readonly staleWhileRevalidateMs: number;

  private hits = 0;
  private staleHits = 0;
  private misses = 0;
  private coalesced = 0;
  private evictions = 0;

  constructor(options: HotCacheOptions) {
    this.maxEntries = Math.max(1, options.maxEntries);
    this.defaultTtlMs = Math.max(0, options.defaultTtlMs);
    this.staleWhileRevalidateMs = Math.max(0, options.staleWhileRevalidateMs);
  }

  async getOrLoad<T>(
    key: string,
    loader: () => Promise<T>,
    opts?: { ttlMs?: number; swrMs?: number }
  ): Promise<{ value: T; status: CacheLookupStatus }> {
    const now = Date.now();
    const existing = this.entries.get(key) as CacheEntry<T> | undefined;

    if (existing) {
      // Promote to most-recently-used
      this.entries.delete(key);
      this.entries.set(key, existing);

      if (now < existing.freshUntil) {
        this.hits++;
        return { value: existing.value, status: 'HIT' };
      }

      if (now < existing.staleUntil) {
        this.staleHits++;
        this.revalidateInBackground(key, loader, opts);
        return { value: existing.value, status: 'STALE' };
      }

      this.entries.delete(key);
    }

    this.misses++;
    const value = await this.loadSingleflight(key, loader, opts);
    return { value, status: 'MISS' };
  }

  invalidatePrefix(prefix: string): number {
    let removed = 0;
    for (const key of this.entries.keys()) {
      if (key.startsWith(prefix)) {
        this.entries.delete(key);
        removed++;
      }
    }
    for (const key of this.inFlight.keys()) {
      if (key.startsWith(prefix)) {
        this.inFlight.delete(key);
      }
    }
    return removed;
  }

  clear(): void {
    this.entries.clear();
    this.inFlight.clear();
  }

  getStats(): HotCacheStats {
    return {
      size: this.entries.size,
      maxEntries: this.maxEntries,
      hits: this.hits,
      staleHits: this.staleHits,
      misses: this.misses,
      coalesced: this.coalesced,
      evictions: this.evictions,
    };
  }

  private revalidateInBackground<T>(
    key: string,
    loader: () => Promise<T>,
    opts?: { ttlMs?: number; swrMs?: number }
  ): void {
    if (this.inFlight.has(key)) return;
    void this.loadSingleflight(key, loader, opts).catch(() => {});
  }

  private async loadSingleflight<T>(
    key: string,
    loader: () => Promise<T>,
    opts?: { ttlMs?: number; swrMs?: number }
  ): Promise<T> {
    const running = this.inFlight.get(key) as Promise<T> | undefined;
    if (running) {
      this.coalesced++;
      return running;
    }

    const promise = (async () => {
      try {
        const value = await loader();
        this.set(key, value, opts);
        return value;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }

  private set<T>(key: string, value: T, opts?: { ttlMs?: number; swrMs?: number }): void {
    const ttlMs = opts?.ttlMs ?? this.defaultTtlMs;
    const swrMs = opts?.swrMs ?? this.staleWhileRevalidateMs;
    const now = Date.now();

    if (this.entries.has(key)) {
      this.entries.delete(key);
    } else if (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) {
        this.entries.delete(oldestKey);
        this.evictions++;
      }
    }

    this.entries.set(key, {
      value,
      freshUntil: now + ttlMs,
      staleUntil: now + ttlMs + swrMs,
    });
  }
}
