// „čti:“ for a German text the content gives no reading of its own.
//
// Every German sentence, line and answer in kapitola-N.json carries its reading (`pron`). The
// wrong answers of a listening card are bare strings, though: in chapter 1 each of them is one
// of the learned sentences, but from chapter 2 on some are other numbers, prices and times
// („Fünf Euro fünfzig.“). Shown without a reading next to the right answer with one, they would
// give the answer away. Their reading is put together here from the content's own readings,
// word by word, and never invented: when a word has no reading anywhere, there is none.
//
//   readingBook(chapters, world?) → the readings the content holds (whole texts and single words)
//   readingOf(book, de)           → the reading of `de`, "" when it cannot be put together
//
// No DOM, no storage: pure functions over the content.

const isText = (x) => typeof x === 'string' && x.trim() !== '';

/** A text for comparing: one kind of space, no quotation marks around it. */
const whole = (s) => String(s).replace(/\s+/g, ' ').replace(/^„|“$/g, '').trim();

/** The words of a German text, lower case, without punctuation („Kaffee,“ → "kaffee"). */
const wordsOf = (de) => whole(de).split(' ')
  .map((w) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
  .filter(Boolean);

/** The words of a reading: already lower case and without punctuation; only tidied. */
const readOf = (pron) => whole(pron).split(' ').filter(Boolean);

/**
 * Collects every pair of German text and reading in the content. Texts with a {mem:…} token are
 * left out (their words change with her answers).
 * @param {object[]} chapters kapitola-N.json, any number of them
 * @param {object} [world] svet.json
 * @returns {{ exact: Map<string, string>, words: Map<string, string> }}
 *          exact: whole text → reading; words: one word → its reading (the most frequent one)
 */
export function readingBook(chapters, world = null) {
  const exact = new Map();
  /** @type {Map<string, Map<string, number>>} */
  const seen = new Map();
  const take = (de, pron) => {
    if (!isText(de) || !isText(pron) || de.includes('{mem:') || pron.includes('{mem:')) return;
    if (!exact.has(whole(de))) exact.set(whole(de), whole(pron));
    const words = wordsOf(de), read = readOf(pron);
    if (words.length !== read.length) return;            // cannot be matched word by word
    words.forEach((word, i) => {
      if (!seen.has(word)) seen.set(word, new Map());
      const counts = seen.get(word);
      counts.set(read[i], (counts.get(read[i]) ?? 0) + 1);
    });
  };
  const walk = (node) => {
    if (Array.isArray(node)) { for (const item of node) walk(item); return; }
    if (!node || typeof node !== 'object') return;
    take(node.de, node.pron);
    take(node.askDe, node.askPron);
    take(node.openDe, node.openPron);
    take(node.titleDe, node.titlePron);
    for (const value of Object.values(node)) walk(value);
  };
  walk(chapters ?? []);
  walk(world ?? null);
  const words = new Map();
  for (const [word, counts] of seen) {
    words.set(word, [...counts].sort((a, b) => b[1] - a[1])[0][0]);
  }
  return { exact, words };
}

/** One word: as the content reads it, or a number put together like „fünfundzwanzig“. */
function wordReading(words, word) {
  if (words.has(word)) return words.get(word);
  const parts = word.match(/^(.+)und(.+ig)$/);            // zweiundfünfzig = zwei + und + fünfzig
  if (!parts) return '';
  const unit = words.get(parts[1] === 'ein' ? 'ein' : parts[1]) ?? '';
  const ten = words.get(parts[2]) ?? '';
  return unit && ten ? `${unit}-unt-${ten}` : '';
}

/**
 * @param {{ exact: Map<string, string>, words: Map<string, string> }} book what `readingBook` returned
 * @param {string} de a German text
 * @returns {string} its reading; "" when a word of it has no reading in the content
 */
export function readingOf(book, de) {
  if (!book || !isText(de)) return '';
  const known = book.exact.get(whole(de));
  if (known) return known;
  const out = [];
  for (const word of wordsOf(de)) {
    const read = wordReading(book.words, word);
    if (!read) return '';
    out.push(read);
  }
  return out.join(' ');
}
