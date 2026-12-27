/** Deterministic mulberry32 PRNG so sample games and tests stay stable. */
export function createRng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickWeighted<T>(rng: () => number, items: T[], weight: (item: T) => number): T {
  const total = items.reduce((sum, item) => sum + Math.max(0.0001, weight(item)), 0);
  let cursor = rng() * total;
  for (const item of items) {
    cursor -= Math.max(0.0001, weight(item));
    if (cursor <= 0) return item;
  }
  return items[items.length - 1];
}
