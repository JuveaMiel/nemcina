// Speaking and listening (ARCHITEKTURA.md, section 3). The browser side of the voice: which
// provider speaks and which one listens, the speech cache, the one <audio> element, the
// microphone and the detection of the end of her turn. The numbers live in sound.js and the
// requests in openai.js; nothing here runs at import time, so the module also loads under Node
// (where the pure parts and the provider chains are tested against fakes).
//
// Voice out, first that works (a provider that fails is skipped for the rest of the session and
// the learner never sees an error): OpenAI Realtime → the older OpenAI speech endpoint → the
// phone's own voice → text only.
// Voice in: gpt-transcribe → gpt-4o-transcribe → the phone's own recognition → typing.

import { store, idb } from './store.js';
import {
  pcm16ToWav, recordingToWav, level, createEndpointer, patienceMs, EARLY_MS,
} from './sound.js';
import {
  OPENAI_BASE, OPENAI_WS, REALTIME_RATE, STT_MODEL, STT_MODEL_OLD,
  realtimeVoice, saidTheText, createRealtimeVoice, legacySpeech, transcribeWith,
} from './openai.js';

/* ---------- pure helpers ---------- */

/**
 * @typedef {{ text: string, lang?: "de" | "cs", who?: string }} Part
 * @typedef {{ oaKey?: boolean, online?: boolean, builtin?: boolean, canRecord?: boolean, failed?: string[] }} ProviderState
 */

/**
 * Voice providers to try, in order.
 * @param {ProviderState} s builtin: the phone has speechSynthesis; failed: providers skipped for this session
 * @returns {("realtime" | "speech" | "builtin")[]} empty: text only
 */
export function ttsOrder({ oaKey = false, online = true, builtin = false, failed = [] } = {}) {
  const out = [];
  if (oaKey && online) {
    if (!failed.includes('realtime')) out.push('realtime');
    if (!failed.includes('speech')) out.push('speech');
  }
  if (builtin) out.push('builtin');
  return out;
}

/**
 * Recognisers to try, in order.
 * @param {ProviderState} s canRecord: the microphone can be recorded; builtin: the phone has SpeechRecognition
 * @returns {string[]} model names, then "builtin"; empty: typing only
 */
export function sttOrder({ oaKey = false, online = true, canRecord = false, builtin = false, failed = [] } = {}) {
  const out = [];
  if (oaKey && online && canRecord) {
    if (!failed.includes(STT_MODEL)) out.push(STT_MODEL);
    if (!failed.includes(STT_MODEL_OLD)) out.push(STT_MODEL_OLD);
  }
  if (builtin) out.push('builtin');
  return out;
}

/**
 * A text as it is spoken: „/“ between variants becomes a pause, „…“ (her own name) is left out.
 * @param {unknown} text
 * @returns {string} "" when there is nothing to say
 */
export function speechText(text) {
  const t = String(text ?? '').replace(/\s*\/\s*/g, '. ').replace(/…/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1500);
  return /[\p{L}\p{N}]/u.test(t) ? t : '';
}

/** The key of a cached clip in the IndexedDB store "tts". */
export function cacheKey(voice, text) {
  return `${voice}|${text}`;
}

const CAST_VOICES = { hanna: 'shimmer', herr_winkler: 'cedar', frau_boehm: 'sage', frau_sommer: 'marin', paula: 'ballad', frau_vogel: 'alloy' };

/**
 * Who speaks with which voice: Josefina (and the narrator, and the learner's own lines) with
 * the voice chosen in Settings, the other characters with their own.
 * @param {string | undefined} who a cast id from svet.json
 * @param {string} base "nem.voice"
 * @returns {string}
 */
export function castVoice(who, base) {
  const own = CAST_VOICES[/** @type {string} */ (who)];
  if (!own) return base;
  return own === base ? (base === 'sage' ? 'marin' : 'sage') : own;
}

/**
 * @param {string | Part | (string | Part & { language?: string })[]} what
 * @param {"de" | "cs"} [lang] for plain strings
 * @returns {Part[]} only parts that have something to say
 */
export function asParts(what, lang = 'de') {
  const list = Array.isArray(what) ? what : [what];
  const out = [];
  for (const item of list) {
    const part = typeof item === 'string' ? { text: item } : item;
    const text = speechText(part?.text);
    if (!text) continue;
    const l = part.lang ?? part.language ?? lang;
    out.push({ text, lang: l === 'cs' ? 'cs' : 'de', ...(part.who ? { who: part.who } : {}) });
  }
  return out;
}

