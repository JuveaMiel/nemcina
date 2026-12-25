// Step 3, the conversation, and the free call („Zavolat Josefině“).
//
// With a Claude key and network it is a live conversation (js/core/talk.js): Josefina's still on
// top, her line in German and Czech as it arrives, one big microphone button, and below it
// „Zeptat se česky“, „Napsat“ and „Nevím, poraď“; under her line „Zopakuj“ and „Pomalu“.
// She may take as long as she likes before she speaks. Praise comes first, then at most one
// correction, which is also saved to "nem.mistakes" in the live shape. Without a key or network,
// or after two failed attempts, the same screen plays the day's scripted conversation. Never a
// dead end.

import { h, vazby } from './dom.js';
import { mulberry32, seedFrom, shuffled } from '../core/rng.js';
import { createTalk, MAX_TURNS } from '../core/talk.js';
import { knownForTalk, storyPoint } from './day-logic.js';
import { createShell, audioRow, autoSay, hasVoice, pronLine, pronSpan, whisper, primary, linkBtn, quoted, ico } from './day-shell.js';

const STATUS_CS = {
  listening: 'Poslouchám. Nespěchej, počkám na tebe.',
  listeningCs: 'Poslouchám. Zeptej se česky.',
  hearing: 'Slyším tě…',
  thinking: 'Josefina přemýšlí…',
};

/**
 * One conversation in the shell's script and turn areas.
 * @param {any} env { app, shell, fill }
 * @param {{ live: boolean, talk?: { day?: object | null, free?: boolean, chapterN?: number, dayN?: number, placeId?: string, placeDe?: string, known?: { de: string, cs: string }[] },
 *           opening: { de: string, cs: string, pron?: string, hd?: string, hc?: string, hp?: string },
 *           script?: object[] | null, scriptStart?: number, onScriptPos?: (pos: number) => void,
 *           topic?: string, winCs: string, endLabel: string, onEnd: () => void, seed?: string,
 *           maxTurns?: number }} o
 *        talk: what Josefina needs for a live conversation (see createTalk); script: the day's
 *        `talk.offline` (null for the free call); topic: a short German name of the situation
 *        for the recogniser
 * @returns {() => void} cleanup
 */
