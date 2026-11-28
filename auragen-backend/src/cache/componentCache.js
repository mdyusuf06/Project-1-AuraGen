// ============================================================
// COMPONENT CACHE — WEEK 4
// ============================================================

export class ComponentCache {
    constructor(options = {}) {
        this.maxSize = options.maxSize || Number(process.env.CACHE_MAX_SIZE) || 50;
        this.ttlMs = options.ttlMs || Number(process.env.CACHE_TTL_MS) || 600000;

        // Map preserves insertion order — critical for LRU
        this.cache = new Map();

        // Monitoring stats
        this.stats = { hits: 0, misses: 0, evictions: 0, expirations: 0 };

        console.log(
            `[ComponentCache] ✅ Initialized | Max: ${this.maxSize} | TTL: ${this.ttlMs / 1000}s`
        );
    }

    // ── GET ───────────────────────────────────────────────────────
    /**
     * Try to get a cached component.
     * @param {string} key
     * @returns {Object|null} Cached package or null
     */
    get(key) {
        const entry = this.cache.get(key);

        // Miss: not found
        if (!entry) {
            this.stats.misses++;
            console.log(`[ComponentCache] ❌ MISS — ${key}`);
            return null;
        }

        // Miss: expired
        if (Date.now() - entry.createdAt > this.ttlMs) {
            this.cache.delete(key);
            this.stats.misses++;
            this.stats.expirations++;
            console.log(`[ComponentCache] ⏰ EXPIRED — ${key}`);
            return null;
        }

        // Hit: move to end (most recently used)
        this.cache.delete(key);
        entry.lastAccessed = Date.now();
        entry.hits++;
        this.cache.set(key, entry);

        this.stats.hits++;
        console.log(
            `[ComponentCache] ✅ HIT — ${key} | Entry hits: ${entry.hits}`
        );

        // Return copy tagged as cached
        return {
            ...entry.package,
            metadata: {
                ...entry.package.metadata,
                fromCache: true,
                cacheHits: entry.hits,
                cachedAt: new Date(entry.createdAt).toISOString(),
            },
        };
    }

    // ── SET ───────────────────────────────────────────────────────
    /**
     * Store a generated component package.
     * @param {string} key
     * @param {Object} componentPackage
     */
    set(key, componentPackage) {
        // Evict if at capacity
        if (this.cache.size >= this.maxSize) {
            this.evictLRU();
        }

        this.cache.set(key, {
            package: componentPackage,
            createdAt: Date.now(),
            lastAccessed: Date.now(),
            hits: 0,
        });

        console.log(
            `[ComponentCache] 💾 STORED — ${key} | Size: ${this.cache.size}/${this.maxSize}`
        );
    }

    // ── LRU EVICTION ──────────────────────────────────────────────
    evictLRU() {
        // First key in Map = Least Recently Used
        const lruKey = this.cache.keys().next().value;
        if (lruKey) {
            this.cache.delete(lruKey);
            this.stats.evictions++;
            console.log(`[ComponentCache] 🗑️ LRU EVICTED — ${lruKey}`);
        }
    }

    // ── INVALIDATION ──────────────────────────────────────────────
    invalidate(key) {
        const deleted = this.cache.delete(key);
        if (deleted) console.log(`[ComponentCache] 🗑️ INVALIDATED — ${key}`);
        return deleted;
    }

    invalidateAll() {
        const count = this.cache.size;
        this.cache.clear();
        console.log(`[ComponentCache] 🗑️ CLEARED ALL — ${count} entries`);
    }

    // ── STATS ─────────────────────────────────────────────────────
    getStats() {
        const total = this.stats.hits + this.stats.misses;
        return {
            ...this.stats,
            cacheSize: this.cache.size,
            maxSize: this.maxSize,
            hitRate: total > 0
                ? `${Math.round((this.stats.hits / total) * 100)}%`
                : "0%",
        };
    }
}
