// The three OpenAI requests the app makes with the learner's own key (tech/openai-realtime-tts.md,
// tech/openai-audio.md): speech from the Realtime API, speech from the older endpoint (shut down
// on 2027-01-06), and transcription of a finished recording. Nothing here touches the DOM, the
// microphone or storage: the key, `fetch` and `WebSocket` come in as arguments, so the requests
// are tested against fakes. audio.js decides which of them is used when.

import { compareHeard } from './pron.js';

export const OPENAI_BASE = 'https://api.openai.com';
export const OPENAI_WS = 'wss://api.openai.com';
export const REALTIME_MODEL = 'gpt-realtime-2.1-mini';
export const SPEECH_MODEL = 'gpt-4o-mini-tts';
export const STT_MODEL = 'gpt-transcribe';
export const STT_MODEL_OLD = 'gpt-4o-transcribe';
/** Raw PCM from the Realtime API: mono, 16 bit, little endian, this many samples a second. */
export const REALTIME_RATE = 24000;

const REALTIME_VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse', 'marin', 'cedar'];

/**
 * The voice to ask the Realtime API for: `nova`, `fable` and `onyx` exist only on the older
 * endpoint, so they (and anything unknown) are spoken as `coral`.
 * @param {unknown} voice "nem.voice"
 * @returns {string}
 */
export function realtimeVoice(voice) {
  return REALTIME_VOICES.includes(/** @type {string} */ (voice)) ? /** @type {string} */ (voice) : 'coral';
}

function failure(reason, extra = {}) {
  return Object.assign(new Error(reason), { reason, ...extra });
}
const abortError = () => Object.assign(new Error('aborted'), { name: 'AbortError', reason: 'aborted' });
const isAbort = (e, signal) => e?.name === 'AbortError' || Boolean(signal?.aborted);

/**
 * A signal that aborts when `outer` does or after `ms` (a request that never answers must not
 * hold the conversation up). `timedOut()` tells the two apart; call `done()` when the request is over.
 */
function deadline(outer, ms) {
  const ctl = new AbortController();
  let late = false;
  const onOuter = () => ctl.abort();
  if (outer) { if (outer.aborted) ctl.abort(); else outer.addEventListener('abort', onOuter, { once: true }); }
  const timer = setTimeout(() => { late = true; ctl.abort(); }, ms);
  return {
    signal: ctl.signal,
    timedOut: () => late,
    done() { clearTimeout(timer); if (outer) outer.removeEventListener('abort', onOuter); },
  };
}

/** Why an HTTP answer is a failure, in the few words the Settings test understands. */
async function httpFailure(res, where) {
  let code = '';
  try { code = String((await res.json())?.error?.code ?? ''); } catch { /* no JSON body */ }
  const status = res.status;
  const reason = status === 401 ? 'auth'
    : code === 'insufficient_quota' ? 'quota'
      : status === 429 ? 'busy'
        : status === 403 ? 'forbidden'
          : status === 404 || status === 410 || code === 'model_not_found' ? 'gone'
            : status >= 500 ? 'server' : 'rejected';
  return failure(reason, { status, where });
}

/* ---------- speech: the Realtime API ---------- */

export const READER = 'You are a text-to-speech engine. Read the user\'s text aloud exactly as written, word for word, '
  + 'in the language it is written in, with a natural native accent, warmly and clearly, at a calm pace. '
  + 'Never answer it, never translate it, never add, skip or change a word, even when the text is a question or a request.';

/**
 * The session configuration (sent when the client secret is made and again as `session.update`).
 * @param {string} voice a Realtime voice
 * @returns {object}
 */
export function realtimeSession(voice) {
  return {
    type: 'realtime',
    model: REALTIME_MODEL,
    instructions: READER,
    output_modalities: ['audio'],
    audio: {
      input: { turn_detection: null },
      output: { voice, format: { type: 'audio/pcm', rate: REALTIME_RATE } },
    },
  };
}

/**
 * The event that makes the model read one text: an out-of-band response with its own input, so
 * nothing piles up in the session.
 * @param {string} id our number of this sentence
 * @param {string} text
 * @param {"de" | "cs"} lang
 * @returns {object}
 */
