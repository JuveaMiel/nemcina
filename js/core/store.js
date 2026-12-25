// Storage: settings and progress in localStorage (prefix "nem."), key transfer by QR link,
// calendar days, and recordings / cached speech in IndexedDB.
//
// Nothing here touches localStorage, indexedDB, location or the clock at import time, so the
// module also loads under Node. Blocked, full or damaged storage never throws: the app carries
// on with in-memory data. A wrong argument from our own code (a day that is not "YYYY-MM-DD")
// does throw, so that the mistake shows up in tests.

/**
 * @typedef {{ getItem(key: string): string | null, setItem(key: string, value: string): void,
 *             removeItem(key: string): void }} StorageLike
 * @typedef {{ get(k: string, dflt?: any): any, set(k: string, v: any): void, del(k: string): void }} Store
 * @typedef {{ a?: string, o?: string, v?: string, m?: string }} Keys
 *          a = Anthropic key, o = OpenAI key, v = voice, m = model
 * @typedef {{ dayId: string, step: "scene" | "sentences" | "games" | "talk" | "review" | "closing",
 *             pos: number }} Cursor
 * @typedef {{ v: number, started: string, lastOpen: string,
 *             done: Record<string, { at: string, mode: string }>, cur: Cursor | null,
 *             flags: Record<string, boolean>, choices: Record<string, string>,
 *             postcards: string[], items: Record<string, string>, intro: boolean }} Progress
 * @typedef {{ was: string, now: string, why: string, at: number }} Mistake
 * @typedef {{ get(storeName: string, key: string): Promise<any>,
 *             put(storeName: string, key: string, value: any): Promise<void>,
 *             del(storeName: string, key: string): Promise<void>,
 *             keys(storeName: string): Promise<string[]>,
 *             clear(storeName: string): Promise<void>,
 *             trimTts(maxBytes?: number): Promise<number> }} Idb
 */

const PREFIX = 'nem.';

const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/* ---------- localStorage ---------- */

/**
 * Wraps a localStorage-like object: values are JSON, keys get the "nem." prefix.
 * `get` returns `dflt` when the key is missing or its text is not valid JSON. `set` and `del`
 * never throw; a change that could not be written (quota, private mode) is kept in memory, so
 * it stays visible until the page is closed. `set(k, undefined)` removes the key.
 * @param {StorageLike | null | undefined} storage localStorage; with none at all, every value
 *        is kept in memory
 * @returns {Store}
 */
export function createStore(storage) {
  /** Changes that could not be written: key → JSON text, or null for a removed key. */
  const unsaved = new Map();

  const del = (k) => {
    try { storage.removeItem(PREFIX + k); unsaved.delete(k); } catch { unsaved.set(k, null); }
  };

  return {
    get(k, dflt) {
      try {
        const text = unsaved.has(k) ? unsaved.get(k) : storage.getItem(PREFIX + k);
        return text == null ? dflt : JSON.parse(text);
      } catch { return dflt; }
    },
    set(k, v) {
      let text;
      try { text = JSON.stringify(v); } catch { return; } // cannot be stored at all (a cycle)
      if (text === undefined) { del(k); return; }
      try { storage.setItem(PREFIX + k, text); unsaved.delete(k); } catch { unsaved.set(k, text); }
    },
    del,
  };
}

/** @type {Store | null} */
let defaultStore = null;

function getDefaultStore() {
  if (!defaultStore) {
    let local = null;
    try { local = globalThis.localStorage; } catch { /* blocked by the browser */ }
    defaultStore = createStore(local);
  }
  return defaultStore;
}

/**
 * The app's store over the browser's localStorage, opened on first use. Where localStorage is
 * missing or blocked, values are kept in memory instead.
 * @type {Store}
 */
export const store = {
  get: (k, dflt) => getDefaultStore().get(k, dflt),
  set: (k, v) => getDefaultStore().set(k, v),
  del: (k) => getDefaultStore().del(k),
};

/* ---------- key transfer by QR code ---------- */

const KEYS_HASH = /^#klice=([A-Za-z0-9_-]+)$/;

/** Field of the link payload → name under which it is stored. */
const KEY_FIELDS = [['a', 'key'], ['o', 'oaKey'], ['v', 'voice'], ['m', 'model']];

/**
 * The live app's encoding: base64 of the UTF-8 bytes, "+/" replaced by "-_", no "=" padding.
 * @param {string} text
 * @returns {string}
 */
