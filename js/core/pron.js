// Honest feedback on speaking: which words of the target sentence the speech recogniser
// understood and which it heard differently. No scores, no percentages, nothing about accent.

/**
 * @typedef {{ w: string, ok: boolean }} HeardWord   w: the word as written in the target
 * @typedef {{ words: HeardWord[], all: boolean, none: boolean }} HeardResult
 * @typedef {{ t: string, i: number }} Token         t: comparable form, i: index of its word
 */

const ONES = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun',
  'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn',
  'neunzehn'];
const TENS = ['zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];

/** Lower case, ä → ae, ß → ss, any other accent dropped (Café → cafe). */
function fold(s) {
  return s.normalize('NFC').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/\p{M}/gu, '');
}

/** Number words as digits: zwölf → 12, dreißig → 30, einundzwanzig → 21, hundert → 100. */
const NUMBERS = new Map([['hundert', '100'], ['einhundert', '100']]);
ONES.forEach((word, n) => NUMBERS.set(fold(word), String(n)));
TENS.forEach((ten, k) => {
  const value = (k + 2) * 10;
  NUMBERS.set(fold(ten), String(value));
  for (let u = 1; u <= 9; u++) {
    NUMBERS.set(fold((u === 1 ? 'ein' : ONES[u]) + 'und' + ten), String(value + u));
  }
});

/** A recogniser often writes the article as a digit: „1 Kaffee“. */
const EIN = new Set(['ein', 'eine', 'einen', 'einem', 'einer', 'eines']);
const same = (a, b) => a === b || (a === '1' && EIN.has(b)) || (b === '1' && EIN.has(a));

const UNITS = new Set(['euro', 'uhr']);
const isDigits = (t) => /^\d+$/.test(t);

/**
 * One written word in the form used for comparing: "Brötchen!" → ["broetchen"],
 * "geht's" → ["gehts"], "zwei" → ["2"], "3,50€" → ["3", "50", "euro"].
 * @param {string} piece
 * @returns {string[]}
 */
function canon(piece) {
  return fold(piece)
    .replace(/€/g, ' euro ')
    .replace(/['’‘ʼ`´]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((t) => NUMBERS.get(t) ?? t);
}

/**
 * „3,50 €“ and „8:30 Uhr“ are said „drei Euro fünfzig“ and „acht Uhr dreißig“:
 * move the unit between the two numbers of one written word.
 * @param {Token[]} toks changed in place
 */
function unitInside(toks) {
  for (let k = 0; k + 2 < toks.length; k++) {
    const [a, b, unit] = [toks[k], toks[k + 1], toks[k + 2]];
    if (a.i === b.i && isDigits(a.t) && isDigits(b.t) && UNITS.has(unit.t)) {
      toks[k + 1] = unit;
      toks[k + 2] = b;
    }
  }
}

/**
 * @param {string | null | undefined} text
 * @returns {{ words: string[], toks: Token[] }} words: as written, without surrounding punctuation
 */
function parse(text) {
  const words = [];
  const toks = [];
  for (const piece of String(text ?? '').split(/\s+/)) {
    const parts = canon(piece);
    if (!parts.length) continue; // a lone dash or quote is not a word
    for (const t of parts) toks.push({ t, i: words.length });
    words.push(piece.replace(/^\p{P}+|\p{P}+$/gu, ''));
  }
  unitInside(toks);
  return { words, toks };
}

/**
 * „geht's“ or „gehts“ in one text and „geht es“ in the other: split the short form,
 * so that both sides line up word by word.
 * @param {Token[]} toks
 * @param {Token[]} other
 * @returns {Token[]}
 */
function splitShort(toks, other) {
  const short = new Set();
  for (let k = 1; k < other.length; k++) {
    if (other[k].t === 'es') short.add(other[k - 1].t + 's');
  }
  return toks.flatMap((x) => (short.has(x.t) ? [{ t: x.t.slice(0, -1), i: x.i }, { t: 'es', i: x.i }] : [x]));
}

/**
 * Longest common subsequence: which items of `a` have a partner in `b`, in the same order.
 * One wrong word therefore does not spoil the words after it.
 * @param {string[]} a
 * @param {string[]} b
 * @returns {boolean[]} one flag per item of `a`
 */
function matched(a, b) {
  // len[i][j] = length of the longest common subsequence of a[i..] and b[j..]
  const len = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      len[i][j] = same(a[i], b[j]) ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
    }
  }
  const hit = new Array(a.length).fill(false);
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (same(a[i], b[j])) {
      hit[i] = true;
      i++;
      j++;
    } else if (len[i + 1][j] >= len[i][j + 1]) i++;
    else j++;
  }
  return hit;
}

/**
 * Compares what the recogniser wrote with the sentence she was meant to say.
 * Matching ignores case and punctuation and treats as equal: ß and ss; ä, ö, ü and ae, oe, ue;
 * geht's, gehts and geht es; digits and number words up to 100; „1“ and ein/eine/einen;
 * € and Euro. Extra words in `heard` do no harm.
 * @param {string} target the sentence as written in the content
 * @param {string | null | undefined} heard the recogniser's text; empty when it caught nothing
 * @returns {HeardResult} all: every word understood; none: no word understood
 */
export function compareHeard(target, heard) {
  const want = parse(target);
  const got = parse(heard);
  const a = splitShort(want.toks, got.toks);
  const b = splitShort(got.toks, want.toks);
  const hit = matched(a.map((x) => x.t), b.map((x) => x.t));
  const words = want.words.map((w) => ({ w, ok: true }));
  a.forEach((x, k) => {
    if (!hit[k]) words[x.i].ok = false;
  });
  return {
    words,
    all: words.length > 0 && words.every((x) => x.ok),
    none: !words.some((x) => x.ok),
  };
}

/**
 * „Hallo“ · „Hallo“ a „Danke“ · „Hallo“, „Danke“ a „Bitte“; a repeated word is named once.
 * @param {HeardWord[]} words at least one
 * @returns {{ text: string, n: number }} n: how many words are named
 */
function listCs(words) {
  const byWord = new Map();
  for (const { w } of words) {
    if (!byWord.has(w.toLowerCase())) byWord.set(w.toLowerCase(), `„${w}“`);
  }
  const quoted = [...byWord.values()];
  const last = quoted.pop();
  return { text: quoted.length ? `${quoted.join(', ')} a ${last}` : last, n: quoted.length + 1 };
}

/**
 * What Josefina says about the attempt: one kind Czech sentence or two, built only from
 * what the recogniser really understood. Never a number, a grade or a word about accent.
 * @param {HeardResult} result from compareHeard
 * @returns {string}
 */
export function feedbackCs(result) {
  if (result.none) {
    return 'Tentokrát jsem ti nerozuměla. Nevadí, poslechni si větu ještě jednou a zkus to znovu.';
  }
  if (result.all) return 'Rozuměla jsem každému slovu.';
  const good = result.words.filter((x) => x.ok);
  const bad = result.words.filter((x) => !x.ok);
  if (bad.length > good.length) {
    const { text, n } = listCs(good);
    return `Rozuměla jsem ${n === 1 ? 'slovu' : 'slovům'} ${text}. Zbytek mi tentokrát utekl. `
      + 'Poslechni si větu pomalu a zkus to ještě jednou.';
  }
  const { text, n } = listCs(bad);
  return `Rozuměla jsem všemu kromě ${text}. Poslechni si ${n === 1 ? 'ho' : 'je'} pomalu a zkus to ještě jednou.`;
}
