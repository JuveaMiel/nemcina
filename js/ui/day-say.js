// „Řekni to nahlas“: she records herself, the recording is kept for the diary, and she hears
// Josefina and herself side by side. Honest feedback only: with an OpenAI key the recording is
// transcribed and she is told which words the recogniser understood (pron.js); without a key
// she judges by ear. Never a score. Nothing here blocks: every state has a way on.
//
// One microphone stream only: her recorder. With a key the finished recording goes to
// voice.transcribe(); a small loudness meter on the same stream ends the recording after a
// pause, or quietly when nothing was said at all, as the listening code does. When she taps
// „Hotovo“ herself she is believed: the recording is always transcribed.
//
// Honesty rule: the sentence she is meant to say is NEVER given to the recogniser. The
// transcription is asked for with an empty context, so the prompt carries no topic, no last
// sentence and nothing of what is expected.

import { h } from './dom.js';
import { idb } from '../core/store.js';
import { compareHeard, feedbackCs } from '../core/pron.js';
import { hasVoice, sayDe, primary, linkBtn, ico } from './day-shell.js';

const MAX_MS = 20000;      // a recording never runs longer than this
const MIN_BYTES = 1500;    // less than this is a tap, not a sentence

const NO_SCORE_CS = 'Poslechni si sebe a Josefinu. Co slyšíš jinak?';

/**
 * @param {any} app
 * @param {{ sid?: string, de: string, doneLabel?: string, onDone: (said: boolean) => void,
 *           alt: { label: string, said: boolean } }} o
 *        sid: sentence id the recording is stored under (not stored when missing);
 *        alt: the quiet way on that is always there („Přeskočit“, „Řekla jsem to“)
 * @returns {{ el: HTMLElement, destroy: () => void }}
 */