const TTS_NAME = { realtime: 'nový hlas OpenAI', speech: 'starší hlas OpenAI', builtin: 'hlas telefonu' };
const STT_NAME = { [STT_MODEL]: 'nové rozpoznávání OpenAI', [STT_MODEL_OLD]: 'starší rozpoznávání OpenAI', builtin: 'rozpoznávání řeči v telefonu' };
const WHY_CS = {
  auth: 'klíč OpenAI není platný',
  forbidden: 'tenhle klíč k němu nemá přístup',
  quota: 'na účtu OpenAI došel kredit',
  busy: 'OpenAI teď odmítá další požadavky',
  gone: 'OpenAI ho už vypnulo',
  mint: 'OpenAI nedovolilo spojení přímo z prohlížeče',
  socket: 'spojení se nepodařilo navázat',
  closed: 'spojení se přerušilo',
  timeout: 'odpověď nepřišla včas',
  mismatch: 'neřekl přesně zadanou větu',
  failed: 'OpenAI požadavek nedokončilo',
  empty: 'nepřišel žádný zvuk',
  server: 'u OpenAI je porucha',
  rejected: 'OpenAI požadavek odmítlo',
  network: 'spojení se nepovedlo',
  play: 'telefon zvuk nepřehrál',
};
const TODO_CS = {
  auth: 'Zkontroluj klíč OpenAI tady v Nastavení.',
  forbidden: 'Na platform.openai.com povol v projektu klíče modely gpt-realtime-2.1-mini a gpt-transcribe.',
  quota: 'Doplň kredit na platform.openai.com.',
  mint: 'S tím se v telefonu nic udělat nedá: dej prosím vědět tomu, kdo aplikaci spravuje.',
  mismatch: 'S tím se v telefonu nic udělat nedá: dej prosím vědět tomu, kdo aplikaci spravuje.',
};

/**
 * What the „Vyzkoušet hlas a mikrofon“ test found, in plain Czech. Never a key, never an error
 * text from a server, nothing personal.
 * @param {{ oaKey?: boolean, online?: boolean,
 *           tts?: { provider?: string | null, ms?: number, played?: boolean, failures?: Record<string, string> },
 *           stt?: { provider?: string | null, ms?: number, heard?: string, reason?: string, mic?: string,
 *                   failures?: Record<string, string> } }} r
 * @returns {{ ok: boolean, text: string }[]} one line per finding, the most important first
 */
export function reportCs(r = {}) {
  const lines = [];
  const todo = new Set();
  const failed = (failures, names) => Object.entries(failures ?? {}).filter(([p]) => names[p]).map(([p, reason]) => {
    // "not there" means two things: the older services were shut down, the new ones are not switched on for this key
    const why = reason === 'gone' && (p === 'realtime' || p === STT_MODEL) ? 'forbidden' : reason;
    if (TODO_CS[why]) todo.add(TODO_CS[why]);
    const name = names[p];
    return `${name[0].toUpperCase()}${name.slice(1)} se nepovedl${/rozpoznávání/.test(name) ? 'o' : ''} použít: ${WHY_CS[why] ?? 'nepodařilo se'}.`;
  });
  const ms = (n) => (Number.isFinite(n) ? ` První zvuk za ${Math.round(n)} ms.` : '');

  /* voice */
  const tts = r.tts ?? {};
  if (tts.played && TTS_NAME[tts.provider]) {
    lines.push({ ok: true, text: `Mluví ${TTS_NAME[tts.provider]}.${ms(tts.ms)}` });
  } else if (tts.provider === 'builtin') {
    lines.push({ ok: false, text: 'Hlas telefonu se neozval. Zkontroluj hlasitost a jestli má telefon nainstalovaný německý hlas.' });
  } else {
    lines.push({ ok: false, text: 'Žádný hlas se neozval. Věty si můžeš číst, všechno ostatní funguje dál.' });
  }
  for (const text of failed(tts.failures, TTS_NAME)) lines.push({ ok: false, text });
  if (tts.played && tts.provider === 'speech') {
    lines.push({ ok: false, text: 'Starší hlas OpenAI přestane 6. ledna 2027 fungovat. Potom bude mluvit hlas telefonu, dokud nepůjde ten nový.' });
  }

  /* listening */
  const stt = r.stt ?? {};
  if (stt.mic === 'unavailable') {
    lines.push({ ok: false, text: 'Tenhle prohlížeč sám řeč nerozpozná, a tak tu poslech funguje jen s klíčem OpenAI. Odpovědi můžeš psát.' });
  } else if (stt.mic === 'not_granted') {
    lines.push({ ok: false, text: 'Mikrofon není povolený. Povol ho v nastavení prohlížeče pro tuhle stránku; odpovědi zatím můžeš psát.' });
  } else if (stt.mic) {
    lines.push({ ok: false, text: 'Mikrofon se nepodařilo zapnout. Odpovědi můžeš psát.' });
  } else if (stt.provider && stt.heard) {
    lines.push({ ok: true, text: `Slyším tě: ${STT_NAME[stt.provider] ?? 'rozpoznávání'} zapsalo „${stt.heard}“.${Number.isFinite(stt.ms) ? ` Trvalo to ${Math.round(stt.ms)} ms.` : ''}` });
  } else if (stt.reason === 'stt_failed') {
    lines.push({ ok: false, text: 'Mikrofon funguje, ale řeč se nepodařilo přepsat. Odpovědi můžeš psát.' });
  } else if (stt.reason) {
    lines.push({ ok: false, text: 'Mikrofon funguje, ale neslyšela jsem žádná slova. Zkus to znovu blíž k telefonu a trochu hlasitěji.' });
  }
  for (const text of failed(stt.failures, STT_NAME)) lines.push({ ok: false, text });

  /* what to do */
  if (r.online === false) lines.push({ ok: false, text: 'Telefon teď není připojený k internetu, proto se zkoušel jen hlas a poslech telefonu.' });
  else if (r.oaKey === false) lines.push({ ok: false, text: 'Bez klíče OpenAI se používá jen hlas a poslech telefonu. S klíčem zní Josefina přirozeně a lépe ti rozumí.' });
  for (const text of todo) lines.push({ ok: false, text });
  return lines;
}

