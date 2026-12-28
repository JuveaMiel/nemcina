// Pure helpers of the app shell: the route table, Czech plural forms, the greeting on the
// home screen and the eight places of the map. No DOM, no storage, no clock: everything is
// passed in, so it runs under `node --test`.

import { chapterState } from './content.js';

/* ---------- routes ---------- */

/** Route name → screen module in js/ui/ (without ".js"). */
export const ROUTES = {
  mesto: 'home',
  chvilka: 'day',
  rozhovor: 'day',
  denik: 'denik',
  pohlednice: 'pohlednice',
  byt: 'byt',
  nastaveni: 'nastaveni',
};

/** Addresses of the old app (and of the mock-ups) → where they live now. */
export const ALIASES = {
  lekce: 'denik/fraze',
  chyby: 'denik/opravy',
  mestecko: 'mesto',
};

/** Sub-pages a route knows; anything else falls back to the route itself. */
const SUBS = { denik: ['opravy', 'fraze'] };

/** Routes that fill the whole screen (no bottom navigation). */
export const IMMERSIVE = ['chvilka', 'rozhovor'];

/**
 * @param {string} hash location.hash, e.g. "#denik/opravy" or "#chvilka?mode=quick"
 * @returns {{ name: string, sub: string, params: Record<string, string>, module: string,
 *             canonical: string, rewrite: boolean }}
 *          `canonical` is the hash as it should stand in the address bar (with "#");
 *          `rewrite` is true when the given hash was an alias, unknown or empty.
 */
