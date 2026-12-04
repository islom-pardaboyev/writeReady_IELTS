import { getFirestore } from 'firebase-admin/firestore';

/**
 * A site-wide ceiling for something that costs money per call (an AI message,
 * an email). The per-account and per-IP limits stop one person; this stops
 * someone with many IP addresses, whose calls each look like a new visitor.
 *
 * The count is split over SHARDS documents and each call picks one at random,
 * so busy minutes do not all fight over one document (Firestore takes about
 * one write a second per document). Each shard allows limit / SHARDS, so the
 * total stops at about `limit`.
 *
 * Returns false once the period's ceiling is reached. Throws when the count
 * cannot be checked: callers refuse the call then, never let it through.
 */
const SHARDS = 10;

export async function underGlobalCap(name: string, period: string, limit: number): Promise<boolean> {
  const db = getFirestore();
  const shard = Math.floor(Math.random() * SHARDS);
  const ref = db.collection('global_caps').doc(`${name}_${shard}`);
  const perShard = Math.max(1, Math.ceil(limit / SHARDS));
  return db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data() as { period?: string; count?: number } | undefined;
    const used = d?.period === period ? (d.count ?? 0) : 0;
    if (used >= perShard) return false;
    tx.set(ref, { period, count: used + 1 });
    return true;
  });
}