export function conversation(env, o) {
  const { app, shell } = env;
  const fill = env.fill ?? ((text) => String(text ?? ''));
  const { store } = app;
  const showCs = store.get('showcs', true) !== false;

  let alive = true;
  let mode = o.live ? 'live' : 'script';
  let ended = false;
  let timer = 0;
  let talk = null;

  /* ----- what Josefina says ----- */
  const deEl = h('p', { class: 'd-de', lang: 'de' });
  const asideEl = h('p', { class: 'd-cs t-aside', hidden: true });
  const csEl = h('p', { class: 'd-cs' });
  const pronBox = h('div');
  const audioBox = h('div');
  const modeEl = h('p', { class: 'd-quiet t-mode', text: 'Dnes podle scénáře.', hidden: true });
  const statusEl = h('p', { class: 'status t-status', role: 'status' });
  const fbBox = h('div', { class: 't-fb' });
  const hintBox = h('div', { class: 't-hint' });
  const winBox = h('div', { class: 't-win' });
  const lineBox = h('div', { class: 't-line' }, asideEl, deEl, csEl, pronBox, audioBox);
  shell.setScript(h('p', { class: 'd-speaker', text: 'Josefina' }), lineBox, modeEl, statusEl, fbBox, hintBox, winBox);

  const fadeIn = () => {
    lineBox.classList.remove('d-in');
    void lineBox.offsetWidth;          // restart the soft fade for the new line
    lineBox.classList.add('d-in');
  };

  /** „Zopakuj“ and „Pomalu“ for Josefina's line: in a live conversation through talk.js (no new request). */
  function repeatRow(de) {
    if (!de || !hasVoice(app)) return null;
    if (mode !== 'live' || !talk) return audioRow(app, de, { first: 'Zopakuj' });
    return h('div', { class: 'd-audio' },
      h('button', { type: 'button', class: 'pill', onclick: () => talk.repeat() }, ico('play', 'amber'), 'Zopakuj'),
      h('button', { type: 'button', class: 'pill', onclick: () => talk.repeat({ slow: true }) }, ico('slow'), 'Pomalu'));
  }

  function setLine(line) {
    deEl.textContent = quoted(line.de);
    deEl.hidden = false;
    asideEl.hidden = true;
    csEl.textContent = line.cs ?? '';
    csEl.hidden = !line.cs || (mode === 'live' && !showCs);
    pronBox.replaceChildren(...[pronLine(line.pron)].filter(Boolean));
    audioBox.replaceChildren(...[repeatRow(line.de)].filter(Boolean));
    fadeIn();
  }

  const note = (ok, text) => h('p', { class: 'd-note' + (ok ? ' is-ok' : '') }, ok ? ico('tick') : null, h('span', { text: vazby(text) }));

  function win() {
    ended = true;
    statusEl.textContent = '';
    hintBox.replaceChildren();
    shell.el.classList.remove('is-listening', 'is-choosing', 'is-tight', 'has-more');
    if (o.winCs) winBox.replaceChildren(h('p', { class: 'd-narr is-win', text: o.winCs }));
    shell.setTurn(primary(o.endLabel, o.onEnd));
    requestAnimationFrame(() => { if (alive) winBox.scrollIntoView({ block: 'nearest' }); });
  }

  /* ----- live ----- */
  let state = 'idle', hearing = false, listenMode = 'auto', showType = false, noteCs = '';
  let lineDe = [], lineCs = [];
  const canListen = () => { const c = app.voice.caps(); return Boolean(c.sttNatural || c.sttBuiltin); };

  const input = h('input', {
    class: 'input', type: 'text', lang: 'de', placeholder: 'Napiš odpověď německy…', 'aria-label': 'Tvoje odpověď',
    autocomplete: 'off', autocapitalize: 'sentences', spellcheck: 'false', enterkeyhint: 'send',
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } });
  const partial = h('p', { class: 't-partial', role: 'status' });

  function statusText() {
    if (state === 'listening' || state === 'early') return hearing || state === 'early' ? STATUS_CS.hearing : listenMode === 'cs' ? STATUS_CS.listeningCs : STATUS_CS.listening;
    if (state === 'thinking') return STATUS_CS.thinking;
    return state === 'idle' ? noteCs : '';
  }

  function drawLiveTurn() {
    if (!alive || ended || mode !== 'live') return;
    const listening = state === 'listening' || state === 'early';
    const thinking = state === 'thinking' || Boolean(talk?.busy);   // while the reply is being made the buttons wait
    const mic = canListen();
    partial.textContent = statusText();
    shell.el.classList.toggle('is-listening', listening);
    const micBtn = mic
      ? primary(state === 'thinking' ? 'Josefina přemýšlí…' : thinking ? 'Josefina mluví…' : listening ? 'Hotovo' : 'Mluvit', () => { noteCs = ''; talk.micTap(); },
        { glyph: listening ? 'stop' : 'mic', cls: listening ? 'is-rec' : '' })
      : null;
    if (micBtn) { micBtn.disabled = thinking; micBtn.setAttribute('aria-pressed', String(listening)); }
    const sendBtn = h('button', { type: 'button', class: 'btn-quiet amber', onclick: () => send() }, 'Odeslat');
    sendBtn.disabled = thinking;
    const typed = h('div', { class: 'with-btn t-typed', hidden: !(showType || !mic) }, input, sendBtn);
    const tools = h('div', { class: 't-tools' + (mic ? ' is-three' : '') },
      mic ? h('button', { type: 'button', class: 'btn-quiet', 'aria-pressed': String(listening && listenMode === 'cs'), onclick: () => { noteCs = ''; talk.askCzech(); } }, ico('ask'), h('span', { text: 'Zeptat se česky' })) : null,
      mic ? h('button', { type: 'button', class: 'btn-quiet', 'aria-pressed': String(showType), onclick: toggleType }, ico('keys'), h('span', { text: 'Napsat' })) : null,
      h('button', { type: 'button', class: 'btn-quiet', onclick: () => talk.help() }, ico('bulb'), h('span', { text: 'Nevím, poraď' })));
    for (const b of tools.children) b.disabled = thinking;
    const active = document.activeElement === input;
    shell.setTurn(partial, typed, micBtn, tools);
    if (active && !typed.hidden) input.focus();
  }

  function toggleType() {
    showType = !showType;
    drawLiveTurn();
    if (showType) input.focus();
  }

  function send() {
    const text = input.value.trim();
    if (!text || !talk.typed(text)) return;       // not taken now: her words stay in the field
    noteCs = '';
    input.value = '';
  }

  function drawHint(e) {
    if (e.noteCs || !e.de) { hintBox.replaceChildren(h('p', { class: 'd-quiet', text: e.noteCs || '' })); return; }
    hintBox.replaceChildren(
      h('p', { class: 't-label', text: 'Můžeš říct' }),
      h('p', { class: 't-hint-de', lang: 'de', text: quoted(e.de) }),
      pronLine(e.pron),
      e.cs ? h('p', { class: 'd-cs', text: e.cs }) : null,
      hasVoice(app) ? h('button', { type: 'button', class: 'pill', onclick: () => talk.say(e.de) }, ico('play', 'amber'), 'Přehrát') : null);
    hintBox.scrollIntoView({ block: 'nearest' });
  }

  const saidLine = (said) => h('p', { class: 't-said' }, h('span', { class: 't-label', text: 'Řekla jsi ' }), h('span', { text: quoted(said) }));

  function drawFeedback(card) {
    const parts = [];
    if (card.said) parts.push(saidLine(card.said));
    if (card.praise) parts.push(note(true, card.praise));          // praise first
    if (card.fix) {                                                 // then at most one correction
      parts.push(h('div', { class: 't-fix' },
        h('p', { class: 't-label', text: 'Lépe takto' }),
        h('p', { class: 't-fix-de', lang: 'de', text: quoted(card.fix) }),
        card.why ? h('p', { class: 'd-cs', text: card.why }) : null,
        hasVoice(app) ? h('button', { type: 'button', class: 'pill', onclick: () => talk.say(card.fix) }, ico('play', 'amber'), 'Přehrát') : null));
    }
    fbBox.replaceChildren(...parts);
  }

  /** Josefina's reply arrives sentence by sentence: German as her line, a Czech aside above it. */
  function onSay(e) {
    if (e.opening) return;                    // her first line is already on the screen
    if (e.first) {
      lineDe = []; lineCs = [];
      csEl.hidden = true;
      pronBox.replaceChildren();
      hintBox.replaceChildren();
      shell.el.scrollTop = 0;                 // her eyes go to what Josefina says now
      fadeIn();
    }
    (e.lang === 'cs' ? lineCs : lineDe).push(e.text);
    deEl.textContent = lineDe.length ? quoted(lineDe.join(' ')) : '';
    deEl.hidden = !lineDe.length;
    asideEl.textContent = lineCs.join(' ');
    asideEl.hidden = !lineCs.length;
    audioBox.replaceChildren(...[repeatRow(lineDe.join(' ') || lineCs.join(' '))].filter(Boolean));
  }

  function startLive() {
    mode = 'live';
    talk = createTalk({
      world: app.world, ...(o.talk ?? {}), opening: o.opening, topic: o.topic, maxTurns: o.maxTurns ?? MAX_TURNS,
      canScript: Boolean(o.script), mem: app.mem, srs: app.srs,
      deps: { today: app.today, saveSrs: app.saveSrs, saveMem: () => store.set('lin.mem', app.mem) },
    });
    talk.on('state', (e) => {
      state = e.state; hearing = Boolean(e.hearing); listenMode = e.mode ?? listenMode;
      if (e.state === 'listening' && !e.hearing) noteCs = '';
      drawLiveTurn();
    });
    talk.on('say', onSay);
    talk.on('heard', (e) => { noteCs = ''; fbBox.replaceChildren(saidLine(e.text)); });
    talk.on('card', (card) => {
      csEl.textContent = card.cs ?? '';
      csEl.hidden = !card.cs || !showCs;
      drawFeedback(card);
      drawLiveTurn();                        // the reply is complete: the buttons are hers again
    });
    talk.on('hint', drawHint);
    talk.on('error', (e) => {
      noteCs = e.textCs;
      if (e.said && !input.value) input.value = e.said;      // her words are kept: one tap sends them again
      if (e.type) showType = true;
      drawLiveTurn();
    });
    talk.on('done', () => { if (alive) win(); });
    talk.on('script', () => { if (alive) startScript(0); });
    setLine({ ...o.opening });
    drawLiveTurn();
    talk.start();
  }

  function stopLive() {
    if (talk) { const t = talk; talk = null; t.end(); }
    shell.el.classList.remove('is-listening');
  }

  /* ----- scripted ----- */
  let scriptPos = 0;

  function startScript(pos) {
    stopLive();
    mode = 'script';
    modeEl.hidden = false;
    statusEl.textContent = '';
    fbBox.replaceChildren();
    hintBox.replaceChildren();
    scriptPos = Number.isInteger(pos) && pos > 0 ? pos : 0;
    showScript();
  }

  function showScript() {
    if (!alive) return;
    const list = o.script ?? [];
    if (scriptPos >= list.length) { win(); return; }
    if (o.onScriptPos) o.onScriptPos(scriptPos);
    const entry = list[scriptPos];
    if (entry.who === 'ty') { showOptions(entry, scriptPos); return; }
    const de = fill(entry.de, 'de');
    shell.el.classList.remove('is-choosing', 'is-tight', 'has-more');
    shell.el.scrollTop = 0;                     // a new line: her eyes go back to what Josefina says
    setLine({ de, cs: fill(entry.cs, 'cs'), pron: fill(entry.pron, 'pron') });
    autoSay(app, de);
    const reply = list[scriptPos + 1];
    if (reply?.who === 'ty') showOptions(reply, scriptPos + 1);
    else shell.setTurn(primary('Dál', () => { scriptPos += 1; showScript(); }));
  }

  /**
   * While she chooses: does the last answer still reach below the screen? (the soft fade with
   * the arrow, css/day.css). Measured on the answer itself, so even a few hidden pixels count.
   */
  const moreBelow = () => {
    const el = shell.el;
    const last = el.querySelector('.d-turn .choice:last-child');
    const below = last ? last.getBoundingClientRect().bottom - el.getBoundingClientRect().bottom : 0;
    el.classList.toggle('has-more', alive && el.classList.contains('is-choosing') && below > 1);
  };
  /**
   * The answers and Josefina's line do not fit on one screen: first the spacing steps closer
   * (.is-tight), which is often all it takes; only then the arrow.
   */
  const fit = () => {
    const el = shell.el;
    if (!alive || !el.classList.contains('is-choosing')) return;
    el.classList.remove('is-tight');
    if (el.scrollHeight - el.clientHeight > 1) el.classList.add('is-tight');
    moreBelow();
  };
  shell.el.addEventListener('scroll', moreBelow, { passive: true });

  /**
   * Her turn in the script: pick the fitting answer; a wrong pick only explains itself. The
   * explanation stands right above the answers (in her turn, where her eyes and thumb are):
   * under Josefina's line it would lie hidden behind the answers on a small phone.
   * Three answers with their reading and translation take more than half of a small phone, so
   * while she chooses (.is-choosing, css/day.css) Josefina's line steps back and the answers
   * stand in the page instead of over it: nothing of the line is ever hidden behind them. When
   * the last answers run below the screen, a soft fade with a small arrow says so (.has-more)
   * until she has scrolled down to them.
   */
  function showOptions(entry, at) {
    shell.el.classList.add('is-choosing');
    const options = shuffled(entry.options ?? [], mulberry32(seedFrom(`${o.seed ?? 'talk'}|${at}`)));
    const cards = h('div', { class: 'choices' });
    const lead = h('div', { class: 't-lead', role: 'status' }, whisper('Teď ty. Vyber, co odpovíš.'));
    let done = false;
    for (const option of options) {
      const card = h('button', { type: 'button', class: 'choice' },
        h('span', { class: 'ger', lang: 'de', text: quoted(fill(option.de, 'de')) }),
        pronSpan(fill(option.pron, 'pron')),
        h('span', { class: 'gloss', text: fill(option.cs, 'cs') }));
      card.addEventListener('click', () => {
        if (done) return;
        if (option.ok) {
          done = true;
          card.classList.add('is-right');
          timer = setTimeout(() => { scriptPos = at + 1; showScript(); }, 520);
        } else {
          card.classList.add('is-off');
          card.disabled = true;
          lead.replaceChildren(note(false, option.whyCs || 'Zkus tu druhou, hodí se sem líp.'));
          fit();
        }
      });
      cards.append(card);
    }
    fbBox.replaceChildren();
    shell.setTurn(lead, cards);
    fit();
    requestAnimationFrame(fit);
    document.fonts?.ready?.then(fit);
  }

  if (mode === 'live') startLive(); else startScript(o.scriptStart ?? 0);

  return () => {
    alive = false;
    clearTimeout(timer);
    shell.el.removeEventListener('scroll', moreBelow);
    shell.el.classList.remove('is-choosing', 'is-tight', 'has-more');
    stopLive();
  };
}