/* ---------- configuration and provider state ---------- */

const cfg = { openaiBase: OPENAI_BASE, wsBase: OPENAI_WS, fetchImpl: null, WebSocketImpl: null };
const failedTts = new Map();      // provider → why (skipped for the rest of the session)
const failedStt = new Map();
let noted = { tts: {}, stt: {} }; // the last reason each provider did not deliver (for the Settings test)
let strikes = 0;                  // sentences the Realtime voice did not read as written
let seenKey = null;
const voices = new Map();         // realtime voice → its session
const T = {};                     // milestones of the last turn (ms), nothing personal

const win = () => (typeof window !== 'undefined' ? window : null);
const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const hasSynth = () => Boolean(win() && 'speechSynthesis' in win());
const SR = () => (win() ? (win().SpeechRecognition || win().webkitSpeechRecognition || null) : null);
const AC = () => (win() ? (win().AudioContext || win().webkitAudioContext || null) : null);
const hasMic = () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
const canCapture = () => hasMic() && Boolean(AC() || win()?.MediaRecorder);
const online = () => typeof navigator === 'undefined' || navigator.onLine !== false;

function oaKey() {
  const key = store.get('oaKey', '');
  const k = typeof key === 'string' ? key : '';
  if (k !== seenKey) { seenKey = k; resetProviders(); }   // another key: everything gets a new chance
  return k;
}

function ttsState() { return { oaKey: Boolean(oaKey()), online: online(), builtin: hasSynth(), failed: [...failedTts.keys()] }; }
function sttState() { return { oaKey: Boolean(oaKey()), online: online(), canRecord: canCapture(), builtin: Boolean(SR()), failed: [...failedStt.keys()] }; }

/**
 * TEST HOOK ONLY: other hosts and fake transports. Callable from code (tests, dev scenarios),
 * never from the address or from storage.
 * @param {{ openaiBase?: string, wsBase?: string, fetchImpl?: typeof fetch | null, WebSocketImpl?: any }} o
 */
export function configure(o = {}) {
  for (const k of ['openaiBase', 'wsBase', 'fetchImpl', 'WebSocketImpl']) if (k in o) cfg[k] = o[k] ?? (k === 'openaiBase' ? OPENAI_BASE : k === 'wsBase' ? OPENAI_WS : null);
  resetProviders();
}

/** Forgets which providers failed: every one of them gets a new chance (the Settings test, a new key). */
export function resetProviders() {
  failedTts.clear(); failedStt.clear();
  strikes = 0;
  for (const k of Object.keys(slow)) delete slow[k];
  noted = { tts: {}, stt: {} };
  for (const v of voices.values()) v.close();
  voices.clear();
}

/** Why each provider did not deliver the last time it was tried: `{ tts: { realtime: "mint" }, stt: {} }`. */
export function failures() {
  return { tts: { ...noted.tts }, stt: { ...noted.stt } };
}

/**
 * What can be used right now.
 * @returns {{ ttsNatural: boolean, ttsBuiltin: boolean, sttNatural: boolean, sttBuiltin: boolean,
 *             canRecord: boolean, online: boolean }}
 */
export function caps() {
  const natural = (p) => p !== 'builtin';
  return {
    ttsNatural: ttsOrder(ttsState()).some(natural),
    ttsBuiltin: hasSynth(),
    sttNatural: sttOrder(sttState()).some(natural),
    sttBuiltin: Boolean(SR()),
    canRecord: canCapture(),
    online: online(),
  };
}

/** Milestones of the last turn in milliseconds (which provider spoke and listened, how long it took). */
export function timings() {
  return JSON.parse(JSON.stringify(T));
}

/* ---------- making a clip ---------- */

const clips = new Map();          // cache key → { url, provider } (object URLs of this page)
const making = new Map();         // cache key → Promise (one request per sentence, however many ask)
let writes = 0;

function rtFor(voice) {
  let v = voices.get(voice);
  if (!v) {
    if (voices.size >= 3) { const [old] = voices.keys(); voices.get(old).close(); voices.delete(old); }
    v = createRealtimeVoice({ getKey: oaKey, voice, fetchImpl: cfg.fetchImpl, WebSocketImpl: cfg.WebSocketImpl, base: cfg.openaiBase, wsBase: cfg.wsBase });
    voices.set(voice, v);
  }
  return v;
}

const KEY_TROUBLE = ['auth', 'forbidden', 'quota'];
const PASSING = ['busy', 'network', 'server'];
const slow = {};                  // provider → how often it did not answer in time
/** An answer that did not come in time: once is bad luck, twice and the provider is left alone. */
const tooSlow = (failedMap, provider) => { slow[provider] = (slow[provider] ?? 0) + 1; if (slow[provider] >= 2) failedMap.set(provider, 'timeout'); };

/**
 * One sentence from the first natural voice that delivers it.
 * @returns {Promise<{ buf: ArrayBuffer, type: string, provider: string } | null>} null: no natural voice
 */
