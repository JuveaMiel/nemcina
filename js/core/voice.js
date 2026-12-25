// The app's voice as the screens know it (`app.voice`), and the Claude call of the live app.
//
// Speaking and listening themselves live in audio.js (which provider speaks, the cache, the
// one <audio> element, the microphone); the free conversation lives in talk.js and tutor.js.
// This module keeps the small interface the screens were written against:
//
//   say(text, { slow, who }) / speak(what, opts) / stop() / onState() / onSpeechEnd() / onStopped()
//   sayReply(fixed, reply)                 → the corrected sentence, then the reply
//   appVoice.transcribe(blob, { context }) → one recording as German text (the new recogniser chain)
//   installUnlock()                        → every tap unlocks audio on phones
//   caps()                                 → what this phone and these keys can do
//   askClaude(messages, { signal })        → the live app's JSON request (the Settings key test)
//   transcribe(blob, { context })          → the live app's transcription request, kept as it was
//                                            (gpt-4o-transcribe; no screen calls it any more)

import { store } from './store.js';
import * as audio from './audio.js';

/* ---------- Claude ---------- */

/** @returns {boolean} true when an Anthropic key is saved */
export function hasKey() {
  return Boolean(store.get('key', ''));
}

/**
 * One request to the Claude Messages API; the answer must be a JSON object.
 * @param {{ role: "user" | "assistant", content: string }[]} messages
 * @param {{ signal?: AbortSignal }} [opts]
 * @returns {Promise<any>} the JSON object found in the reply
 * @throws {{ code: "cancelled" | "upstream_error" | "bad_key" | "rate_limited" | "bad_request" | "refused" | "invalid_json" }}
 */
export async function askClaude(messages, opts = {}) {
  const model = store.get('model', 'claude-haiku-5-5');
  const headers = { 'content-type': 'application/json', 'x-api-key': store.get('key', ''), 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' };
  const body = { model, max_tokens: 4000, output_config: { effort: 'low' }, messages };
  if (model === 'claude-opus-5-5') { headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; body.fallbacks = 'default'; }
  let res;
  try { res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: JSON.stringify(body), signal: opts.signal }); }
  catch (e) { throw { code: e && e.name === 'AbortError' ? 'cancelled' : 'upstream_error' }; }
  if (!res.ok) throw { code: res.status === 401 || res.status === 403 ? 'bad_key' : res.status === 429 ? 'rate_limited' : res.status === 400 ? 'bad_request' : 'upstream_error' };
  const data = await res.json();
  if (data.stop_reason === 'refusal') throw { code: 'refused' };
  const text = (data.content || []).filter((x) => x.type === 'text').map((x) => x.text).join('');
  try { return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch (e) { throw { code: 'invalid_json' }; }
}

/** The live app's `sample` object, for code ported together with it: `makeSample().json(messages, { signal })`. */
export function makeSample() {
  return { json: askClaude };
}

/** What to tell the learner when askClaude fails (the live app's texts, in the „ty“ form). */
export const ERR_CS = {
  bad_key: 'API klíč není platný. Zkontroluj ho v Nastavení.',
  bad_request: 'Požadavek byl odmítnut. Zkontroluj, že je na účtu Anthropic kredit.',
  rate_limited: 'Příliš mnoho zpráv najednou nebo vyčerpaný limit. Zkus to za chvíli znovu.',
  refused: 'Na tuhle zprávu Josefina odpovědět nemůže. Zkus to říct jinak.',
  invalid_json: 'Odpověď se nepodařilo přečíst. Pošli prosím zprávu ještě jednou.',
};

/**
 * @param {unknown} err what askClaude threw
 * @param {string} [fallback] for network failures and anything unknown
 * @returns {string} empty for a cancelled request
 */
export function errorCs(err, fallback = 'Spojení se nepovedlo. Zkus to prosím znovu.') {
  const code = err && /** @type {any} */ (err).code;
  return code === 'cancelled' ? '' : (ERR_CS[code] || fallback);
}

/* ---------- Josefina's voice ---------- */

/** @type {typeof audio.onSpeechEnd} called when speech finished by itself */
export const onSpeechEnd = (handler) => audio.onSpeechEnd(handler);
/** @type {typeof audio.onStopped} called when speech was stopped on purpose */
export const onStopped = (handler) => audio.onStopped(handler);
/** @param {(e: { state: "speaking" | "idle" }) => void} handler @returns {() => void} unsubscribe */
export const onState = (handler) => audio.onState(handler);

/**
 * Says one text or several parts, replacing whatever was being said.
 * @param {string | { text: string, language?: "de" | "cs", lang?: "de" | "cs", who?: string }[]} what
 * @param {{ language?: "de" | "cs", slow?: boolean }} [opts] slow: default from the „Pomalá výslovnost“ setting
 * @returns {Promise<boolean>} resolves when the speech ended or was replaced; true = said to the end
 */
export function speak(what, opts = {}) {
  return audio.speak(audio.asParts(what, opts.language === 'cs' ? 'cs' : 'de'), typeof opts.slow === 'boolean' ? { slow: opts.slow } : {});
}

/** Stops whatever is being said. */
export function stop() { audio.stop(); }

/**
 * Says a German text aloud („/“ between variants is read as a pause).
 * @param {string} text
 * @param {{ slow?: boolean, who?: string }} [opts] slow: default from the „Pomalá výslovnost“
 *        setting; who: a cast id from svet.json, for a character's own voice
 */