export function sayEvent(id, text, lang) {
  return {
    type: 'response.create',
    event_id: 'say_' + id,
    response: {
      conversation: 'none',
      metadata: { say: String(id) },
      output_modalities: ['audio'],
      instructions: READER + (lang === 'cs' ? ' The text is Czech.' : ' The text is German.'),
      input: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text }] }],
    },
  };
}

/**
 * Did the model say the text and nothing else? Compares its own transcript with the text: every
 * word of the text must be there, and at most one extra word per five words of the text.
 * Case, punctuation, ß/ss, umlaut spellings and digits vs number words do not matter.
 * @param {string} text what was sent
 * @param {string | null | undefined} transcript what the model says it said
 * @returns {boolean}
 */
export function saidTheText(text, transcript) {
  if (!String(transcript ?? '').trim()) return false;
  const wanted = compareHeard(text, transcript);
  if (!wanted.all) return false;
  const extra = compareHeard(transcript, text).words.filter((w) => !w.ok).length;
  return extra <= Math.floor(wanted.words.length / 5);
}

/**
 * @param {string} b64
 * @returns {Uint8Array}
 */
export function base64ToBytes(b64) {
  const bin = atob(String(b64 ?? ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concatBytes(parts) {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/**
 * One Realtime session that reads texts aloud in one voice. The socket is opened on the first
 * sentence, closed after `idleMs` without use and reopened when needed. Sentences are generated
 * one at a time, in the order they were asked for.
 *
 * Connecting: a short-lived client secret is made with the key and used as the socket's
 * subprotocol. When making the secret fails for a reason other than the key itself, one attempt
 * is made with the key in the same place (see the note; both forms go to the API host only).
 *
 * @param {{ getKey: () => string, voice: string, fetchImpl?: typeof fetch, WebSocketImpl?: any,
 *           base?: string, wsBase?: string, idleMs?: number, openMs?: number, sayMs?: number }} o
 * @returns {{ say(text: string, lang: "de" | "cs", opts?: { signal?: AbortSignal }): Promise<{ pcm: Uint8Array, transcript: string }>,
 *             close(): void, readonly how: string }}
 *          say rejects with an Error whose `reason` is one of: auth, forbidden, quota, busy, mint,
 *          socket, closed, timeout, failed, empty, aborted. how: "secret" | "direct" | "" (how
 *          the open socket was authenticated)
 */
export function createRealtimeVoice({ getKey, voice, fetchImpl, WebSocketImpl, base = OPENAI_BASE, wsBase = OPENAI_WS,
  idleMs = 90000, openMs = 6000, sayMs = 8000 }) {
  const doFetch = (...a) => (fetchImpl || globalThis.fetch)(...a);
  const WS = WebSocketImpl || globalThis.WebSocket;
  let ws = null;
  let opening = null;
  let how = '';
  let seq = 0;
  let idleTimer = null;
  let current = null;          // the sentence being generated
  let chain = Promise.resolve();

  async function mint(key) {
    const limit = deadline(null, openMs);
    try {
      let res;
      try {
        res = await doFetch(base + '/v1/realtime/client_secrets', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
          body: JSON.stringify({ expires_after: { anchor: 'created_at', seconds: 600 }, session: realtimeSession(voice) }),
          signal: limit.signal,
        });
      } catch { throw failure('mint', { where: 'client_secrets' }); }
      if (!res.ok) throw await httpFailure(res, 'client_secrets');
      let value = '';
      try { value = String((await res.json())?.value ?? ''); } catch { /* not JSON */ }
      if (!value) throw failure('mint', { where: 'client_secrets' });
      return value;
    } finally { limit.done(); }
  }

  function onMessage(data) {
    let ev;
    try { ev = JSON.parse(typeof data === 'string' ? data : String(data)); } catch { return; }
    const c = current;
    if (!c) return;
    const mine = (id) => !id || !c.responseId || id === c.responseId;
    if (ev.type === 'response.created') {
      if (!c.responseId) c.responseId = ev.response?.id ?? '';
    } else if (ev.type === 'response.output_audio.delta') {
      if (mine(ev.response_id) && ev.delta) c.audio.push(base64ToBytes(ev.delta));
    } else if (ev.type === 'response.output_audio_transcript.delta') {
      if (mine(ev.response_id)) c.heard += ev.delta ?? '';
    } else if (ev.type === 'response.output_audio_transcript.done') {
      if (mine(ev.response_id) && ev.transcript) c.transcript = ev.transcript;
    } else if (ev.type === 'response.done') {
      if (!mine(ev.response?.id)) return;
      const status = ev.response?.status;
      const fromDone = ev.response?.output?.[0]?.content?.find?.((p) => p?.transcript)?.transcript ?? '';
      if (status !== 'completed') c.finish(failure('failed', { detail: String(ev.response?.status_details?.reason ?? ev.response?.status_details?.error?.code ?? status ?? '') }));
      else if (!c.audio.length) c.finish(failure('empty'));
      else c.finish(null, { pcm: concatBytes(c.audio), transcript: String(c.transcript || fromDone || c.heard || '').trim() });
    } else if (ev.type === 'error') {
      const about = ev.error?.event_id;
      if (!about || about === c.eventId) c.finish(failure('failed', { detail: String(ev.error?.code ?? ev.error?.type ?? '') }));
    }
  }

  function drop() {
    const old = ws;
    ws = null; how = '';
    clearTimeout(idleTimer);
    if (old) { try { old.onmessage = old.onclose = old.onerror = null; old.close(); } catch { /* already closed */ } }
  }

  function openSocket(token) {
    return new Promise((resolve, reject) => {
      let sock;
      let settled = false;
      const done = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) { try { sock.onmessage = sock.onclose = sock.onerror = null; sock.close(); } catch { /* never opened */ } reject(err); return; }
        sock.onmessage = (e) => onMessage(e.data);
        sock.onerror = () => {};
        sock.onclose = () => { if (ws === sock) { ws = null; how = ''; } if (current) current.finish(failure('closed')); };
        resolve(sock);
      };
      const timer = setTimeout(() => done(failure('socket', { detail: 'timeout' })), openMs);
      try {
        sock = new WS(`${wsBase}/v1/realtime?model=${REALTIME_MODEL}`, ['realtime', 'openai-insecure-api-key.' + token]);
      } catch { done(failure('socket')); return; }
      sock.onmessage = (e) => {
        let ev;
        try { ev = JSON.parse(e.data); } catch { return; }
        if (ev.type === 'session.created') done(null);
        else if (ev.type === 'error') done(failure('socket', { detail: String(ev.error?.code ?? '') }));
      };
      sock.onerror = () => done(failure('socket'));
      sock.onclose = () => done(failure('socket', { detail: 'closed' }));
    });
  }

  function connect() {
    if (ws) return Promise.resolve(ws);
    opening ??= (async () => {
      const key = getKey();
      if (!key) throw failure('auth');
      let token = '';
      let via = 'secret';
      try { token = await mint(key); } catch (e) {
        if (['auth', 'forbidden', 'quota', 'busy'].includes(e.reason)) throw e;   // the key itself: the other way cannot help
        via = 'direct';
        token = key;
      }
      const sock = await openSocket(token);
      ws = sock; how = via;
      try { sock.send(JSON.stringify({ type: 'session.update', session: realtimeSession(voice) })); } catch { /* the first sentence will show */ }
      return sock;
    })().finally(() => { opening = null; });
    return opening;
  }

  async function sayNow(text, lang) {
    const sock = await connect();
    clearTimeout(idleTimer);
    const id = String(++seq);
    try {
      return await new Promise((resolve, reject) => {
        const timer = setTimeout(() => { if (current === c) { c.finish(failure('timeout')); drop(); } }, sayMs);
        // one response at a time and the socket is dropped after a timeout, so every event that
        // arrives while `current` is set belongs to this sentence
        const c = current = {
          eventId: 'say_' + id, responseId: '', audio: [], heard: '', transcript: '',
          finish(err, value) {
            if (current !== c) return;
            current = null;
            clearTimeout(timer);
            if (err) reject(err); else resolve(value);
          },
        };
        try { sock.send(JSON.stringify(sayEvent(id, text, lang))); } catch { c.finish(failure('closed')); }
      });
    } finally {
      if (ws === sock) {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(drop, idleMs);
        if (typeof idleTimer?.unref === 'function') idleTimer.unref();
      }
    }
  }

  return {
    get how() { return how; },
    say(text, lang, { signal } = {}) {
      if (signal?.aborted) return Promise.reject(abortError());
      // one sentence at a time; a sentence nobody waits for any more is still finished (it is
      // short, and stopping it in the middle would leave the socket in an unknown state)
      const run = chain.then(() => sayNow(text, lang));
      chain = run.catch(() => {});
      if (!signal) return run;
      return new Promise((resolve, reject) => {
        const onAbort = () => reject(abortError());
        signal.addEventListener('abort', onAbort, { once: true });
        run.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
      });
    },
    close() { if (current) current.finish(failure('closed')); drop(); },
  };
}

/* ---------- speech: the older endpoint ---------- */

/**
 * One text as an mp3 from `/v1/audio/speech` (works until 2027-01-06).
 * @param {{ key: string, voice: string, text: string, lang?: "de" | "cs", fetchImpl?: typeof fetch,
 *           base?: string, signal?: AbortSignal, timeoutMs?: number }} o
 * @returns {Promise<{ buf: ArrayBuffer, type: string }>}
 *          rejects with `reason`: auth, forbidden, quota, busy, gone, server, rejected, network, timeout, empty, aborted
 */
export async function legacySpeech({ key, voice, text, lang = 'de', fetchImpl, base = OPENAI_BASE, signal: outer, timeoutMs = 12000 }) {
  const limit = deadline(outer, timeoutMs);
  const signal = limit.signal;
  try {
    return await speechRequest();
  } catch (e) {
    if (limit.timedOut() && !outer?.aborted) throw failure('timeout', { where: 'speech' });
    throw e;
  } finally { limit.done(); }

  async function speechRequest() {
  let res;
  try {
    res = await (fetchImpl || globalThis.fetch)(base + '/v1/audio/speech', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model: SPEECH_MODEL, voice, input: text, response_format: 'mp3',
        instructions: lang === 'cs'
          ? 'You are Josefina, a warm, friendly teacher. Speak Czech with a natural native Czech accent, clearly and at a calm, unhurried pace.'
          : 'You are Josefina, a warm, friendly German teacher talking to a beginner. Speak German with a natural native German accent, clearly and at a calm, unhurried pace. Any Czech words are spoken in Czech.',
      }),
      signal,
    });
  } catch (e) {
    if (isAbort(e, signal)) throw abortError();
    throw failure('network', { where: 'speech' });
  }
  if (!res.ok) throw await httpFailure(res, 'speech');
  let buf;
  try { buf = await res.arrayBuffer(); } catch (e) { if (isAbort(e, signal)) throw abortError(); throw failure('network', { where: 'speech' }); }
  if (!buf.byteLength) throw failure('empty', { where: 'speech' });
  return { buf, type: 'audio/mpeg' };
  }
}