async function synthesize(text, lang, voice) {
  for (const provider of ttsOrder(ttsState())) {
    if (provider === 'realtime') {
      const rt = rtFor(realtimeVoice(voice));
      let unread = 0;
      for (let attempt = 0; attempt < 2; attempt++) {
        if (failedTts.has('realtime')) break;                       // another sentence has just found out
        try {
          const { pcm, transcript } = await rt.say(text, lang);
          if (saidTheText(text, transcript)) {
            delete noted.tts.realtime;
            return { buf: pcm16ToWav(pcm, REALTIME_RATE), type: 'audio/wav', provider };
          }
          unread += 1;
          noted.tts.realtime = 'mismatch';
        } catch (e) {
          const why = e?.reason || 'failed';
          noted.tts.realtime = why;
          if (PASSING.includes(why)) break;                       // not its fault: the next provider, this time only
          if (why === 'timeout') { tooSlow(failedTts, 'realtime'); break; }   // she is waiting: no second try for this sentence
          if (KEY_TROUBLE.includes(why) || attempt === 1) { failedTts.set('realtime', why); break; }
        }
      }
      if (unread >= 2 && ++strikes >= 3) failedTts.set('realtime', 'mismatch');
    } else if (provider === 'speech') {
      try {
        const clip = await legacySpeech({ key: oaKey(), voice, text, lang, fetchImpl: cfg.fetchImpl, base: cfg.openaiBase });
        delete noted.tts.speech;
        return { ...clip, provider };
      } catch (e) {
        const why = e?.reason || 'failed';
        noted.tts.speech = why;
        if (why === 'timeout') tooSlow(failedTts, 'speech');
        else if (!PASSING.includes(why)) failedTts.set('speech', why);
      }
    }
  }
  return null;
}

