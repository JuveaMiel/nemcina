// One live conversation with Josefina, start to finish (ARCHITEKTURA.md, section 3): it joins
// audio.js (her voice in, Josefina's voice out) and tutor.js (what Josefina answers), and tells
// the screen what to draw through events. No DOM here; everything it uses can be replaced
// through `deps`, so the whole flow is tested under Node with fakes.
//
// The short wait. While she speaks, audio.js watches for a pause. After about half a second of
// silence it hands over what was heard so far; from that moment the reply is prepared in the
// background: the words are transcribed, Josefina's answer starts streaming, and its first
// sentence is turned into sound. If she speaks on, all of that is thrown away. If she stays
// quiet until her turn is over, the prepared reply is played at once.

import { store as realStore, mistakesApi } from './store.js';
import { add as srsAdd } from './srs.js';
import { compareHeard } from './pron.js';
import * as realAudio from './audio.js';
import * as realTutor from './tutor.js';

/** The learner's turns in one conversation of a day. */
export const MAX_TURNS = 8;
/** After this many failed replies in a row the screen is asked to play the day's script. */
export const MAX_FAILURES = 2;
/** At most this many things Josefina remembers. */
export const MAX_MEM = 40;

const line = (x) => String(x ?? '').replace(/\s+/g, ' ').trim();

export const NOTE_CS = {
  not_granted: 'Mikrofon není povolený. Povol ho v prohlížeči, nebo odpověď napiš.',
  unavailable: 'Poslech tady není dostupný. Odpověď prosím napiš.',
  no_mic: 'Mikrofon se nepovedlo spustit. Zkus to znovu, nebo odpověď napiš.',
  nothing: 'Neslyšela jsem tě. Zkus to prosím znovu, klidně blíž k telefonu, nebo odpověď napiš.',
  stt_failed: 'Tvoje slova se teď nepodařilo přepsat. Zkus to znovu, nebo odpověď napiš.',
  no_hint: 'Zkus Josefinu jen pozdravit nebo jí říct „Noch einmal, bitte.“',
};

/**
 * Adds a fact Josefina should remember. Facts already there (whatever their case, spaces or
 * final full stop) are not added twice; at most `MAX_MEM` are kept, the oldest go first.
 * @param {{ cs?: string }[]} mem "nem.lin.mem", changed in place
 * @param {unknown} cs one short Czech sentence
 * @param {string} today "YYYY-MM-DD"
 * @returns {boolean} true when it was added
 */
export function remember(mem, cs, today) {
  const text = line(cs);
  if (!Array.isArray(mem) || !text || text.length > 200) return false;
  const norm = (x) => line(x).toLocaleLowerCase('cs').replace(/[.!…\s]+$/, '');
  if (mem.some((m) => norm(m?.cs) === norm(text))) return false;
  mem.push({ cs: text, at: today, src: 'talk' });
  if (mem.length > MAX_MEM) mem.splice(0, mem.length - MAX_MEM);
  return true;
}

/**
 * Is the corrected sentence really different from what she said? (Case, punctuation, ß/ss and
 * umlaut spellings do not count: the recogniser decides those, not she.)
 * @param {string} was what was heard or typed
 * @param {string | null} fix Josefina's FIX
 * @returns {boolean}
 */
export function isCorrection(was, fix) {
  if (!line(was) || !line(fix)) return false;
  return !(compareHeard(fix, was).all && compareHeard(was, fix).all);
}

/**
 * What the recogniser may know about the conversation.
 *
 * HONESTY RULE: never a sentence she is expected to say. Josefina's last line is passed only
 * when it is a question she answers in her own words; not after a Czech aside (there she is
 * invited to repeat the German) and not while a hint („Můžeš říct“) is on the screen.
 * @param {{ topic?: string, lastDe?: string, hadCzech?: boolean, hintShown?: boolean, mode?: string }} o
 * @returns {{ topic?: string, lastSaid?: string } | null}
 */