/* ---------- transcription ---------- */

const PROMPT_DE = 'Eine Deutschlernende (Anfängerin, Muttersprache Tschechisch) antwortet im Gespräch.';
const PROMPT_END = ' Schreibe genau das, was sie sagt, auch mit Fehlern.';

/**
 * The recogniser's prompt: who is speaking and, in a conversation, what it is about.
 *
 * HONESTY RULE: `contextHint` may hold the topic and Josefina's last sentence, NEVER the sentence
 * the learner is expected to say: the recogniser would "hear" it whatever she says. Where she is
 * asked to say a known sentence, the hint is left out altogether. Nothing is ever sent as
 * `keywords`.
 * @param {("de" | "cs")[]} langs the languages listened for
 * @param {{ topic?: string, lastSaid?: string } | null} [contextHint]
 * @returns {string}
 */
export function sttPrompt(langs, contextHint) {
  const line = (x) => String(x ?? '').replace(/\s+/g, ' ').trim();
  const about = contextHint || {};
  if (langs.length === 1 && langs[0] === 'cs') {
    return 'Česká začátečnice se při hodině němčiny ptá česky, ve větě může být německé slovo. Zapiš přesně, co říká.';
  }
  return PROMPT_DE
    + (langs.includes('cs') ? ' Manchmal stellt sie eine Frage auf Tschechisch.' : '')
    + (line(about.topic) ? ' Thema: ' + line(about.topic) + '.' : '')
    + (line(about.lastSaid) ? ' Die Lehrerin hat gerade gesagt: „' + line(about.lastSaid) + '“' : '')
    + PROMPT_END;
}