export function say(text, opts = {}) {
  const part = { text: String(text ?? ''), lang: 'de', ...(opts.who ? { who: opts.who } : {}) };
  audio.speak([part], typeof opts.slow === 'boolean' ? { slow: opts.slow } : {}).catch(() => {});
}

/**
 * Josefina says the corrected sentence first, then her reply.
 * @param {string} fixed the learner's sentence corrected, or "" when there is nothing to correct
 * @param {string} reply
 * @param {{ slow?: boolean }} [opts]
 */
export function sayReply(fixed, reply, opts = {}) {
  if (!fixed) { say(reply, opts); return; }
  audio.speak([{ text: 'Správně je:', lang: 'cs' }, { text: fixed, lang: 'de' }, { text: reply, lang: 'de' }],
    typeof opts.slow === 'boolean' ? { slow: opts.slow } : {}).catch(() => {});
}

/* ---------- listening ---------- */

/**
 * The live app's transcription request, kept exactly as it was (and tested as such). The
 * screens use `appVoice.transcribe`, which tries the new recogniser first. Needs "nem.oaKey".
 * @param {Blob} blob the recording (webm, mp4 or ogg, as the phone's recorder made it)
 * @param {{ context?: { topic?: string, lastSaid?: string } | null }} [opts]
 *   context: what the conversation is about; leave it empty when she is asked to say a known
 *            sentence. NEVER put the expected sentence in here: the recogniser would "hear" it
 *            whatever she says.
 * @returns {Promise<string>} the text, "" when nothing was understood
 * @throws {Error} when the request fails
 */
export async function transcribe(blob, { context } = {}) {
  const about = context || {};
  const fd = new FormData();
  fd.append('file', blob, 'odpoved.' + (/mp4|m4a|aac/.test(blob.type) ? 'mp4' : /ogg/.test(blob.type) ? 'ogg' : 'webm'));
  fd.append('model', 'gpt-4o-transcribe');
  fd.append('language', 'de');
  fd.append('prompt', 'Eine Deutschlernende (Anfängerin, Muttersprache Tschechisch) antwortet im Gespräch.' + (about.topic ? ' Thema: ' + about.topic + '.' : '') + (about.lastSaid ? ' Die Lehrerin hat gerade gesagt: „' + about.lastSaid + '“' : '') + ' Schreibe genau das, was sie sagt, auch mit Fehlern.');
  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { 'authorization': 'Bearer ' + store.get('oaKey', '') }, body: fd });
  if (!res.ok) throw new Error('stt ' + res.status);
  return String((await res.json()).text || '').trim();
}

/**
 * One recording → the German words the recogniser heard, by the first recogniser that answers
 * (gpt-transcribe, then gpt-4o-transcribe; see audio.js).
 *
 * HONESTY RULE: `context` is what a conversation is about. Where she is asked to say a known
 * sentence, pass an empty object: the expected sentence is NEVER given to the recogniser.
 * @param {Blob} blob the recording
 * @param {{ context?: { topic?: string, lastSaid?: string } | null }} [opts]
 * @returns {Promise<string>} the text, "" when nothing was understood
 * @throws {Error} when no recogniser answered
 */
async function transcribeDe(blob, { context } = {}) {
  const hint = context && (context.topic || context.lastSaid) ? { topic: context.topic, lastSaid: context.lastSaid } : null;
  const heard = await audio.transcribe(blob, { mode: 'de', contextHint: hint });
  return heard.de;
}

function canRecordAudio() {
  return typeof navigator !== 'undefined' && typeof window !== 'undefined'
    && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
}

/* ---------- unlock ---------- */

let unlockInstalled = false;

/**
 * Phones play sound only after a tap. Every tap anywhere unlocks the shared <audio> element and
 * the phone's own voice (audio.unlock does nothing once it has worked), so later speech may
 * start by itself. Call once at start; calling again does nothing.
 */
export function installUnlock() {
  if (unlockInstalled || typeof document === 'undefined') return;
  unlockInstalled = true;
  document.addEventListener('pointerdown', () => audio.unlock(), { capture: true, passive: true });
}

/* ---------- capabilities ---------- */

/**
 * What can be used right now.
 * @returns {{ claude: boolean, ttsNatural: boolean, ttsBuiltin: boolean, sttNatural: boolean,
 *             sttBuiltin: boolean, canRecord: boolean, online: boolean }}
 *   claude: an Anthropic key is saved; ttsNatural / sttNatural: an OpenAI voice / recogniser
 *   will be used; ttsBuiltin / sttBuiltin: the phone's own voice / speech recognition exists;
 *   canRecord: the phone's recorder works (the „řekni to nahlas“ card records with it)
 */
export function caps() {
  const c = audio.caps();
  const canRecord = canRecordAudio();
  return {
    claude: hasKey(),
    ttsNatural: c.ttsNatural,
    ttsBuiltin: c.ttsBuiltin,
    sttNatural: c.sttNatural,
    sttBuiltin: c.sttBuiltin,
    canRecord,
    online: c.online,
  };
}

/* ---------- what the screens get as `app.voice` ---------- */

/** The interface of the screens: the functions above, with `transcribe` on the new recogniser chain. */
export const appVoice = {
  caps, hasKey, askClaude, errorCs,
  speak, say, sayReply, stop, onState, onSpeechEnd, onStopped,
  transcribe: transcribeDe,
  prefetch: (parts) => audio.prefetch(parts),
  unlock: () => audio.unlock(),
};