function withAbort(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

const blobUrl = (buf, type) => (typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(new Blob([buf], { type })) : '');

/**
 * The clip for one part: from this page's memory, from IndexedDB, or freshly made (and stored).
 * @param {Part} part
 * @param {{ fresh?: boolean }} [opts] fresh: made anew even when it is cached (the Settings test)
 * @returns {Promise<{ url: string, provider: string, cached: boolean, ms: number } | null>} null: the phone's voice must say it
 */
function clipFor(part, { fresh = false } = {}) {
  const voice = castVoice(part.who, store.get('voice', 'coral') || 'coral');
  const key = cacheKey(voice, part.text);
  const hit = fresh ? null : clips.get(key);
  if (hit) return Promise.resolve({ ...hit, cached: true, ms: 0 });
  let job = fresh ? null : making.get(key);
  if (!job) {
    const t0 = nowMs();
    job = (async () => {
      const saved = fresh ? null : await idb.get('tts', key);
      if (saved?.buf) {
        const clip = { url: blobUrl(saved.buf, saved.type || 'audio/mpeg'), provider: saved.by || 'cache' };
        clips.set(key, clip);
        return { ...clip, cached: true, ms: nowMs() - t0 };
      }
      const made = await synthesize(part.text, part.lang, voice);
      if (!made) return null;
      const clip = { url: blobUrl(made.buf, made.type), provider: made.provider };
      clips.set(key, clip);
      // an ArrayBuffer with its type, not a Blob: Blobs in IndexedDB break on some iPhones
      idb.put('tts', key, { buf: made.buf, type: made.type, at: Date.now(), by: made.provider })
        .then(() => { if (++writes % 25 === 0) return idb.trimTts(); return 0; }).catch(() => {});
      return { ...clip, cached: false, ms: nowMs() - t0 };
    })().finally(() => { if (making.get(key) === job) making.delete(key); });
    making.set(key, job);
  }
  return job;
}

/**
 * Warms the cache for parts that will be spoken soon. Never throws and never rejects.
 * @param {string | Part | (string | Part)[]} parts
 * @returns {Promise<(string | null)[]>} for each part the provider that made (or had made) its
 *          clip; null where only the phone's own voice can say it
 */
export function prefetch(parts) {
  try {
    return Promise.all(asParts(parts).map((part) => clipFor(part).then((clip) => clip?.provider ?? null, () => null)));
  } catch { return Promise.resolve([]); }
}

/* ---------- playing ---------- */

const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
const SLOW_RATE = 0.8;

let player = null;                // the one <audio> element, unlocked by a tap and reused
let unlocked = false;
let synthPrimed = false;
let run = 0;                      // every stop() gets a new number: whatever was playing is over
let halt = null;                  // ends the clip that is playing now
let clipOn = false;               // the <audio> element is busy with a clip
let queue = [];
let pumping = null;
let lastParts = [];
let turn = 0;                     // every new queue of sentences is one turn (for the timings)
let turnStart = 0;
const stateHandlers = new Set();
const endHandlers = new Set();
const stopHandlers = new Set();

const getPlayer = () => (player ||= new Audio());
const emit = (state) => { for (const h of [...stateHandlers]) { try { h({ state }); } catch { /* a screen that is gone */ } } };

/** @param {(e: { state: "speaking" | "idle" }) => void} handler @returns {() => void} unsubscribe */
export function onState(handler) { stateHandlers.add(handler); return () => stateHandlers.delete(handler); }
/** Called when speech finished by itself (not when it was stopped). @returns {() => void} unsubscribe */
export function onSpeechEnd(handler) { endHandlers.add(handler); return () => endHandlers.delete(handler); }
/** Called when speech was stopped on purpose. @returns {() => void} unsubscribe */
export function onStopped(handler) { stopHandlers.add(handler); return () => stopHandlers.delete(handler); }

/**
 * Phones play sound only after a tap. Call this synchronously inside every tap handler: it
 * starts a silent clip on the shared <audio> element and an empty utterance of the phone's
 * voice, so that speech may start by itself later. Does nothing once it has worked.
 */
export function unlock() {
  if (!win()) return;
  if (hasSynth() && !synthPrimed) {
    try { win().speechSynthesis.speak(new win().SpeechSynthesisUtterance(' ')); synthPrimed = true; } catch { /* no voices */ }
  }
  if (unlocked) return;
  try {
    const el = getPlayer();
    if (clipOn) return;                                // it is busy with a clip (and unlocked once that plays)
    el.src = SILENCE;
    const p = el.play();
    if (p?.then) p.then(() => { unlocked = true; }).catch(() => {});
  } catch { /* no audio at all */ }
}

function playClip(url, slow, onStart) {
  return new Promise((resolve) => {
    let el;
    try { el = getPlayer(); } catch { resolve('failed'); return; }
    let done = false;
    const end = (how) => {
      if (done) return;
      done = true;
      halt = null;
      clipOn = false;
      el.onended = el.onerror = el.onplaying = null;
      resolve(how);
    };
    clipOn = true;
    halt = () => { try { el.pause(); } catch { /* not playing */ } end('stopped'); };
    el.onended = () => end('ended');
    el.onerror = () => end('failed');
    el.onplaying = () => { unlocked = true; if (onStart) onStart(); };
    try {
      el.src = url;
      el.defaultPlaybackRate = el.playbackRate = slow ? SLOW_RATE : 1;   // a new src resets the rate: set both
      el.preservesPitch = true; el.webkitPreservesPitch = true;
      const p = el.play();
      if (p?.catch) p.catch(() => end('failed'));
    } catch { end('failed'); }
  });
}

let voiceTimer = 0;

function playBuiltin(part, slow, onStart) {
  return new Promise((resolve) => {
    if (!hasSynth()) { resolve('failed'); return; }
    const synth = win().speechSynthesis;
    let done = false;
    const end = (how) => { if (done) return; done = true; halt = null; clearTimeout(voiceTimer); resolve(how); };
    try {
      const u = new (win().SpeechSynthesisUtterance)(part.text);
      u.lang = part.lang === 'cs' ? 'cs-CZ' : 'de-DE';
      try {
        const v = synth.getVoices().find((x) => x.lang.replace('_', '-').toLowerCase().startsWith(part.lang === 'cs' ? 'cs' : 'de'));
        if (v) u.voice = v;
      } catch { /* voices load later */ }
      u.rate = slow ? 0.75 : 0.95;
      let begun = false;
      const begin = () => { if (!begun) { begun = true; if (onStart) onStart(); } };
      u.onstart = begin;
      u.onend = () => { begin(); end('ended'); };   // some phones report only the end
      u.onerror = () => end('failed');
      halt = () => { try { synth.cancel(); } catch { /* nothing queued */ } end('stopped'); };
      synth.speak(u);
      voiceTimer = setTimeout(() => end('ended'), part.text.length * 120 + 5000);   // some phones never report the end
    } catch { end('failed'); }
  });
}

async function pump() {
  const my = run;
  let whole = true;
  emit('speaking');
  while (queue.length && my === run) {
    const item = queue.shift();
    let clip = null;
    try { clip = await item.clip; } catch { clip = null; }
    if (my !== run) { whole = false; break; }
    const first = !T.sound || T.sound.turn !== turn;
    const started = (provider) => () => {
      if (first) T.sound = { turn, provider, cached: Boolean(clip?.cached), ms: Math.round(nowMs() - turnStart) };
      if (item.onStart) item.onStart();
    };
    let how = clip?.url ? await playClip(clip.url, item.slow, started(clip.provider)) : 'none';
    if (how === 'failed' && my === run) noted.tts.play = 'play';
    if ((how === 'failed' || how === 'none') && my === run) how = await playBuiltin(item.part, item.slow, started('builtin'));
    if (how !== 'ended') whole = false;
  }
  if (my !== run) return false;         // stopped: whoever stopped it has already tidied up
  pumping = null;
  {
    emit('idle');
    if (whole) for (const h of [...endHandlers]) { try { h(); } catch { /* a screen that is gone */ } }
  }
  return whole;
}

/**
 * Sentence-by-sentence speech: the clip is prepared at once (several at the same time), the
 * sentences play in the order they were queued.
 * @param {string | Part} part
 * @param {{ slow?: boolean, onStart?: () => void, fresh?: boolean }} [opts] slow: default from
 *        „Pomalá výslovnost“; fresh: do not use the cache (the Settings test)
 */
export function enqueue(part, opts = {}) {
  const [p] = asParts(part);
  if (!p) return;
  if (!pumping && !queue.length) { lastParts = []; turn += 1; turnStart = nowMs(); }
  lastParts.push(p);
  const slow = typeof opts.slow === 'boolean' ? opts.slow : store.get('slow', false) === true;
  queue.push({ part: p, slow, onStart: opts.onStart, clip: clipFor(p, { fresh: opts.fresh === true }) });
  pumping ||= pump();
}

/** @returns {Promise<boolean>} resolves when everything queued was said; true = to the end */
export function flushQueue() {
  return pumping || Promise.resolve(true);
}

/** Stops whatever is being said and forgets what was queued. */
export function stop() {
  const was = Boolean(pumping || halt);
  run += 1;
  queue = [];
  pumping = null;
  if (halt) halt();
  if (hasSynth()) { try { win().speechSynthesis.cancel(); } catch { /* nothing queued */ } }
  if (was) {
    for (const h of [...stopHandlers]) { try { h(); } catch { /* a screen that is gone */ } }
    emit('idle');
  }
}

/**
 * Says the parts one after another, replacing whatever was being said.
 * @param {string | Part | (string | Part)[]} parts
 * @param {{ slow?: boolean, signal?: AbortSignal, onStart?: () => void, lang?: "de" | "cs", fresh?: boolean }} [opts]
 * @returns {Promise<boolean>} true = played to the end
 */
export function speak(parts, opts = {}) {
  stop();
  const list = asParts(parts, opts.lang);
  if (!list.length) return Promise.resolve(false);
  list.forEach((p, i) => enqueue(p, { slow: opts.slow, fresh: opts.fresh, onStart: i === 0 ? opts.onStart : undefined }));
  const done = flushQueue();
  if (opts.signal) {
    const my = run;
    const onAbort = () => { if (my === run) stop(); };
    if (opts.signal.aborted) onAbort(); else opts.signal.addEventListener('abort', onAbort, { once: true });
    done.finally(() => opts.signal.removeEventListener('abort', onAbort));
  }
  return done;
}

/**
 * The last thing spoken once more: from the cache, no new request; slowly = the same clip at 0.8×.
 * @param {{ slow?: boolean }} [opts]
 * @returns {Promise<boolean>}
 */
export function replay(opts = {}) {
  const parts = lastParts.slice();
  return parts.length ? speak(parts, { slow: opts.slow }) : Promise.resolve(false);
}

/* ---------- the microphone ---------- */

let mic = null;                   // the open MediaStream
let active = null;                // the listening in progress
let watching = false;

const session = (type) => { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* Safari only */ } };
/** iPhones play quietly while the microphone is open: there it is released before every reply. */
const releaseEarly = () => typeof navigator !== 'undefined' && Boolean(navigator.audioSession);
const live = (stream) => Boolean(stream?.getAudioTracks?.().some((t) => t.readyState === 'live'));