/**
 * Step 3 of the day: the task first, then the conversation.
 * @param {any} env { app, shell, day, chapter, fill, mark(pos) }
 * @param {number} pos 0: the task; n ≥ 1: the conversation (scripted: at line n − 1)
 * @param {() => void} next
 * @returns {() => void} cleanup
 */
export function talkStep(env, pos, next) {
  const { app, shell, day, chapter, fill } = env;
  const talk = day.talk ?? {};
  const offline = Array.isArray(talk.offline) ? talk.offline : [];
  let stop = null;

  shell.setFrame('tall');
  shell.setStill('josefina');

  function intro() {
    env.mark(0);
    shell.setScript(
      h('p', { class: 'eyebrow d-eyebrow', text: 'Rozhovor' }),
      talk.setupCs ? h('p', { class: 'd-narr', text: fill(talk.setupCs, 'cs') }) : null,
      h('div', { class: 'card d-goal' },
        h('p', { class: 't-label', text: 'Tvůj úkol' }),
        h('p', { text: fill(talk.goalCs, 'cs') })));
    shell.setTurn(primary('Začít rozhovor', () => start(0), { glyph: 'phone' }));
    // Josefina's first line is ready by the time she taps
    try { const c = app.voice.caps(); if (c.claude && c.online && app.store.get('auto', true) === true) app.voice.prefetch([{ text: fill(talk.openDe, 'de'), lang: 'de' }]); } catch { /* only a head start */ }
  }

  function start(scriptPos) {
    const caps = app.voice.caps();
    const live = caps.claude && caps.online;
    if (!live && !offline.length) { next(); return; }
    const firstReply = offline.find((e) => e.who === 'ty')?.options?.find((x) => x.ok);
    env.mark(1 + (live ? 0 : scriptPos));
    stop = conversation(env, {
      live,
      talk: { day, ...storyPoint(app.chapters, app.progress, day), known: knownForTalk(app.chapters, app.progress, day) },
      opening: {
        de: fill(talk.openDe, 'de'), cs: fill(talk.openCs, 'cs'), pron: fill(talk.openPron, 'pron'),
        hd: firstReply ? fill(firstReply.de, 'de') : '', hc: firstReply ? fill(firstReply.cs, 'cs') : '',
        hp: firstReply ? fill(firstReply.pron, 'pron') : '',
      },
      script: offline.length ? offline : null,
      scriptStart: scriptPos,
      onScriptPos: (p) => env.mark(1 + p),
      topic: chapter?.titleDe,
      winCs: fill(talk.winCs, 'cs'),
      endLabel: 'Pokračovat',
      onEnd: next,
      seed: day.id,
    });
  }

  if (pos > 0) start(pos - 1); else intro();
  return () => { if (stop) stop(); };
}