export function sayBox(app, { sid, de, doneLabel = 'Dál', onDone, alt }) {
  const caps = app.voice.caps();
  let canRec = caps.canRecord;
  const useStt = caps.sttNatural && caps.online;

  let state = 'idle';            // idle | starting | rec | working | done
  let note = '';
  let stream = null, rec = null, chunks = [], meter = null;
  let heard = '', sttFailed = false, sawSpeech = false, listened = false;
  let myUrl = null, player = null, maxTimer = 0, alive = true, result = null;

  const status = h('p', { class: 'say-status', role: 'status' });
  const words = h('p', { class: 'say-words' });
  const pair = h('div', { class: 'say-pair' });
  const main = h('div', { class: 'say-main' });
  const links = h('div', { class: 'd-links' });
  const el = h('div', { class: 'say' }, status, words, pair, main, links);

  const finish = (said) => { destroy(); onDone(said); };

  function draw() {
    if (!alive) return;
    el.dataset.state = state;
    status.textContent = note;
    words.replaceChildren();
    pair.replaceChildren();
    links.replaceChildren();
    const josefina = hasVoice(app)
      ? h('button', { type: 'button', class: 'pill', onclick: () => { stopPlayer(); sayDe(app, de); } }, ico('play', 'amber'), 'Josefina')
      : null;

    if (state === 'done') {
      if (result && heard.trim()) {
        // exactly what the recogniser wrote, nothing added
        words.append(h('span', { class: 'say-label', text: 'Slyšela jsem: ' }), h('span', { lang: 'de', text: `„${heard.trim()}“` }));
      }
      pair.append(josefina, h('button', { type: 'button', class: 'pill', onclick: playMine }, ico('play', 'amber'), 'Já'));
      main.replaceChildren(primary(doneLabel, () => finish(true)));
      links.append(linkBtn('Zkusit znovu', start));
      return;
    }
    if (josefina && state === 'idle') pair.append(josefina);
    if (state === 'rec') {
      main.replaceChildren(primary('Hotovo', () => { sawSpeech = true; stop(); }, { glyph: 'stop', cls: 'is-rec' }));
    } else if (state === 'starting' || state === 'working') {
      const wait = primary(state === 'working' ? 'Chviličku…' : 'Zapínám mikrofon…', () => {});
      wait.disabled = true;
      main.replaceChildren(wait);
    } else if (canRec) {
      main.replaceChildren(primary('Říct nahlas', start, { glyph: 'mic' }));
    } else {
      main.replaceChildren(primary('Řekla jsem to', () => finish(true)));
      if (alt.said) return;     // the primary button already is that way on
    }
    links.append(linkBtn(alt.label, () => finish(alt.said)));
  }

  function stopPlayer() {
    if (player) { try { player.pause(); } catch { /* not playing */ } player = null; }
  }

  function playMine() {
    if (!myUrl) return;
    try { app.voice.stop(); } catch { /* nothing was speaking */ }
    stopPlayer();
    player = new Audio(myUrl);
    player.play().catch(() => {});
  }

  /** Watches the loudness of her stream: a pause after speech ends the recording, and so do nine silent seconds. */
  function watch() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { sawSpeech = true; return; }     // cannot tell: believe her
    try {
      const ctx = new AC();
      const an = ctx.createAnalyser(); an.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      let quiet = 0, loud = 0, waited = 0;
      const tick = setInterval(() => {
        an.getByteTimeDomainData(buf);
        let sum = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
        if (Math.sqrt(sum / buf.length) > 0.025) { loud += 100; quiet = 0; if (loud >= 200) sawSpeech = true; }
        else { quiet += 100; if (!sawSpeech) loud = 0; }
        waited += 100;
        if ((sawSpeech && quiet >= 1600) || (!sawSpeech && waited >= 9000)) stop();
      }, 100);
      meter = { ctx, tick };
    } catch { sawSpeech = true; }
  }

  function release() {
    clearTimeout(maxTimer);
    if (meter) { clearInterval(meter.tick); try { meter.ctx.close(); } catch { /* already closed */ } meter = null; }
    if (stream) { for (const track of stream.getTracks()) track.stop(); stream = null; }
    rec = null;
  }

  /** Stops her own recorder. @returns {Promise<Blob | null>} */
  function stopOwn() {
    const r = rec;
    if (!r || r.state === 'inactive') return Promise.resolve(null);
    return new Promise((resolve) => {
      r.onstop = () => resolve(new Blob(chunks, { type: r.mimeType || 'audio/webm' }));
      try { r.stop(); } catch { resolve(null); }
    });
  }

  async function start() {
    if (state !== 'idle' && state !== 'done') return;
    try { app.voice.stop(); } catch { /* nothing was speaking */ }
    stopPlayer();
    state = 'starting'; note = ''; heard = ''; sttFailed = false; sawSpeech = false; listened = false; result = null;
    draw();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive) { release(); return; }
      chunks = [];
      rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      rec.start();
      if (useStt) watch();
      maxTimer = setTimeout(stop, MAX_MS);
      state = 'rec';
      note = 'Nahrávám. Řekni větu a klepni na Hotovo.';
    } catch {
      release();
      canRec = false;
      state = 'idle';
      note = 'Mikrofon teď není k dispozici. Nevadí: řekni to jen tak nahlas a pokračuj.';
    }
    draw();
  }

  async function stop() {
    if (state !== 'rec') return;
    state = 'working'; note = '';
    draw();
    clearTimeout(maxTimer);
    const blob = await stopOwn();
    release();
    if (!alive) return;
    if (!blob || blob.size < MIN_BYTES || (useStt && !sawSpeech)) {
      state = 'idle';
      note = 'Tentokrát jsem nic neslyšela. Zkus to ještě jednou, nebo klidně pokračuj.';
      draw();
      return;
    }
    if (useStt) {
      // an empty context on purpose (see the top of this file)
      try { heard = await app.voice.transcribe(blob, {}); listened = true; } catch { sttFailed = true; }
      if (!alive) return;
    }
    const said = heard.trim();
    await keep(blob, said);
    if (!alive) return;
    if (myUrl) URL.revokeObjectURL(myUrl);
    myUrl = URL.createObjectURL(blob);
    if (listened && !sttFailed) {
      result = compareHeard(de, said);
      note = feedbackCs(result);
    } else {
      note = NO_SCORE_CS;
    }
    state = 'done';
    draw();
  }

  /** Keeps the recording for the diary: the first one for ever, the last one overwritten. */
  async function keep(blob, said) {
    if (!sid) return;
    try {
      const value = { buf: await blob.arrayBuffer(), type: blob.type || 'audio/webm', at: Date.now() };
      if (said) value.heard = said;
      if (!(await idb.get('rec', `${sid}|first`))) await idb.put('rec', `${sid}|first`, value);
      await idb.put('rec', `${sid}|last`, value);
    } catch { /* storage is full or blocked: she can still listen now */ }
  }

  function destroy() {
    if (!alive) return;
    alive = false;
    clearTimeout(maxTimer);
    stopPlayer();
    if (rec && rec.state !== 'inactive') { try { rec.onstop = null; rec.stop(); } catch { /* already stopped */ } }
    release();
    if (myUrl) { URL.revokeObjectURL(myUrl); myUrl = null; }
  }

  draw();
  return { el, destroy };
}