function micError(e) {
  const name = e?.name || '';
  const code = name === 'NotAllowedError' || name === 'SecurityError' ? 'not_granted' : e?.code || 'no_mic';
  return Object.assign(new Error(code), { code });
}

/**
 * Opens the microphone (one stream per conversation; on iPhones it is released before each reply).
 * @returns {Promise<MediaStream>} rejects with `code`: "not_granted" | "no_mic"
 */
export async function openMic() {
  if (live(mic)) return mic;
  if (!hasMic()) throw micError({ code: 'no_mic' });
  if (!watching && typeof document !== 'undefined') {
    watching = true;
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (active) active.finish('hidden'); closeMic(); } });
  }
  session('play-and-record');
  try {
    mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  } catch (e) { session('playback'); throw micError(e); }
  return mic;
}

/** Releases the microphone. */
export function closeMic() {
  if (mic) { try { for (const t of mic.getTracks()) t.stop(); } catch { /* already stopped */ } mic = null; }
  session('playback');
}

const TAP = `class LinTap extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(1024); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) for (let i = 0; i < ch.length; i++) { this.buf[this.n++] = ch[i]; if (this.n === 1024) { this.port.postMessage(this.buf.slice(0)); this.n = 0; } }
    return true;
  }
}
registerProcessor('lin-tap', LinTap);`;

/** Taps the stream as PCM frames of 1024 samples: AudioWorklet, or ScriptProcessor on old phones. */
async function capture(stream, onFrame) {
  const Ctx = AC();
  const ctx = new Ctx();
  if (ctx.state !== 'running') { try { await ctx.resume(); } catch { /* resumes with the first frame */ } }
  const source = ctx.createMediaStreamSource(stream);
  const mute = ctx.createGain();
  mute.gain.value = 0;
  let node = null;
  try {
    if (!ctx.audioWorklet || !win().AudioWorkletNode) throw new Error('no worklet');
    const url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }));
    try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
    node = new (win().AudioWorkletNode)(ctx, 'lin-tap');
    node.port.onmessage = (e) => onFrame(e.data);
  } catch {
    node = ctx.createScriptProcessor(1024, 1, 1);
    node.onaudioprocess = (e) => onFrame(new Float32Array(e.inputBuffer.getChannelData(0)));
  }
  source.connect(node);
  node.connect(mute);
  mute.connect(ctx.destination);
  return {
    sampleRate: ctx.sampleRate,
    frameMs: (1024 / ctx.sampleRate) * 1000,
    stop() {
      try { if (node.port) node.port.onmessage = null; else node.onaudioprocess = null; source.disconnect(); node.disconnect(); mute.disconnect(); } catch { /* already apart */ }
      try { ctx.close(); } catch { /* already closed */ }
    },
  };
}

const NOTHING = { de: '', cs: '', lang: null, wav: null };

/**
 * One recording as text, by the first recogniser that answers.
 *
 * HONESTY RULE: `contextHint` is what the conversation is about ({ topic, lastSaid }). Never put
 * the sentence the learner is expected to say in it; where she is asked to say a known
 * sentence, pass no hint at all.
 * @param {Blob | ArrayBuffer} recording a WAV from `listen`, or whatever the phone's recorder made
 * @param {{ mode?: "de" | "cs" | "auto", contextHint?: { topic?: string, lastSaid?: string } | null,
 *           signal?: AbortSignal }} [opts]
 * @returns {Promise<{ de: string, cs: string, lang: "de" | "cs" | null, provider: string }>}
 *          rejects (with `reason`) when no recogniser answered
 */