/** A file name the API recognises the container by (some iPhone mp4 recordings need „.m4a“). */
export function recordingName(type) {
  const t = String(type ?? '');
  return 'rec.' + (/wav/.test(t) ? 'wav' : /mp4|m4a|aac/.test(t) ? 'm4a' : /ogg/.test(t) ? 'ogg' : /mpeg|mp3/.test(t) ? 'mp3' : 'webm');
}

/**
 * The multipart body of one transcription request.
 * @param {string} model STT_MODEL or STT_MODEL_OLD
 * @param {Blob} blob the recording
 * @param {{ langs: ("de" | "cs")[], contextHint?: { topic?: string, lastSaid?: string } | null }} o
 * @returns {FormData}
 */
export function transcriptionForm(model, blob, { langs, contextHint = null }) {
  const fd = new FormData();
  fd.append('file', blob, recordingName(blob.type));
  fd.append('model', model);
  if (model === STT_MODEL) for (const l of langs) fd.append('languages[]', l);   // "languages" replaces "language": never both
  else fd.append('language', langs[0]);
  fd.append('prompt', sttPrompt(langs, contextHint));
  return fd;
}

async function transcriptionRequest(model, blob, o) {
  const limit = deadline(o.signal, o.timeoutMs ?? 15000);
  try {
    let res;
    try {
      res = await (o.fetchImpl || globalThis.fetch)((o.base || OPENAI_BASE) + '/v1/audio/transcriptions', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + o.key },
        body: transcriptionForm(model, blob, o),
        signal: limit.signal,
      });
    } catch (e) {
      if (limit.timedOut() && !o.signal?.aborted) throw failure('timeout', { where: 'transcriptions' });
      if (isAbort(e, limit.signal)) throw abortError();
      throw failure('network', { where: 'transcriptions' });
    }
    if (!res.ok) throw await httpFailure(res, 'transcriptions');
    let j = {};
    try { j = await res.json(); } catch { /* an empty answer is "nothing heard" */ }
    return { text: String(j?.text ?? '').trim(), codes: Array.isArray(j?.languages) ? j.languages.map((l) => String(l?.code ?? '')) : [] };
  } finally { limit.done(); }
}