export function parseRoute(hash) {
  const raw = String(hash ?? '').replace(/^#/, '');
  const cut = raw.indexOf('?');
  let path = (cut < 0 ? raw : raw.slice(0, cut)).replace(/\/+$/, '');
  const query = cut < 0 ? '' : raw.slice(cut + 1);
  if (Object.hasOwn(ALIASES, path)) path = ALIASES[path];

  let [name, sub = ''] = path.split('/');
  if (!Object.hasOwn(ROUTES, name)) { name = 'mesto'; sub = ''; }
  if (!(SUBS[name] ?? []).includes(sub)) sub = '';

  /** @type {Record<string, string>} */
  const params = {};
  if (Object.hasOwn(ROUTES, path.split('/')[0])) {
    for (const pair of query.split('&')) {
      if (!pair) continue;
      const eq = pair.indexOf('=');
      const key = safeDecode(eq < 0 ? pair : pair.slice(0, eq));
      if (key) params[key] = safeDecode(eq < 0 ? '' : pair.slice(eq + 1));
    }
  }
  const keptQuery = Object.keys(params).length ? '?' + query : '';
  const canonical = '#' + name + (sub ? '/' + sub : '') + keptQuery;
  return { name, sub, params, module: ROUTES[name], canonical, rewrite: canonical !== '#' + raw };
}

function safeDecode(text) {
  try { return decodeURIComponent(text.replace(/\+/g, ' ')); } catch { return text; }
}

/* ---------- Czech ---------- */

/**
 * „1 větu“, „3 věty“, „23 vět“: the form after „Už umíš říct…“ (accusative).
 * @param {number} n
 * @returns {string}
 */
export function pluralVet(n) {
  return n === 1 ? 'větu' : n >= 2 && n <= 4 ? 'věty' : 'vět';
}

export const SEASON_CS = { jaro: 'Jaro', leto: 'Léto', podzim: 'Podzim', zima: 'Zima' };
export const PART_CS = { rano: 'ráno', den: 'den', vecer: 'večer', noc: 'noc' };

/* ---------- progress in numbers the home screen shows ---------- */

/**
 * How many sentences she has met: the sentences of every finished day.
 * @param {{ days?: { id: string, sentences?: unknown[] }[] }[]} chapters
 * @param {{ done?: Record<string, unknown> } | null | undefined} progress
 * @returns {number}
 */
export function knownSentences(chapters, progress) {
  const done = progress?.done ?? {};
  let count = 0;
  for (const chapter of chapters ?? []) {
    for (const day of chapter?.days ?? []) {
      if (done[day.id]) count += (day.sentences ?? []).length;
    }
  }
  return count;
}

/* ---------- Josefina's greeting ---------- */

const HELLO = { rano: 'Dobré ráno!', den: 'Ahoj!', vecer: 'Krásný večer!', noc: 'Ahoj!' };

const TODAY_LINE = {
  rano: 'Čaj je hotový, začneme, až budeš chtít.',
  den: 'To jsem ráda, že jsi tady.',
  vecer: 'Udělej si pohodlí, začneme, až budeš chtít.',
  noc: 'Tichá chvilka jen pro nás dvě.',
};

/** @param {number} gapDays @returns {"1-2" | "3-7" | "8+" | null} */
function gapBand(gapDays) {
  if (!(gapDays >= 1)) return null;
  return gapDays <= 2 ? '1-2' : gapDays <= 7 ? '3-7' : '8+';
}

/**
 * What Josefina says on the home screen. By time of day; after a day or more away she adds a
 * welcome-back line from svet.json. Never a reproach and never a number.
 * @param {{ part: "rano" | "den" | "vecer" | "noc", gapDays?: number, first?: boolean,
 *           allDone?: boolean, doneToday?: boolean, welcomeBack?: { gap: string, cs: string }[],
 *           pick?: number }} o
 *        first: nothing finished yet; allDone: every written day is finished;
 *        doneToday: she has finished a day today and the next one is ready (it can wait);
 *        pick: any whole number that chooses among equal lines (e.g. the day of the month)
 * @returns {string} Czech text without quotation marks
 */
export function greetingCs({ part, gapDays = 0, first = false, allDone = false, doneToday = false, welcomeBack = [], pick = 0 }) {
  const hello = HELLO[part] ?? HELLO.den;
  if (first) return `${hello} Jsem Josefina. Pojď dál, ukážu ti tvůj nový byt.`;
  if (doneToday && !allDone) return 'Dnešek máš hotový. Další den na tebe v klidu počká.';

  const band = gapBand(gapDays);
  const lines = band ? (welcomeBack ?? []).filter((w) => w?.gap === band && typeof w.cs === 'string') : [];
  if (lines.length) {
    const line = lines[Math.abs(Math.trunc(pick)) % lines.length].cs;
    // „Ahoj! Ahoj! Pojď dál!“ would stutter: a line that greets by itself stands alone.
    return /^ahoj\b/i.test(line) ? line : `${hello} ${line}`;
  }
  if (allDone) return `${hello} Zopakujeme si spolu, co už umíš?`;
  return `${hello} ${TODAY_LINE[part] ?? TODAY_LINE.den}`;
}

/**
 * What the big button on the home screen says about the day it opens. No day is ever "today's
 * duty": once she has finished a day today the button offers the next one as something that can
 * wait, and a day she has left in the middle says that it goes on where she stopped.
 * @param {{ doneToday?: boolean, started?: boolean }} o
 *        doneToday: a day was finished today; started: the day it opens is already under way
 * @returns {{ label: string, note: string }} note: the last part of the small line under the label
 */
export function todayButtonCs({ doneToday = false, started = false } = {}) {
  return {
    label: doneToday ? 'Další den' : 'Dnešní chvilka',
    note: started ? 'pokračuješ, kde jsi skončila' : doneToday ? 'klidně až zítra' : 'asi 8\u00a0minut',
  };
}

/* ---------- what Josefina remembers ---------- */

/**
 * The Czech label of each thing she tells Josefina in the story (the MEMORY keys of svet.json).
 * Label and answer read as one sentence: „Ráno piješ“ + „kávu“.
 */
export const MEMORY_CS = {
  napoj: 'Ráno piješ',
  kocour: 'Kocourovi říkáš',
  mleko: 'Kávu nebo čaj piješ',
  kolac: 'Ke kávě máš nejraději',
  pecivo: 'V pekárně sis vybrala',
  den: 'Tvůj nejmilejší den je',
  tip: 'Hádala jsi, že se bude vařit',
  puffer: 'Bramboráky máš nejraději',
};

/**
 * One entry of "nem.lin.mem" as Settings shows it. An answer from the story gets its label; a
 * fact Josefina noted in conversation is a whole sentence already and has none.
 * @param {{ key?: string, cs?: string, de?: string } | null | undefined} entry
 * @returns {{ label: string, value: string }} label: "" when there is none; value: never empty
 */
export function memoryCs(entry) {
  const value = [entry?.cs, entry?.de, entry?.key].find((x) => typeof x === 'string' && x.trim()) ?? '…';
  const key = typeof entry?.key === 'string' ? entry.key : '';
  const label = Object.hasOwn(MEMORY_CS, key) && value !== key ? MEMORY_CS[key] : '';
  return { label, value: value.trim() };
}

/* ---------- the map ---------- */

/** The eight places of the first journey, in chapter order (the fallback when the map data is missing). */
export const PLACES = [
  { id: 'byt', cs: 'Můj byt' },
  { id: 'kavarna', cs: 'Kavárna' },
  { id: 'pekarna', cs: 'Pekárna' },
  { id: 'trh', cs: 'Trh' },
  { id: 'butik', cs: 'Butik' },
  { id: 'nadrazi', cs: 'Nádraží' },
  { id: 'kvetinarstvi', cs: 'Květinářství' },
  { id: 'lekar', cs: 'Lékař' },
];

/**
 * What the app says once every written day is finished: the next place on the road is named, so
 * the same words serve after any chapter („Trh se otevře brzy“). Kind, and never a reproach.
 * @param {{ name: string, why: string }[]} places what `mapPlaces` returned
 * @returns {{ title: string, lead: string, long: string, closing: string }}
 *          title + lead: the card on the home screen; title + long: the screen behind
 *          „Dnešní chvilka“; closing: the line under the last day's closing
 */
export function restCs(places) {
  const next = (places ?? []).find((p) => p?.why === 'unwritten');
  const title = next ? `${next.name} se otevře brzy` : 'Další kapitola se otevře brzy';
  return {
    title,
    lead: 'Zatím si můžeš zopakovat, co už umíš.',
    long: 'Všechno, co je zatím napsané, máš za sebou, a další kapitola se právě chystá. Do té doby si můžeš zopakovat, co už umíš, nebo si příběh pustit k poslechu.',
    closing: `${title}. Do té doby si můžeš opakovat, poslouchat a volat Josefině.`,
  };
}

/**
 * The eight places with their chapter and state, in the order the road visits them.
 * @param {{ places?: { id: string, cs: string, unlockChapter?: number }[] } | null | undefined} mapa mapa-cesty.json
 * @param {object[]} chapters the written chapters
 * @param {object | null | undefined} progress
 * @returns {{ id: string, name: string, chapter: number, state: "done" | "now" | "dim",
 *             why: "done" | "open" | "locked" | "unwritten" }[]}
 */
export function mapPlaces(mapa, chapters, progress) {
  const fromData = new Map((mapa?.places ?? []).map((p) => [p.id, p]));
  return PLACES.map((place, i) => {
    const data = fromData.get(place.id);
    const chapter = Number.isInteger(data?.unlockChapter) ? data.unlockChapter : i + 1;
    const why = chapterState(chapter, chapters, progress, PLACES.length);
    return {
      id: place.id,
      name: typeof data?.cs === 'string' && data.cs ? data.cs : place.cs,
      chapter,
      state: why === 'done' ? 'done' : why === 'open' ? 'now' : 'dim',
      why,
    };
  });
}