export async function transcribe(recording, { mode = 'de', contextHint = null, signal } = {}) {
  const blob = recording instanceof Blob ? recording : new Blob([recording], { type: 'audio/wav' });
  const t0 = nowMs();
  let last = null;
  for (const model of sttOrder({ ...sttState(), canRecord: true, builtin: false })) {
    try {
      const heard = await transcribeWith(model, blob, { key: oaKey(), mode, contextHint, fetchImpl: cfg.fetchImpl, base: cfg.openaiBase, signal });
      delete noted.stt[model];
      T.stt = { provider: model, ms: Math.round(nowMs() - t0) };
      return { ...heard, provider: model };
    } catch (e) {
      if (e?.reason === 'aborted') throw e;
      last = e;
      const why = e?.reason || 'failed';
      noted.stt[model] = why;
      if (why === 'timeout') tooSlow(failedStt, model);
      else if (!PASSING.includes(why)) failedStt.set(model, why);
    }
  }
  throw last || Object.assign(new Error('unavailable'), { reason: 'unavailable' });
}

/** The learner tapped „Hotovo“: her turn ends now. */
export function finishNow() {
  if (active) active.finish('done');
}

/**
 * Listens to one turn of hers.
 *
 * With an OpenAI key the microphone is recorded as PCM and the end of her turn is found from
 * loudness: after `earlyMs` of silence `onEarly(snapshot, signal)` hands over a promise of what
 * was said so far, so the caller can prepare the reply; when she speaks again, `signal` aborts
 * and that work is out of date. After `patienceMs` of silence the turn is over. Before she
 * starts there is no deadline (the microphone is let go quietly after 45 s of silence).
 * Without a key the phone's own recognition listens (no early snapshot, one language).
 *
 * @param {{ mode?: "de" | "cs" | "auto", contextHint?: { topic?: string, lastSaid?: string } | null,
 *           patienceMs?: number, earlyMs?: number, signal?: AbortSignal,
 *           onState?: (state: "starting" | "listening" | "hearing" | "early" | "working", text?: string) => void,
 *           onEarly?: (snapshot: Promise<{ de: string, cs: string, lang: string | null, wav: Blob }>, signal: AbortSignal) => void }} [o]
 *        contextHint: see `transcribe` (the honesty rule)
 * @returns {Promise<{ de: string, cs: string, lang: "de" | "cs" | null, wav: Blob | null, reason: string,
 *                     early?: boolean, provider?: string }>}
 *          reason: "silence" (she finished), "done" (she tapped), "max", "idle" (she never spoke),
 *          "nothing" (she tapped but nothing was heard), "stt_failed", "aborted", "hidden".
 *          Rejects only when listening cannot start: `code` "not_granted" | "no_mic" | "unavailable".
 */
export function listen(o = {}) {
  if (active) active.finish('aborted');
  const recorded = sttOrder(sttState()).some((p) => p !== 'builtin');
  if (recorded) return AC() ? listenRecorded(o) : listenRecorder(o);
  if (SR()) return listenBuiltin(o);
  return Promise.reject(micError({ code: 'unavailable' }));
}

async function listenRecorded({ mode = 'de', contextHint = null, patienceMs: patience, earlyMs = EARLY_MS, signal, onState = () => {}, onEarly }) {
  let finish = () => {};
  let ended = null;
  const me = active = { finish: (why) => { ended ??= why; finish(why); } };
  const over = () => { if (active === me) active = null; };
  onState('starting');
  let stream;
  try { stream = await openMic(); } catch (e) { over(); throw e; }
  if (ended || signal?.aborted) { over(); return { ...NOTHING, reason: ended || 'aborted' }; }

  const chunks = [];
  let early = null;
  let cap = null;
  let ep = null;
  const snapshot = () => new Blob([recordingToWav(chunks, cap.sampleRate, Math.max(0, ep.startedAt - 300))], { type: 'audio/wav' });
  const dropEarly = () => { if (early) { early.stale = true; early.ctl.abort(); early = null; } };

  const reason = await new Promise((resolve) => {
    finish = resolve;
    if (signal) signal.addEventListener('abort', () => resolve('aborted'), { once: true });
    capture(stream, (frame) => {
      if (!ep) return;
      chunks.push(frame);
      for (const ev of ep.push(level(frame))) {
        if (ev === 'speech') { T.heardAt = nowMs(); onState('hearing'); }
        else if (ev === 'early') {
          const ctl = new AbortController();
          const wav = snapshot();
          const heard = transcribe(wav, { mode, contextHint, signal: ctl.signal }).then((r) => ({ ...r, wav }));
          heard.catch(() => {});
          early = { heard, ctl, stale: false };
          onState('early');
          if (onEarly) { try { onEarly(heard, ctl.signal); } catch { /* the caller's business */ } }
        } else if (ev === 'resume') { dropEarly(); onState('hearing'); }
        else if (ev === 'end') resolve('silence');
        else if (ev === 'idle') resolve('idle');
        else if (ev === 'max') resolve('max');
      }
    }).then((c) => {
      cap = c;
      ep = createEndpointer({ earlyMs, patienceMs: patience ?? patienceMs(store.get('pace', 'klidne')), frameMs: c.frameMs });
      if (ended) { resolve(ended); return; }
      T.listenAt = nowMs();
      onState('listening');
    }, () => resolve('no_capture'));
  });
  ended ??= reason;
  T.endAt = nowMs();
  if (cap) cap.stop();
  if (releaseEarly()) closeMic();
  const spoke = ep && ep.startedAt >= 0;

  try {
    if (reason === 'aborted' || reason === 'hidden' || reason === 'no_capture') { dropEarly(); return { ...NOTHING, reason: reason === 'no_capture' ? 'stt_failed' : reason }; }
    // a tap on „Hotovo“ is believed even when the meter heard no speech (a quiet voice)
    if (!spoke && !(reason === 'done' && chunks.length > 12)) { dropEarly(); return { ...NOTHING, reason: reason === 'done' ? 'nothing' : 'idle' }; }
    onState('working');
    if (early && !early.stale) {
      try { return { ...(await early.heard), reason, early: true }; } catch { /* transcribe again below */ }
    }
    const wav = new Blob([recordingToWav(chunks, cap.sampleRate, spoke ? Math.max(0, ep.startedAt - 300) : 0)], { type: 'audio/wav' });
    try {
      const heard = await transcribe(wav, { mode, contextHint, signal });
      if (!heard.de && !heard.cs) return { ...NOTHING, wav, reason: 'nothing' };
      return { ...heard, wav, reason };
    } catch (e) {
      return { ...NOTHING, wav, reason: e?.reason === 'aborted' ? 'aborted' : 'stt_failed' };
    }
  } finally { over(); }
}