/**
 * One recording as text, by one model.
 *  - `gpt-transcribe` takes both languages in one request and says which one it heard.
 *  - `gpt-4o-transcribe` takes one language: in mode "auto" the recording is sent twice at the
 *    same time (German, Czech) and both texts are returned; Josefina decides from the content.
 * @param {string} model STT_MODEL or STT_MODEL_OLD
 * @param {Blob} blob
 * @param {{ key: string, mode?: "de" | "cs" | "auto", contextHint?: { topic?: string, lastSaid?: string } | null,
 *           fetchImpl?: typeof fetch, base?: string, signal?: AbortSignal, timeoutMs?: number }} o
 * @returns {Promise<{ de: string, cs: string, lang: "de" | "cs" | null }>} lang: null when not known
 *          rejects with `reason`: auth, forbidden, quota, busy, gone, server, rejected, network, timeout, aborted
 */
export async function transcribeWith(model, blob, { mode = 'de', ...o }) {
  if (mode !== 'auto') {
    const { text } = await transcriptionRequest(model, blob, { ...o, langs: [mode] });
    return mode === 'cs' ? { de: '', cs: text, lang: 'cs' } : { de: text, cs: '', lang: 'de' };
  }
  if (model === STT_MODEL) {
    const { text, codes } = await transcriptionRequest(model, blob, { ...o, langs: ['de', 'cs'] });
    if (codes.includes('cs') && !codes.includes('de')) return { de: '', cs: text, lang: 'cs' };
    return { de: text, cs: '', lang: codes.includes('de') && !codes.includes('cs') ? 'de' : null };
  }
  const [de, cs] = await Promise.allSettled([
    transcriptionRequest(model, blob, { ...o, langs: ['de'] }),
    transcriptionRequest(model, blob, { ...o, langs: ['cs'] }),
  ]);
  if (de.status === 'rejected' && cs.status === 'rejected') throw de.reason;
  return {
    de: de.status === 'fulfilled' ? de.value.text : '',
    cs: cs.status === 'fulfilled' ? cs.value.text : '',
    lang: null,
  };
}
