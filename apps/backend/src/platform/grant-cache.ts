/*
 * Per-instance grant cache (ADR 0007, P1-19, record 5). A bounded LRU, no dependency: 1000 entries per backend
 * instance, each valid for 60 s on a monotonic clock, keyed by user documentId and application slug, and tagged with
 * the user's numeric id and grantsGeneration so a hit is only valid for the same row at the same generation.
 * Invalidation bumps an epoch: a fill that started before it can never insert afterwards.
 */

export const GRANT_CACHE_CAPACITY = 1000;
export const GRANT_CACHE_TTL_MS = 60_000;

export type CacheEntry<T> = { value: T; userId: number; generation: number; expiresAt: number };
type Clock = () => number;

export class GrantCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>();
  private globalEpoch = 0;
  private readonly userEpochs = new Map<string, number>();

  constructor(
    private readonly capacity = GRANT_CACHE_CAPACITY,
    private readonly ttlMs = GRANT_CACHE_TTL_MS,
    private readonly now: Clock = () => performance.now(),
  ) {}

  static key(userDocumentId: string, applicationSlug: string): string {
    return JSON.stringify([userDocumentId, applicationSlug]);
  }

  /** A hit only for the same numeric row at the same generation, before expiry; anything else is a miss and evicted. */
  get(userDocumentId: string, applicationSlug: string, userId: number, generation: number): T | undefined {
    const key = GrantCache.key(userDocumentId, applicationSlug);
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.userId !== userId || entry.generation !== generation || this.now() >= entry.expiresAt) {
      this.entries.delete(key);
      return undefined;
    }
    // Most recently used last.
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  /** The epoch a fill must present to insert: changed by any invalidation that could affect this user. */
  epoch(userDocumentId: string): string {
    return `${this.globalEpoch}:${this.userEpochs.get(userDocumentId) ?? 0}`;
  }

  set(userDocumentId: string, applicationSlug: string, epoch: string, entry: Omit<CacheEntry<T>, "expiresAt">): boolean {
    if (epoch !== this.epoch(userDocumentId)) return false;
    const key = GrantCache.key(userDocumentId, applicationSlug);
    this.entries.delete(key);
    this.entries.set(key, { ...entry, expiresAt: this.now() + this.ttlMs });
    while (this.entries.size > this.capacity) this.entries.delete(this.entries.keys().next().value as string);
    return true;
  }

  evictUser(userDocumentId: string): void {
    this.userEpochs.set(userDocumentId, (this.userEpochs.get(userDocumentId) ?? 0) + 1);
    for (const key of [...this.entries.keys()]) if ((JSON.parse(key) as string[])[0] === userDocumentId) this.entries.delete(key);
  }

  clear(): void {
    this.globalEpoch += 1;
    this.userEpochs.clear();
    this.entries.clear();
  }

  get size(): number {
    return this.entries.size;
  }
}

/*
 * The cache is held on the instance under a process-wide symbol, not in a module-level map, so every loaded copy of
 * this module (the served build and a test's direct import of the policies) reads and clears the same cache.
 */
const CACHE_SLOT = Symbol.for("idambox.platform.grantCache");

type CacheHost = { [CACHE_SLOT]?: GrantCache<unknown> };

/** One cache per backend instance; separate instances and test runs share nothing. */
export function grantCacheFor<T>(strapi: object): GrantCache<T> {
  const host = strapi as CacheHost;
  let cache = host[CACHE_SLOT];
  if (!cache) {
    cache = new GrantCache<unknown>();
    Object.defineProperty(host, CACHE_SLOT, { value: cache, enumerable: false, configurable: false, writable: false });
  }
  return cache as GrantCache<T>;
}