/** A phone without Web Audio: the recorder's own file, ended by her tap (or after 20 s). */
async function listenRecorder({ mode = 'de', contextHint = null, signal, onState = () => {} }) {
  let finish = () => {};
  let ended = null;
  const me = active = { finish: (why) => { ended ??= why; finish(why); } };
  const over = () => { if (active === me) active = null; };
  onState('starting');
  let stream;
  try { stream = await openMic(); } catch (e) { over(); throw e; }
  try {
    const rec = new (win().MediaRecorder)(stream);
    const parts = [];
    rec.ondataavailable = (e) => { if (e.data?.size) parts.push(e.data); };
    const stopped = new Promise((r) => { rec.onstop = r; });
    rec.start();
    onState('hearing');
    const reason = ended || await new Promise((resolve) => {
      finish = resolve;
      setTimeout(() => resolve('max'), 20000);
      if (signal) signal.addEventListener('abort', () => resolve('aborted'), { once: true });
    });
    try { rec.stop(); } catch { /* already stopped */ }
    await stopped;
    if (releaseEarly()) closeMic();
    if (reason === 'aborted' || reason === 'hidden') return { ...NOTHING, reason };
    const blob = new Blob(parts, { type: rec.mimeType || 'audio/webm' });
    if (blob.size < 1500) return { ...NOTHING, reason: 'nothing' };
    onState('working');
    try {
      const heard = await transcribe(blob, { mode, contextHint, signal });
      return heard.de || heard.cs ? { ...heard, wav: blob, reason } : { ...NOTHING, wav: blob, reason: 'nothing' };
    } catch (e) { return { ...NOTHING, wav: blob, reason: e?.reason === 'aborted' ? 'aborted' : 'stt_failed' }; }
  } catch { return { ...NOTHING, reason: 'stt_failed' }; } finally { over(); }
}

/** The phone's own recognition: one language, no recording, it decides by itself when she finished. */
function listenBuiltin({ mode = 'de', signal, onState = () => {} }) {
  return new Promise((resolve, reject) => {
    const Rec = SR();
    const lang = mode === 'cs' ? 'cs' : 'de';
    let rec;
    let text = '';
    let started = false;
    let why = null;
    const me = active = { finish: (reason) => { why ??= reason; try { if (reason === 'done') rec.stop(); else rec.abort(); } catch { /* not running */ } } };
    const t0 = nowMs();
    try {
      rec = new Rec();
      rec.lang = lang === 'cs' ? 'cs-CZ' : 'de-DE';
      rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
      rec.onstart = () => { started = true; onState('listening'); };
      rec.onresult = (e) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) text = (text + ' ' + r[0].transcript).trim(); else interim += r[0].transcript;
        }
        onState('hearing', interim || text);
      };
      rec.onerror = (e) => {
        if (started) return;
        if (active === me) active = null;
        reject(micError({ code: e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'not_granted' : e.error === 'language-not-supported' ? 'unavailable' : 'no_mic' }));
      };
      rec.onend = () => {
        if (active === me) active = null;
        if (!started) { reject(micError({ code: 'no_mic' })); return; }
        if (why === 'aborted' || why === 'hidden') { resolve({ ...NOTHING, reason: why }); return; }
        if (text) T.stt = { provider: 'builtin', ms: Math.round(nowMs() - t0) };
        resolve(text
          ? { de: lang === 'de' ? text : '', cs: lang === 'cs' ? text : '', lang, wav: null, reason: why === 'done' ? 'done' : 'silence', provider: 'builtin' }
          : { ...NOTHING, reason: why === 'done' ? 'nothing' : 'idle' });
      };
      if (signal) signal.addEventListener('abort', () => me.finish('aborted'), { once: true });
      onState('starting');
      rec.start();
    } catch { if (active === me) active = null; reject(micError({ code: 'no_mic' })); }
  });
}