/**
 * „Zavolat Josefině“ (#rozhovor): the same conversation without a day.
 * @param {HTMLElement} root
 * @param {any} app
 * @returns {() => void} cleanup
 */
export function freeTalk(root, app) {
  const shell = createShell(root, app, { label: 'Josefina' });
  shell.setFrame('tall');
  shell.setStill('josefina');
  const caps = app.voice.caps();
  let stop = null;

  if (!caps.claude || !caps.online) {
    shell.setScript(
      h('h1', { class: 'h-title d-title', text: 'Zavolat Josefině' }),
      h('p', { class: 'lead d-lead', text: caps.claude
        ? 'Teď nejsi připojená k internetu, a tak se Josefině nedovoláš. Zkus to, až budeš zase online. Dnešní chvilka, opakování i poslech fungují i bez připojení.'
        : 'Na volné povídání potřebuje Josefina klíč. Stačí ho jednou vložit v Nastavení a pak si spolu můžete povídat, o čem budeš chtít. Dnešní chvilka, opakování i poslech fungují i bez něj.' }));
    shell.setTurn(
      caps.claude ? primary('Zpět do městečka', () => app.go('mesto')) : primary('Otevřít Nastavení', () => app.go('nastaveni')),
      caps.claude ? null : h('div', { class: 'd-links' }, linkBtn('Zpět do městečka', () => app.go('mesto'))));
  } else {
    const known = knownForTalk(app.chapters, app.progress, null);
    stop = conversation({ app, shell }, {
      live: true,
      // her real progress: the chapter and day she finished last (Josefina gives nothing later away)
      talk: { free: true, known, ...storyPoint(app.chapters, app.progress, null) },
      opening: { de: 'Hallo! Schön, dich zu hören.', cs: 'Ahoj! To je hezké, že tě slyším.', pron: 'halo šön dich cú hörn', hd: 'Hallo, Josefina!', hc: 'Ahoj, Josefino!', hp: 'halo jozefína' },
      script: null,
      winCs: 'To bylo hezké popovídání. Zavolej zase, kdykoli budeš chtít.',
      endLabel: 'Zpět do městečka',
      onEnd: () => app.go('mesto'),
      maxTurns: Infinity,
    });
  }
  return () => { if (stop) stop(); shell.destroy(); };
}
