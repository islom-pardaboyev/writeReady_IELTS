/**
 * Firestore's `in` filter takes at most 30 values, so a longer list of ids is
 * asked in slices of 30: one query per slice instead of one per id. Used by
 * the admin screens that look at a whole list of teachers or students at once.
 */
export const IN_LIMIT = 30;

/** The list cut into pieces of at most `size`, in order; no pieces for an empty list. */
export function slices<T>(list: readonly T[], size = IN_LIMIT): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
