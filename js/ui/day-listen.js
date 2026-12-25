// „Jen poslouchám“: the scene she lived last, then sentences she knows, played hands-free.
// Narration in Czech, lines in German; a sentence is German, a pause, Czech, German slowly.
// One big button pauses and continues; the current text is always on screen. Works with the
// phone's own voice too; when the phone has no voice at all, the texts are simply there to read.

import { h, vazby } from './dom.js';
import { buildListen } from '../core/session.js';
import { allDayIds } from '../core/content.js';
import { kulisaDne, portret } from '../data/obrazy.js';
import { createShell, hasVoice, pronLine, primary, linkBtn, quoted, castName, speakerLine, ico } from './day-shell.js';

/**
 * @param {HTMLElement} root
 * @param {any} app
 * @returns {() => void} cleanup
 */
export function listenMode(root, app) {
  const shell = createShell(root, app, { label: 'Jen poslouchám' });
  const order = allDayIds(app.chapters);
  const dayOf = (id) => app.chapters.find((c) => c.daysById[id])?.daysById[id] ?? null;
  const doneIds = order.filter((id) => app.progress.done[id]);
  const lastDay = doneIds.length ? dayOf(doneIds[doneIds.length - 1]) : null;
  const firstDay = order.length ? dayOf(order[0]) : null;
  const sceneDay = lastDay ?? firstDay;
  const memoryDefs = Object.assign({}, ...app.chapters.map((c) => c.memoryByKey));
  const items = buildListen(
    { progress: app.progress, srs: app.srs, sentencesById: app.sentencesById, mem: app.mem, today: app.today() },
    { lastDay, firstDay, memoryDefs });
  const backdrop = sceneDay ? kulisaDne(sceneDay.id) : 'byt';
  const texts = items.filter((it) => it.type !== 'pause');
  const home = () => app.go('mesto');

  shell.setStill(backdrop);

  /** What one item looks like on screen. */
  function view(it) {
    if (it.type === 'narr') {
      return [h('p', { class: 'eyebrow d-eyebrow', text: it.who ? castName(app, it.who) + ' šeptá' : 'Příběh' }), h('p', { class: 'd-narr', text: vazby(it.cs) })];
    }
    if (it.type === 'line') {
      return [speakerLine(app, it.who), h('p', { class: 'd-de', lang: 'de', text: quoted(it.de) }), h('p', { class: 'd-cs', text: it.cs }), pronLine(it.pron)];
    }
    return [h('p', { class: 'eyebrow d-eyebrow', text: 'Věta, kterou znáš' }), h('p', { class: 'd-de', lang: 'de', text: quoted(it.de) }),
      pronLine(app.sentencesById[it.sid]?.pron), h('p', { class: 'd-cs', text: it.cs })];
  }

  if (!texts.length) {
    shell.setFrame('tall');
    shell.setScript(h('p', { class: 'd-narr', text: 'Zatím tu není co poslouchat. Stačí prožít první den a příběh si tu pustíš, kdykoli budeš chtít.' }));
    shell.setTurn(primary('Zpět do městečka', home));
    return () => shell.destroy();
  }

  if (!hasVoice(app)) {
    // no voice of any kind: the same texts, to read in peace
    shell.setFrame('low');
    shell.setScript(
      h('p', { class: 'd-quiet l-novoice', text: 'Tenhle telefon teď nemá žádný hlas, a tak ti příběh aspoň nechávám ke čtení. V klidu, svým tempem.' }),
      h('div', { class: 'l-list' }, texts.map((it) => h('div', { class: 'l-item' }, view(it)))));
    shell.setTurn(primary('Zpět do městečka', home));
    return () => shell.destroy();
  }

  shell.setFrame('tall');
  let i = 0;                 // index into items
  let playing = false;
  let run = 0;               // every start and every halt gets a new number
  let wakers = [];
  let alive = true;

  const hint = h('p', { class: 'd-quiet l-hint', role: 'status' });
  const bar = h('div', { class: 'l-bar', role: 'progressbar', 'aria-label': 'Kde v poslechu jsi', 'aria-valuemin': '0', 'aria-valuemax': String(texts.length) }, h('i'));

  function halt() {
    run += 1;
    const pending = wakers; wakers = [];
    for (const wake of pending) wake();
    try { app.voice.stop(); } catch { /* nothing was speaking */ }
  }

  const wait = (ms) => new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    wakers.push(() => { clearTimeout(t); resolve(); });
  });

  /** Speaks and resolves at the end; a halt resolves it at once (a stopped voice never reports). */
  const speak = (what, opts) => Promise.race([
    Promise.resolve().then(() => app.voice.speak(what, opts)).catch(() => {}),
    new Promise((resolve) => { wakers.push(resolve); }),
  ]);
  // the first time as she has set it („Pomalá výslovnost“), the repeat always slowly
  const slowPref = app.store.get('slow', false) === true;
  const de = (text, slow, who) => speak([{ text, language: 'de', ...(who ? { who } : {}) }], { language: 'de', slow: slow ? true : slowPref });
  const cs = (text) => speak([{ text, language: 'cs' }], { language: 'cs', slow: false });

  /** The next two things to be said are turned into sound while this one plays (no pause between them). */
  function prepareAhead() {
    if (typeof app.voice.prefetch !== 'function') return;
    const next = items.slice(i + 1).filter((x) => x.type !== 'pause').slice(0, 2);
    const parts = next.flatMap((x) => (x.type === 'narr' ? [{ text: x.cs, lang: 'cs' }]
      : x.type === 'line' ? [{ text: x.de, lang: 'de', who: x.who }]
        : [{ text: x.de, lang: 'de' }, { text: x.cs, lang: 'cs' }]));
    try { app.voice.prefetch(parts); } catch { /* only a head start */ }
  }

  async function play(it, my) {
    const off = () => my !== run;
    prepareAhead();
    hint.textContent = '';
    if (it.type === 'pause') {
      if (items[i - 1]?.type === 'sentence') hint.textContent = 'Teď ty: zkus si ji říct nahlas.';
      await wait(it.ms);
    } else if (it.type === 'narr') {
      await cs(it.cs);
      if (!off()) await wait(350);
    } else if (it.type === 'line') {
      await de(it.de, false, it.who);     // each character with his or her own voice
      if (!off()) await wait(450);
    } else {
      await de(it.de, false);
      if (off()) return;
      await wait(900);
      if (off()) return;
      await cs(it.cs);
      if (off()) return;
      await wait(500);
      if (off()) return;
      hint.textContent = 'A ještě jednou pomalu.';
      await de(it.de, true);
    }
  }

  function show() {
    const it = items[i];
    if (!it) return;
    if (it.type !== 'pause') {
      shell.setStill(it.type === 'line' ? (portret(it.who) ?? backdrop) : it.type === 'sentence' ? 'josefina' : backdrop);
      shell.setScript(view(it), hint);
    }
    const at = items.slice(0, i + 1).filter((x) => x.type !== 'pause').length;
    bar.setAttribute('aria-valuenow', String(at));
    bar.firstElementChild.style.width = `${Math.round((at / texts.length) * 100)}%`;
  }

  function drawTurn(started = true) {
    const main = playing
      ? primary('Pozastavit', pause, { glyph: 'pause' })
      : primary(started ? 'Pokračovat' : 'Spustit poslech', resume, { glyph: 'play' });
    shell.setTurn(bar, main, h('div', { class: 't-tools' },
      h('button', { type: 'button', class: 'btn-quiet', onclick: () => step(-1) }, ico('prev'), 'Zpět'),
      h('button', { type: 'button', class: 'btn-quiet', onclick: () => step(1) }, 'Další', ico('next'))));
  }

  async function loop() {
    halt();
    const my = run;
    playing = true;
    drawTurn();
    while (alive && i < items.length) {
      show();
      await play(items[i], my);
      if (my !== run) return;
      i += 1;
    }
    if (!alive) return;
    playing = false;
    hint.textContent = '';
    shell.setStill('josefina');
    shell.setScript(h('p', { class: 'd-narr', text: 'To je pro dnešek všechno. Hezky se s tebou poslouchalo.' }));
    shell.setTurn(primary('Zpět do městečka', home),
      h('div', { class: 'd-links' }, linkBtn('Pustit ještě jednou', () => { i = 0; loop(); })));
  }

  function pause() {
    halt();
    playing = false;
    hint.textContent = 'Pozastaveno. Pokračuj, až budeš chtít.';
    drawTurn();
  }

  function resume() {
    if (i >= items.length) i = 0;
    loop();
  }

  /** To the previous or the next text (pauses are stepped over). */
  function step(dir) {
    let k = i;
    do { k += dir; } while (k >= 0 && k < items.length && items[k].type === 'pause');
    if (k < 0) k = 0;
    if (k >= items.length) return;
    i = k;
    if (playing) loop(); else { halt(); show(); hint.textContent = ''; }
  }

  show();
  hint.textContent = 'Polož telefon, zavři oči a jen poslouchej.';
  drawTurn(false);

  return () => { alive = false; halt(); shell.destroy(); };
}
