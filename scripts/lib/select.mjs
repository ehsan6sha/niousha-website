// Ordering, top-ten selection, pagination and the sync shrink guard.

/** Newest first; items with the same date keep a stable order by id. */
export function sortNewestFirst(items) {
  return [...items].sort((a, b) => {
    const diff = (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0);
    return diff !== 0 ? diff : String(a.id).localeCompare(String(b.id));
  });
}

/**
 * The items shown on the n dots at the top, padded with null for empty dots.
 * Up to n items: all of them. More than n: the latest n tagged top, topped up
 * from the latest others when fewer than n are tagged.
 */
export function selectTop(items, n = 10) {
  const sorted = sortNewestFirst(items);
  let chosen = sorted;
  if (sorted.length > n) {
    const tops = sorted.filter((x) => x.isTop).slice(0, n);
    const taken = new Set(tops.map((x) => x.id));
    const fill = sorted.filter((x) => !taken.has(x.id)).slice(0, n - tops.length);
    chosen = sortNewestFirst([...tops, ...fill]);
  }
  const out = chosen.slice(0, n);
  while (out.length < n) out.push(null);
  return out;
}

/** Splits items into pages for the laptop / phone screen. */
export function paginate(items, perPage = 10) {
  const pages = [];
  for (let i = 0; i < items.length; i += perPage) pages.push(items.slice(i, i + perPage));
  return pages;
}

/**
 * Refuses a sync result that looks like a failed fetch rather than a real change:
 * everything gone, or more than half gone at once.
 */
export function guardShrink({ previous, next, force = false }) {
  if (force) return { ok: true, reason: 'forced' };
  if (previous > 0 && next === 0) {
    return { ok: false, reason: `the source returned no posts but ${previous} were published before` };
  }
  if (previous >= 4 && next < previous / 2) {
    return { ok: false, reason: `posts dropped from ${previous} to ${next}, more than half at once` };
  }
  return { ok: true, reason: 'ok' };
}
