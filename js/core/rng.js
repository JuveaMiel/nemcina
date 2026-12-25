// A tiny deterministic random generator, so that shuffles can be repeated and tested.
// Typical use: const rnd = mulberry32(seedFrom(dayId + today)); shuffled(tiles, rnd)

/**
 * Turns any string into a 32-bit seed (FNV-1a over UTF-16 code units).
 * @param {string} str
 * @returns {number} integer in [0, 2^32)
 */
export function seedFrom(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * The mulberry32 generator: the same seed always gives the same sequence.
 * @param {number} seed any number; only its low 32 bits are used
 * @returns {() => number} function returning numbers in [0, 1)
 */
export function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A shuffled copy (Fisher–Yates). The input array is not changed.
 * @template T
 * @param {readonly T[]} array
 * @param {() => number} [rnd] returns numbers in [0, 1); Math.random when omitted
 * @returns {T[]}
 */
export function shuffled(array, rnd = Math.random) {
  const a = array.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * `n` elements from distinct positions of the array, in random order.
 * Returns the whole array (shuffled) when it has fewer than `n` elements.
 * @template T
 * @param {readonly T[]} array
 * @param {number} n
 * @param {() => number} [rnd] returns numbers in [0, 1); Math.random when omitted
 * @returns {T[]}
 */
export function pick(array, n, rnd = Math.random) {
  return shuffled(array, rnd).slice(0, Math.max(0, n));
}
