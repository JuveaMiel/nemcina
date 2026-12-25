// Spaced repetition. The `srs` object is the plain value stored under "nem.lin.srs":
// { [id]: { box, due, added, last, seen, ok, bad } }, dates are local days "YYYY-MM-DD".
//
// A skipped day never changes a box: nothing here looks at how late an answer comes.

/**
 * @typedef {{ box: number, due: string, added: string, last: string | null,
 *             seen: number, ok: number, bad: number }} SrsItem
 * @typedef {Record<string, SrsItem>} Srs
 */

/** Days until the next review; the index is the box. */
export const INTERVALS = [1, 2, 4, 7, 14, 30, 60, 120];

const TOP_BOX = INTERVALS.length - 1;

/**
 * Calendar arithmetic on "YYYY-MM-DD" (in UTC, so summer time cannot shift a day).
 * @param {string} day
 * @param {number} n
 * @returns {string}
 */
function addDays(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Plain code-unit order: the same on every phone, whatever its language. */
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Starts tracking a sentence: box 0, due tomorrow. Does nothing when it is already tracked.
 * @param {Srs} srs
 * @param {string} id sentence id ("k1d1s1") or mistake id ("m:<at>")
 * @param {string} today
 * @returns {Srs} the same object
 */
export function add(srs, id, today) {
  if (!Object.prototype.hasOwnProperty.call(srs, id)) {
    srs[id] = { box: 0, due: addDays(today, 1), added: today, last: null, seen: 0, ok: 0, bad: 0 };
  }
  return srs;
}

/**
 * Records one answer. Right: one box up, due after that box's interval.
 * Wrong: two boxes down, due tomorrow. An unknown id is added first.
 * @param {Srs} srs
 * @param {string} id
 * @param {boolean} ok
 * @param {string} today
 * @returns {Srs} the same object
 */
export function answer(srs, id, ok, today) {
  add(srs, id, today);
  const item = srs[id];
  item.seen++;
  item.last = today;
  if (ok) {
    item.ok++;
    item.box = Math.min(item.box + 1, TOP_BOX);
    item.due = addDays(today, INTERVALS[item.box]);
  } else {
    item.bad++;
    item.box = Math.max(item.box - 2, 0);
    item.due = addDays(today, 1);
  }
  return srs;
}

/**
 * Ids that are due today or earlier: oldest due first, then lower box, then id.
 * @param {Srs} srs
 * @param {string} today
 * @param {number} [limit] at most this many; all when omitted
 * @returns {string[]}
 */
export function due(srs, today, limit) {
  const ids = Object.keys(srs)
    .filter((id) => srs[id].due <= today)
    .sort((a, b) => cmp(srs[a].due, srs[b].due) || srs[a].box - srs[b].box || cmp(a, b));
  return limit == null ? ids : ids.slice(0, Math.max(0, limit));
}

/**
 * What to review now: the due items; when there are fewer than `min`, topped up to `min`
 * with items that are not due yet, the least recently seen first (never seen = oldest).
 * @param {Srs} srs
 * @param {string} today
 * @param {{ limit?: number, min?: number, exclude?: Iterable<string> }} [opts]
 *        limit: never more than this (6); min: top up to this (3); exclude: ids to leave out
 * @returns {string[]}
 */
export function pickReview(srs, today, { limit = 6, min = 3, exclude = [] } = {}) {
  const skip = new Set(exclude);
  const picked = due(srs, today).filter((id) => !skip.has(id)).slice(0, Math.max(0, limit));
  const missing = Math.min(min, limit) - picked.length;
  if (missing > 0) {
    const later = Object.keys(srs)
      .filter((id) => srs[id].due > today && !skip.has(id))
      .sort((a, b) => cmp(srs[a].last ?? '', srs[b].last ?? '') || cmp(srs[a].added, srs[b].added) || cmp(a, b));
    picked.push(...later.slice(0, missing));
  }
  return picked;
}

/**
 * Which exercise a card gets: recognition while new, building later, speaking when strong.
 * @param {SrsItem} item
 * @param {{ canSpeak?: boolean }} [caps] canSpeak: the phone can listen to her
 * @returns {"meaning" | "listen" | "build" | "say"}
 */
export function cardKind(item, { canSpeak = false } = {}) {
  if (item.box <= 1) return item.seen % 2 === 0 ? 'meaning' : 'listen';
  if (item.box <= 3 || !canSpeak) return 'build';
  return 'say';
}

/**
 * Stops tracking an item (for example a deleted mistake).
 * @param {Srs} srs
 * @param {string} id
 * @returns {Srs} the same object
 */
export function remove(srs, id) {
  delete srs[id];
  return srs;
}

/**
 * Counts for a calm sentence such as „23 vět už umíš“. Never show them as a score.
 * @param {Srs} srs
 * @param {string} today
 * @returns {{ total: number, dueNow: number, strong: number }} strong = box 4 and up
 */
export function stats(srs, today) {
  const items = Object.values(srs);
  return {
    total: items.length,
    dueNow: items.filter((it) => it.due <= today).length,
    strong: items.filter((it) => it.box >= 4).length,
  };
}
