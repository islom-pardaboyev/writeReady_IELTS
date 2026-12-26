/**
 * A small per-instance cache for a read that is the same for every visitor and
 * changes rarely (the home page's numbers, the supporters' wall). The CDN
 * header on those routes already answers repeats of the same address, but a
 * visitor who adds `?x=1` to it, or a CDN region that has not seen it yet,
 * still reaches the function, and each such request would read Firestore
 * again. This keeps the answer on a warm server for `ms`, so those reads
 * happen about once per `ms` per instance.
 *
 *  - Callers that arrive while the first read is still going share it.
 *  - A read that fails is never kept; neither is one `keep` turns down (a
 *    partial answer, say), so the next request tries again.
 *  - `clear()` forgets the answer, for the code that has just changed it.
 *
 * Never use this for anything that depends on who is asking, or that decides a
 * credit, a limit or a charge: those are read fresh every time.
 */
export interface TtlCache<T> {
  get(load: () => Promise<T>, keep?: (value: T) => boolean): Promise<T>;
  clear(): void;
}

export function ttlCache<T>(ms: number): TtlCache<T> {
  let hit: { at: number; value: Promise<T> } | null = null;
  return {
    get(load, keep) {
      const now = Date.now();
      // A clock that went backwards must not keep an old answer for ever.
      if (hit && now >= hit.at && now - hit.at < ms) return hit.value;
      const value = load();
      const mine = { at: now, value };
      hit = mine;
      const forget = () => { if (hit === mine) hit = null; };
      value.then((v) => { if (keep && !keep(v)) forget(); }, forget);
      return value;
    },
    clear() {
      hit = null;
    },
  };
}