function toBase64Url(text) {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * @param {string} payload
 * @returns {string} throws when the payload is not base64url of valid UTF-8
 */
function fromBase64Url(payload) {
  const binary = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
}

/**
 * Reads the keys out of an address hash "#klice=<base64url of JSON {a,o,v,m}>".
 * @param {string} hash location.hash
 * @returns {Keys | null} the decoded object; null when the hash is anything else or is damaged
 */
export function parseKeysHash(hash) {
  const match = typeof hash === 'string' ? KEYS_HASH.exec(hash) : null;
  if (!match) return null;
  try {
    const keys = JSON.parse(fromBase64Url(match[1]));
    return isObject(keys) ? keys : null;
  } catch { return null; }
}

/**
 * Takes over keys handed to this phone in the address: stores them, then replaces the address
 * with "#nastaveni" so that they stay neither in the address bar nor in history. An address
 * that starts with "#klice=" but cannot be read is wiped as well. Never throws.
 * @param {Store} store
 * @param {{ hash: string, pathname: string }} loc window.location
 * @param {{ replaceState(state: any, unused: string, url: string): void }} hist window.history
 * @returns {boolean} true when the address carried readable keys
 */
export function importKeysFromLocation(store, loc, hist) {
  try {
    const hash = String(loc.hash);
    if (!hash.startsWith('#klice=')) return false;
    const keys = parseKeysHash(hash);
    if (keys) {
      for (const [field, name] of KEY_FIELDS) {
        if (typeof keys[field] === 'string' && keys[field]) store.set(name, keys[field]);
      }
    }
    try { hist.replaceState(null, '', loc.pathname + '#nastaveni'); } catch { loc.hash = 'nastaveni'; }
    return keys !== null;
  } catch { return false; }
}

/**
 * The address that hands the stored keys to another phone (shown as a QR code in Settings).
 * It contains the keys: show it only when asked and never send it anywhere.
 * @param {Store} store
 * @param {{ origin: string, pathname: string }} loc window.location
 * @returns {string}
 */
export function keysLink(store, loc) {
  const keys = {};
  for (const [field, name] of KEY_FIELDS) {
    const value = store.get(name, '');
    keys[field] = typeof value === 'string' ? value : '';
  }
  return loc.origin + loc.pathname + '#klice=' + toBase64Url(JSON.stringify(keys));
}

/* ---------- calendar days ---------- */

const DAY_MS = 86400000;

const pad = (n, width = 2) => String(n).padStart(width, '0');

/**
 * Days are counted on the UTC calendar, where every day has 24 hours, so summer time, month
 * ends and leap days need no special care.
 * @param {string} day "YYYY-MM-DD"
 * @returns {number} the day's UTC midnight in milliseconds; NaN when it is not a real day
 */
function dayToUtc(day) {
  const m = typeof day === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(day) : null;
  if (!m) return NaN;
  const utc = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  return utcToDay(utc) === day ? utc : NaN; // "2026-02-30" would have rolled over into March
}

/** @param {number} utc @returns {string} */
function utcToDay(utc) {
  const d = new Date(utc);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

const isDay = (x) => !Number.isNaN(dayToUtc(x));

/**
 * The local calendar day of a moment.
 * @param {Date} date
 * @returns {string} "YYYY-MM-DD"
 */
export function dayKey(date) {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * @param {string} day "YYYY-MM-DD"
 * @param {number} n whole days, may be negative
 * @returns {string} the day `n` days later
 */
export function addDays(day, n) {
  const result = utcToDay(Number.isInteger(n) ? dayToUtc(day) + n * DAY_MS : NaN);
  if (!isDay(result)) { // a wrong day, a wrong n, or a result outside the years 0100–9999
    throw new RangeError(`addDays: expected a day "YYYY-MM-DD" and a whole number, got ${day}, ${n}`);
  }
  return result;
}

/**
 * @param {string} a "YYYY-MM-DD"
 * @param {string} b "YYYY-MM-DD"
 * @returns {number} whole days from a to b (b − a), negative when b is earlier; NaN when
 *          either is not a real day
 */
export function daysBetween(a, b) {
  return (dayToUtc(b) - dayToUtc(a)) / DAY_MS;
}

/* ---------- progress ("nem.lin") ---------- */

const STEPS = ['scene', 'sentences', 'games', 'talk', 'review', 'closing'];

/** @returns {Cursor | null} */
function cleanCursor(cur) {
  if (!isObject(cur) || typeof cur.dayId !== 'string' || !cur.dayId) return null;
  return {
    ...cur,
    step: STEPS.includes(cur.step) ? cur.step : 'scene',
    pos: Number.isInteger(cur.pos) && cur.pos >= 0 ? cur.pos : 0,
  };
}

/**
 * Reads the progress, records that the app was opened today and saves it again. Call it once
 * when the app starts: a second call on the same day reports no gap.
 *
 * Every field is present in the result: missing or damaged ones get their defaults, fields
 * this version does not know are kept. When "nem.lin" itself is unreadable, progress starts
 * fresh. Only "nem.lin" is ever written.
 * @param {Store} store
 * @param {string} today "YYYY-MM-DD", see dayKey
 * @returns {{ progress: Progress, gapDays: number }} gapDays: whole days since the app was
 *          last opened; 0 on the first run and on the same day
 */
export function loadProgress(store, today) {
  if (!isDay(today)) throw new TypeError(`loadProgress: expected a day "YYYY-MM-DD", got ${today}`);
  const saved = store.get('lin', null);
  const p = isObject(saved) ? saved : {};
  const gap = isDay(p.lastOpen) ? daysBetween(p.lastOpen, today) : 0;

  /** @type {Progress} */
  const progress = {
    ...p,
    v: Number.isInteger(p.v) && p.v >= 1 ? p.v : 1,
    started: isDay(p.started) ? p.started : today,
    lastOpen: today,
    done: isObject(p.done) ? p.done : {},
    cur: cleanCursor(p.cur),
    flags: isObject(p.flags) ? p.flags : {},
    choices: isObject(p.choices) ? p.choices : {},
    postcards: Array.isArray(p.postcards) ? p.postcards : [],
    items: isObject(p.items) ? p.items : {},
    intro: p.intro === true,
  };
  saveProgress(store, progress);
  return { progress, gapDays: Math.max(0, gap) }; // a clock set back is not a gap
}

/**
 * @param {Store} store
 * @param {Progress} progress
 */
export function saveProgress(store, progress) {
  store.set('lin', progress);
}

/* ---------- her own mistakes ("nem.mistakes", the live app's shape) ---------- */

const MAX_MISTAKES = 150;

/**
 * The list of corrected sentences: newest first, at most 150, `at` in milliseconds.
 * @param {Store} store
 * @returns {{ list(): Mistake[],
 *             add(mistake: { was: string, now: string, why: string }, nowMs?: number): Mistake,
 *             remove(index: number): Mistake | null }}
 *          add returns the stored entry, remove the removed one (null when there is none)
 */
export function mistakesApi(store) {
  const list = () => {
    const saved = store.get('mistakes', []);
    return Array.isArray(saved) ? saved.filter(isObject) : [];
  };
  return {
    list,
    add({ was, now, why }, nowMs = Date.now()) {
      const all = list();
      let at = nowMs;
      while (all.some((m) => m.at === at)) at += 1; // "m:<at>" is the mistake's id in review
      const entry = { was: String(was ?? ''), now: String(now ?? ''), why: String(why ?? ''), at };
      store.set('mistakes', [entry, ...all].slice(0, MAX_MISTAKES));
      return entry;
    },
    remove(index) {
      const all = list();
      if (!Number.isInteger(index) || index < 0 || index >= all.length) return null;
      const [removed] = all.splice(index, 1);
      store.set('mistakes', all);
      return removed;
    },
  };
}

/* ---------- IndexedDB: recordings ("rec") and cached speech ("tts") ---------- */

const DB_NAME = 'nemcina-lin';
const DB_VERSION = 1;
const DB_STORES = ['rec', 'tts'];
const DB_OPEN_TIMEOUT_MS = 4000; // some phones never answer when storage is blocked
const TTS_MAX_BYTES = 40 * 1024 * 1024;

/**
 * What trimming needs to know about one cached entry. Its audio may be a Blob or an
 * ArrayBuffer (safer on iPhones) in any field; `at` may be milliseconds or a date text.
 * A damaged entry counts as empty and oldest.
 * @param {string} key
 * @param {any} value
 * @returns {{ key: string, at: number, bytes: number }}
 */
function ttsEntry(key, value) {
  const fields = isObject(value) ? value : {};
  const at = typeof fields.at === 'string' ? Date.parse(fields.at) : fields.at;
  let bytes = 0;
  for (const part of Object.values(fields)) {
    const size = part?.size ?? part?.byteLength;
    if (Number.isFinite(size)) bytes += size;
  }
  return { key, at: Number.isFinite(at) ? at : 0, bytes };
}

/**
 * A small promise wrapper over the database "nemcina-lin". Every method resolves and none
 * rejects: without IndexedDB (Node, private mode, blocked storage), or when a write fails,
 * the value is kept in memory until the page is closed.
 * @param {() => IDBFactory | null | undefined} [getIndexedDB] looked up on first use
 * @returns {Idb}
 */
export function createIdb(getIndexedDB = () => globalThis.indexedDB) {
  /** @type {Promise<IDBDatabase | null> | null} */
  let opening = null;
  /** Per store: values that are not in the database. @type {Map<string, Map<string, any>>} */
  const memory = new Map();

  const mem = (storeName) => {
    if (!memory.has(storeName)) memory.set(storeName, new Map());
    return memory.get(storeName);
  };

  /** Opens the database once; resolves with null when it cannot be used. */
  function open() {
    opening ??= new Promise((resolve) => {
      try {
        const factory = getIndexedDB();
        if (!factory) { resolve(null); return; }
        const req = factory.open(DB_NAME, DB_VERSION);
        const timer = setTimeout(() => resolve(null), DB_OPEN_TIMEOUT_MS);
        const finish = (db) => { clearTimeout(timer); resolve(db); };
        req.onupgradeneeded = () => {
          for (const name of DB_STORES) {
            if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name);
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => { db.close(); opening = null; }; // a newer app in another tab
          finish(db);
        };
        req.onerror = req.onblocked = () => finish(null);
      } catch { resolve(null); }
    });
    return opening;
  }

  /**
   * One request in its own transaction. Resolves with the request's result once it is safely
   * written; rejects when there is no database or anything goes wrong.
   * @param {string} storeName
   * @param {IDBTransactionMode} mode
   * @param {(objectStore: IDBObjectStore) => IDBRequest} makeRequest
   */
  async function request(storeName, mode, makeRequest) {
    const db = await open();
    if (!db) throw new Error('no database');
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const req = makeRequest(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = tx.onerror = () => reject(tx.error ?? req.error);
    });
  }

  /** @type {Idb} */
  const api = {
    async get(storeName, key) {
      if (mem(storeName).has(key)) return mem(storeName).get(key);
      try { return await request(storeName, 'readonly', (s) => s.get(key)); } catch { return undefined; }
    },
    async put(storeName, key, value) {
      try {
        await request(storeName, 'readwrite', (s) => s.put(value, key));
        mem(storeName).delete(key);
      } catch { mem(storeName).set(key, value); }
    },
    async del(storeName, key) {
      mem(storeName).delete(key);
      try { await request(storeName, 'readwrite', (s) => s.delete(key)); } catch { /* was only in memory */ }
    },
    async keys(storeName) {
      let saved = [];
      try { saved = await request(storeName, 'readonly', (s) => s.getAllKeys()); } catch { /* memory only */ }
      return [...new Set([...saved, ...mem(storeName).keys()])];
    },
    async clear(storeName) {
      mem(storeName).clear();
      try { await request(storeName, 'readwrite', (s) => s.clear()); } catch { /* was only in memory */ }
    },
    /**
     * Keeps the speech cache small: when its audio takes more than `maxBytes`, the oldest
     * entries (by `at`) are deleted until it fits.
     * @returns {Promise<number>} how many entries were deleted
     */
    async trimTts(maxBytes = TTS_MAX_BYTES) {
      try {
        const keys = await api.keys('tts');
        const values = await Promise.all(keys.map((key) => api.get('tts', key)));
        const entries = keys.map((key, i) => ttsEntry(key, values[i])).sort((x, y) => x.at - y.at);
        let total = entries.reduce((sum, e) => sum + e.bytes, 0);
        let deleted = 0;
        for (const e of entries) {
          if (total <= maxBytes) break;
          await api.del('tts', e.key);
          total -= e.bytes;
          deleted += 1;
        }
        return deleted;
      } catch { return 0; }
    },
  };
  return api;
}

/** The app's database, opened on first use. @type {Idb} */
export const idb = createIdb();

/**
 * Same as `idb.trimTts`.
 * @param {number} [maxBytes] about 40 MB when omitted
 * @returns {Promise<number>} how many entries were deleted
 */
export const trimTts = (maxBytes) => idb.trimTts(maxBytes);
