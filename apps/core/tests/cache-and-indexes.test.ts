import { Database } from 'bun:sqlite';
import { describe, expect, it } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteAuditStore } from '../src/adapters/persistence/sqlite-audit-store';
import { HotCache } from '../src/infrastructure/cache/hot-cache';

describe('HotCache (LRU + TTL + SWR + Singleflight) & DB Indexes', () => {
  it('coalesces concurrent misses via singleflight and serves subsequent hits', async () => {
    const cache = new HotCache({
      maxEntries: 10,
      defaultTtlMs: 200,
      staleWhileRevalidateMs: 500,
    });
    let loaderCalls = 0;
    const loader = async () => {
      loaderCalls++;
      await new Promise((r) => setTimeout(r, 20));
      return { ok: true, count: loaderCalls };
    };

    const concurrent = await Promise.all(
      Array.from({ length: 20 }, () => cache.getOrLoad('incidents:list', loader))
    );
    expect(loaderCalls).toBe(1);
    expect(concurrent.every((r) => r.value.count === 1)).toBe(true);

    const hit = await cache.getOrLoad('incidents:list', loader);
    expect(hit.status).toBe('HIT');
    expect(loaderCalls).toBe(1);
    expect(cache.getStats().coalesced).toBe(19);
  });

  it('evicts least-recently-used entries when maxEntries is exceeded', async () => {
    const cache = new HotCache({
      maxEntries: 2,
      defaultTtlMs: 5000,
      staleWhileRevalidateMs: 0,
    });
    await cache.getOrLoad('k1', async () => 1);
    await cache.getOrLoad('k2', async () => 2);
    // Access k1 so k2 becomes the least-recently-used key
    await cache.getOrLoad('k1', async () => 1);
    await cache.getOrLoad('k3', async () => 3);

    expect(cache.getStats().evictions).toBe(1);
    expect(cache.getStats().size).toBe(2);

    const k1 = await cache.getOrLoad('k1', async () => 99);
    const k2 = await cache.getOrLoad('k2', async () => 200);
    expect(k1.status).toBe('HIT');
    expect(k1.value).toBe(1);
    expect(k2.status).toBe('MISS');
    expect(k2.value).toBe(200);
  });

  it('serves stale entries immediately and refreshes in background during SWR window', async () => {
    const cache = new HotCache({
      maxEntries: 10,
      defaultTtlMs: 20,
      staleWhileRevalidateMs: 500,
    });
    let version = 1;
    const loader = async () => ({ version });

    const first = await cache.getOrLoad('slo:counters', loader);
    expect(first.status).toBe('MISS');
    expect(first.value.version).toBe(1);

    await new Promise((r) => setTimeout(r, 30));
    version = 2;

    const stale = await cache.getOrLoad('slo:counters', loader);
    expect(stale.status).toBe('STALE');
    expect(stale.value.version).toBe(1);

    await new Promise((r) => setTimeout(r, 15));
    const refreshed = await cache.getOrLoad('slo:counters', loader);
    expect(refreshed.status).toBe('HIT');
    expect(refreshed.value.version).toBe(2);
  });

  it('creates composite indexes and WAL/memory pragmas in SqliteAuditStore', () => {
    const dir = mkdtempSync(join(tmpdir(), 'chabagan-idx-'));
    const dbPath = join(dir, 'test.db');
    try {
      const store = new SqliteAuditStore(dbPath);
      expect(store).toBeDefined();

      const raw = new Database(dbPath, { readonly: true });
      const indexes = raw
        .query(`SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%'`)
        .all() as Array<{ name: string }>;
      const names = new Set(indexes.map((i) => i.name));
      raw.close();

      expect(names.has('idx_incidents_status_updated')).toBe(true);
      expect(names.has('idx_incidents_severity_updated')).toBe(true);
      expect(names.has('idx_incidents_service_updated')).toBe(true);
      expect(names.has('idx_history_entity_ts')).toBe(true);
      expect(names.has('idx_history_incident_ts')).toBe(true);
      expect(names.has('idx_outbox_status_created')).toBe(true);
      expect(names.has('idx_outbox_incident')).toBe(true);
      expect(names.has('idx_worker_logs_incident_ts')).toBe(true);
      expect(names.has('idx_worker_logs_level_ts')).toBe(true);
      expect(names.has('idx_corrections_service')).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