export function contextFor({ topic = '', lastDe = '', hadCzech = false, hintShown = false, mode = 'auto' } = {}) {
  if (mode === 'cs') return null;
  const out = {};
  if (line(topic)) out.topic = line(topic);
  const last = line(lastDe);
  if (last && /\?["“”»]?$/.test(last) && !hadCzech && !hintShown) out.lastSaid = last;
  return Object.keys(out).length ? out : null;
}

/**
 * @typedef {{ de: string, cs?: string, pron?: string, hd?: string, hc?: string, hp?: string }} Opening
 * @typedef {"idle" | "listening" | "early" | "thinking" | "speaking" | "ended"} TalkState
 */

/**
 * @param {{ world?: object | null, day?: { talk?: { briefEn?: string, goalCs?: string } } | null, free?: boolean,
 *           chapterN?: number, dayN?: number, placeId?: string, placeDe?: string, known?: { de: string, cs: string }[], opening: Opening, topic?: string,
 *           maxTurns?: number, canScript?: boolean, mem?: object[], srs?: object,
 *           deps?: { audio?: any, tutor?: any, store?: any, today?: () => string, now?: () => number,
 *                    saveSrs?: () => void, saveMem?: () => void } }} o
 *        day: today's day (its `talk.briefEn` and `talk.goalCs` go to Josefina); free: „Zavolat
 *        Josefině“; chapterN, dayN, placeId, placeDe: where the story stands (see tutor.js
 *        `buildSystem`); known: the sentences she has learned; opening: Josefina's scripted first line
 *        with the first hint; topic: a short German name of the situation (for the recogniser);
 *        canScript: the screen can play a scripted conversation instead (the "script" event);
 *        mem / srs: "nem.lin.mem" / "nem.lin.srs", changed in place and saved through deps
 * @returns {{ start(): void, micTap(): void, done(): void, askCzech(): void, help(): void,
 *             typed(text: string): boolean, repeat(opts?: { slow?: boolean }): void,
 *             say(text: string, opts?: { slow?: boolean }): void, end(): void,
 *             on(event: string, handler: (e: any) => void): () => void,
 *             readonly state: TalkState, readonly busy: boolean, timings(): object }}
 *
 * Events:
 *   "state"  { state, hearing?, mode? }      hearing: she is speaking right now; mode: "cs" for a Czech question
 *   "say"    { lang, text, first }           one sentence of Josefina's reply as it arrives (first: a new reply begins)
 *   "heard"  { text, lang, typed }           what she said, as soon as it is known
 *   "card"   { said, de, cs, praise, fix, why, saved }   the finished reply; fix/why: at most one correction
 *   "hint"   { de, cs, pron } | { noteCs }   „Nevím, poraď“
 *   "error"  { textCs, said, type }          a kind sentence; said: her words, so they are not lost; type: offer typing
 *   "done"   {}                              the conversation reached its end
 *   "script" {}                              (not in the architecture list) two replies failed: play the script
 */
export function createTalk({ world = null, day = null, free = false, chapterN = 1, dayN = 0, placeId = '', placeDe = '', known = [], opening, topic = '',
  maxTurns = MAX_TURNS, canScript = false, mem = [], srs = {}, deps = {} }) {
  const audio = deps.audio ?? realAudio;
  const tutor = deps.tutor ?? realTutor;
  const store = deps.store ?? realStore;
  const today = deps.today ?? (() => new Date().toISOString().slice(0, 10));
  const now = deps.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const saveSrs = deps.saveSrs ?? (() => {});
  const saveMem = deps.saveMem ?? (() => {});

  const handlers = new Map();
  const emit = (event, data = {}) => { for (const h of [...(handlers.get(event) ?? [])]) { try { h(data); } catch { /* a screen that is gone */ } } };

  const system = tutor.buildSystem(world, {
    chapterN, dayN, placeId, placeDe, known, mem, free, briefEn: day?.talk?.briefEn, goalCs: day?.talk?.goalCs,
  });
  const history = [
    { role: 'user', content: tutor.START_TURN },
    { role: 'assistant', content: tutor.openingReply(opening) },
  ];

  let state = /** @type {TalkState} */ ('idle');
  let step = 0;                   // every new action gets a number: older continuations give up
  let busy = false;               // a reply is being made (and is not in the history yet)
  let ctl = null;                 // aborts the listening or the request in progress
  let spec = null;                // the reply prepared while she may still speak on
  let userTurns = 0;
  let failures = 0;
  let finished = false;
  let hint = { de: line(opening?.hd), cs: line(opening?.hc), pron: line(opening?.hp) };
  let hintShown = false;
  let lastParts = [{ lang: 'de', text: line(opening?.de) }].filter((p) => p.text);
  let said = 0;                   // sentences of the reply being made
  let marks = {};                 // milestones of the turn in progress (ms on `now`'s clock)
  let answered = {};              // ... and of the last turn Josefina answered

  const key = () => { const k = store.get('key', ''); return typeof k === 'string' ? k : ''; };
  const model = () => store.get('model', tutor.DEFAULT_MODEL) || tutor.DEFAULT_MODEL;
  const autoSpeak = () => store.get('auto', true) === true;
  const handsFree = () => store.get('hands', true) === true;
  const slowPref = () => store.get('slow', false) === true;      // „Pomalá výslovnost“
  const canListen = () => { try { const c = audio.caps(); return Boolean(c.sttNatural || c.sttBuiltin); } catch { return false; } };

  function setState(next, extra = {}) {
    if (state === 'ended') return;
    state = next;
    emit('state', { state: next, ...extra });
  }

  function cancel() {
    step += 1;
    if (ctl) { const c = ctl; ctl = null; c.abort(); }
    spec = null;
    return step;
  }

  /* ----- Josefina speaks ----- */

  function sayPiece(piece) {
    const first = said === 0;
    said += 1;
    if (first) { lastParts = []; marks.firstSentence ??= now(); }
    lastParts.push(piece);
    emit('say', { ...piece, first });
    if (!autoSpeak()) return;
    const m = marks;
    audio.enqueue(piece, { slow: slowPref(), onStart: first ? () => { m.firstSound = now(); } : undefined });
    if (first) setState('speaking');
  }

  /** After Josefina finished: the end of the conversation, or her turn again. */
  async function afterSpeech(my, { listen = true } = {}) {
    let whole = true;
    if (autoSpeak()) { try { whole = await audio.flushQueue(); } catch { whole = false; } }
    if (my !== step || state === 'ended') return;
    if (finished) { setState('ended'); emit('done', {}); return; }
    if (whole && listen && handsFree() && canListen()) listenTurn('auto', my, { byItself: true });
    else setState('idle');
  }

  /* ----- Josefina answers ----- */

  function ask(turn, signal, onSay) {
    return tutor.reply({ key: key(), model: model(), system, history, user: tutor.buildUserTurn(turn), signal, onSay });
  }

  function commit(turn, result) {
    history.push({ role: 'user', content: tutor.buildUserTurn(turn) }, { role: 'assistant', content: result.text });
    failures = 0;
    const spoken = line(turn.heardDe || turn.typed || turn.heardCs);
    if (spoken) userTurns += 1;
    let saved = false;
    if (spoken && isCorrection(spoken, result.fix)) {
      try {
        const entry = mistakesApi(store).add({ was: spoken, now: result.fix, why: result.why ?? '' });
        srsAdd(srs, `m:${entry.at}`, today());        // her own sentence comes back in review
        saveSrs();
        saved = true;
      } catch { /* storage is optional */ }
    }
    if (result.remember && remember(mem, result.remember, today())) { try { saveMem(); } catch { /* storage is optional */ } }
    hint = { de: line(result.hint?.de), cs: line(result.hint?.cs), pron: '' };
    hintShown = false;
    finished = result.done === true || userTurns >= maxTurns;
    emit('card', {
      said: spoken,
      de: result.say.filter((p) => p.lang === 'de').map((p) => p.text).join(' '),
      cs: result.cs ?? '',
      praise: result.praise ?? '',
      fix: saved ? result.fix : '',
      why: saved ? result.why ?? '' : '',
      saved,
    });
  }

  function fail(err, turn) {
    if (err?.code === 'cancelled') { setState('idle'); return; }
    failures += 1;
    if (canScript && failures >= MAX_FAILURES) { end({ quiet: true }); emit('script', {}); return; }
    emit('error', { textCs: tutor.errorCs(err), said: line(turn.typed || turn.heardDe || turn.heardCs), type: true });
    setState('idle');
  }

  /**
   * One turn of hers → Josefina's reply. `prepared` is the reply started while she was still
   * silent (its sentences so far are in `prepared.pieces`).
   */
  async function answer(heardTurn, my, prepared = null) {
    // a prepared reply answers exactly the turn it was asked with: that one goes into the history
    const turn = prepared?.turn ? { ...prepared.turn, ...(heardTurn.lang === 'cs' && !prepared.turn.heardDe ? { lang: 'cs' } : {}) } : heardTurn;
    busy = true;
    said = 0;
    marks.heard = now();
    answered = marks;
    const text = line(turn.heardDe || turn.heardCs || turn.typed);
    if (text) emit('heard', { text, lang: turn.typed ? null : turn.lang ?? null, typed: Boolean(turn.typed) });
    setState('thinking');
    ctl = prepared ? prepared.ctl : new AbortController();
    try {
      let result;
      if (prepared) {
        prepared.adopted = true;
        for (const piece of prepared.pieces) sayPiece(piece);
        result = await prepared.done;
      } else {
        result = await ask(turn, ctl.signal, (piece) => { if (my === step) sayPiece(piece); });
      }
      if (my !== step) return;
      marks.replyDone = now();
      busy = false;
      commit(turn, result);
      afterSpeech(my);
    } catch (err) {
      if (my !== step) return;
      busy = false;
      try { audio.stop(); } catch { /* nothing was speaking */ }
      fail(err, turn);
    }
  }

  /* ----- she speaks ----- */

  /** The reply is prepared from what was heard so far; thrown away when she speaks on. */
  function prepare(heardPromise, signal, my) {
    const own = new AbortController();
    const stop = () => own.abort();
    if (signal.aborted) stop(); else signal.addEventListener('abort', stop, { once: true });
    const p = { ctl: own, pieces: [], adopted: false, turn: null, done: null };
    p.done = Promise.resolve(heardPromise).then((heard) => {
      if (own.signal.aborted || my !== step) throw Object.assign(new Error('cancelled'), { code: 'cancelled' });
      p.turn = { heardDe: heard.de, heardCs: heard.cs, lang: heard.lang };
      if (!line(heard.de) && !line(heard.cs)) return null;
      marks.earlyHeard = now();
      return ask(p.turn, own.signal, (piece) => {
        if (own.signal.aborted || my !== step) return;
        p.pieces.push(piece);
        marks.firstSentence ??= now();
        if (p.adopted) sayPiece(piece);
        else if (autoSpeak()) { try { audio.prefetch([piece]); } catch { /* speech is optional */ } }
      });
    });
    p.done.catch(() => {});
    spec = p;
    delete marks.earlyHeard;
    delete marks.firstSentence;
    marks.early = now();
  }

  /** byItself: listening that started without her tap; when it cannot start, nothing is said about it. */
  async function listenTurn(mode, my, { byItself = false } = {}) {
    if (!canListen()) { emit('error', { textCs: NOTE_CS.unavailable, said: '', type: true }); setState('idle'); return; }
    marks = { listen: now() };
    ctl = new AbortController();
    const mine = ctl;
    spec = null;
    setState('listening', { mode });
    let res;
    try {
      res = await audio.listen({
        mode,
        contextHint: contextFor({ topic, lastDe: lastParts.filter((p) => p.lang === 'de').map((p) => p.text).at(-1), hadCzech: lastParts.some((p) => p.lang === 'cs'), hintShown, mode }),
        signal: mine.signal,
        onState: (s) => {
          if (my !== step) return;
          if (s === 'hearing') setState('listening', { mode, hearing: true });
          else if (s === 'early') setState('early', { mode });
          else if (s === 'working') setState('thinking');
        },
        onEarly: (heardPromise, signal) => { if (my === step && key()) prepare(heardPromise, signal, my); },
      });
    } catch (err) {
      if (my !== step) return;
      if (!byItself) emit('error', { textCs: NOTE_CS[err?.code] ?? NOTE_CS.no_mic, said: '', type: true });
      setState('idle');
      return;
    }
    if (my !== step) return;
    marks.turnEnd = now();
    const prepared = spec;
    spec = null;
    const usable = res.early === true && prepared && !prepared.ctl.signal.aborted;
    if (prepared && !usable) prepared.ctl.abort();
    if (res.reason === 'aborted' || res.reason === 'hidden' || res.reason === 'idle') { setState('idle'); return; }
    if (res.reason === 'nothing' || res.reason === 'stt_failed' || (!line(res.de) && !line(res.cs))) {
      if (prepared) prepared.ctl.abort();
      emit('error', { textCs: res.reason === 'stt_failed' ? NOTE_CS.stt_failed : NOTE_CS.nothing, said: '', type: true });
      setState('idle');
      return;
    }
    const turn = mode === 'cs' ? { heardCs: res.cs || res.de, lang: 'cs' } : { heardDe: res.de, heardCs: res.cs, lang: res.lang };
    answer(turn, my, usable ? prepared : null);
  }

  /* ----- the buttons ----- */

  function start() {
    if (state === 'ended') return;
    const my = cancel();
    try { tutor.prewarm({ key: key(), model: model(), system }); } catch { /* only a head start */ }
    emit('say', { lang: 'de', text: lastParts[0]?.text ?? '', first: true, opening: true });
    if (autoSpeak() && lastParts.length) {
      setState('speaking');
      for (const p of lastParts) audio.enqueue(p, { slow: slowPref() });
      afterSpeech(my, { listen: false });   // her first turn starts with a tap (the microphone asks for permission there)
    } else setState('idle');
  }

  /** The big button: start speaking, or „Hotovo“ while she is being listened to. */
  function micTap() {
    if (state === 'ended' || finished) return;
    if (state === 'listening' || state === 'early') { audio.finishNow(); return; }
    if (busy) return;
    const my = cancel();
    try { audio.stop(); } catch { /* nothing was speaking */ }
    listenTurn('auto', my);
  }

  function done() {
    if (state === 'listening' || state === 'early') audio.finishNow();
  }

  /** „Zeptat se česky“: one question in Czech. */
  function askCzech() {
    if (state === 'ended' || finished || busy) return;
    const my = cancel();
    try { audio.stop(); } catch { /* nothing was speaking */ }
    listenTurn('cs', my);
  }

  /** „Nevím, poraď“: first the hint that is already here; a second tap asks Josefina herself. */
  function help() {
    if (state === 'ended' || finished || busy) return;
    if (!hintShown && hint.de) {
      hintShown = true;
      emit('hint', { ...hint });
      return;
    }
    if (!key()) { emit('hint', hint.de ? { ...hint } : { noteCs: NOTE_CS.no_hint }); return; }
    const my = cancel();
    try { audio.stop(); } catch { /* nothing was speaking */ }
    marks = { turnEnd: now() };
    answer({ help: true }, my);
  }

  /** @returns {boolean} false when it could not be taken now (keep her text) */
  function typed(text) {
    const t = line(text);
    if (!t || state === 'ended' || finished || busy) return false;
    const my = cancel();
    try { audio.stop(); } catch { /* nothing was speaking */ }
    marks = { turnEnd: now() };
    answer({ typed: t }, my);
    return true;
  }

  /** Something is said outside the conversation; the microphone does not listen meanwhile. Then it is her turn again. */
  function aside(parts, slow) {
    if (state === 'ended' || busy || !parts.length) return;
    const wasListening = state === 'listening' || state === 'early';
    const my = cancel();
    setState('speaking');
    Promise.resolve(audio.speak(parts, { slow: slow || slowPref() })).catch(() => false).then((whole) => {
      if (my !== step || state === 'ended') return;
      if (finished) { setState('idle'); return; }
      if (whole && (wasListening || handsFree()) && canListen()) listenTurn('auto', my, { byItself: true });
      else setState('idle');
    });
  }

  /** Josefina's last line once more (from the cache); slowly when asked. */
  function repeat({ slow = false } = {}) {
    aside(lastParts, slow);
  }

  /** A German sentence from the screen (the hint, the corrected sentence) read aloud. */
  function say(text, { slow = false } = {}) {
    const t = line(text);
    if (t) aside([{ lang: 'de', text: t }], slow);
  }

  function end({ quiet = false } = {}) {
    if (state === 'ended') return;
    cancel();
    busy = false;
    try { audio.stop(); } catch { /* nothing was speaking */ }
    try { audio.closeMic(); } catch { /* not open */ }
    state = 'ended';
    if (!quiet) emit('state', { state: 'ended' });
  }

  return {
    start, micTap, done, askCzech, help, typed, repeat, say, end: () => end(),
    on(event, handler) {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event).add(handler);
      return () => handlers.get(event)?.delete(handler);
    },
    get state() { return state; },
    /** True while a reply is being made: the buttons wait. */
    get busy() { return busy; },
    /**
     * Milestones of the last turn in milliseconds, nothing personal: `prepared` = the reply was
     * started before her turn was over; `heard` / `firstSentence` / `firstSound` / `reply` are
     * counted from the moment her turn ended (negative = it was ready before that).
     */
    timings() {
      const marks = answered;
      const from = marks.turnEnd;
      const rel = (t) => (Number.isFinite(t) && Number.isFinite(from) ? Math.round(t - from) : null);
      return {
        prepared: Number.isFinite(marks.early),
        heard: rel(marks.earlyHeard ?? marks.heard),
        firstSentence: rel(marks.firstSentence),
        firstSound: rel(marks.firstSound),
        reply: rel(marks.replyDone),
      };
    },
  };
}
