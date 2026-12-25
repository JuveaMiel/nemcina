// Cards: the five new sentences, the day's games, review and „Jen 2 minuty“ all play through
// the same player. Kinds (session.js): intro, listen, meaning, build, pick, reply, say, fix.
// A wrong answer gets one kind sentence and the right answer, and the card comes back once at
// the end. No points, no red, no clock.

import { h, vazby } from './dom.js';
import { recordAnswer } from '../core/session.js';
import { readingBook, readingOf } from '../core/cteni.js';
import { builtRight } from './day-logic.js';
import { audioRow, autoSay, hasVoice, sayDe, pronLine, pronSpan, whisper, primary, quoted, speakerLine, ico } from './day-shell.js';
import { sayBox } from './day-say.js';

const RIGHT_CS = 'Ano, přesně tak.';

/**
 * Plays `cards` one after another.
 * @param {any} env { app, shell }
 * @param {object[]} cards cards from session.js (gameCard, buildDay().review, buildQuick().cards)
 * @param {{ start?: number, onPos?: (pos: number) => void, done: () => void,
 *           lastLabel?: string }} o
 *        start: the card to begin with (resume); onPos: called with the position to store;
 *        lastLabel: the button under the last intro card
 * @returns {() => void} cleanup
 */
export function playCards(env, cards, { start = 0, onPos = () => {}, done, lastLabel = 'Dál' }) {
  const { app, shell } = env;
  const base = cards.length;
  const first = Math.min(Math.max(0, start | 0), base);
  const queue = cards.slice(first);
  let i = 0;
  let box = null;
  let alive = true;

  /**
   * German sentence → its reading, for option cards that carry only the German text. A wrong
   * answer that is not one of the sentences (another price, another time) gets its reading put
   * together from the content's own readings (js/core/cteni.js).
   */
  const pronByDe = new Map(Object.values(app.sentencesById ?? {}).map((s) => [s.de, s.pron]));
  let book = null;
  const pronOf = (de) => pronByDe.get(de) || readingOf(book ??= readingBook(app.chapters, app.world), de);
  /**
   * The German answers of a card with their readings. All of them or none: a single answer
   * without „čti:“ among the others would stand out, and so would the right one alone with it.
   */
  const germanOptions = (list) => {
    const read = list.map(pronOf);
    const every = read.every(Boolean);
    return list.map((de, k) => ({ main: quoted(de), pron: every ? read[k] : '', de: true }));
  };

  const closeBox = () => { if (box) { box.destroy(); box = null; } };
  const eyebrow = (text) => h('p', { class: 'eyebrow d-eyebrow', text });
  const again = (card) => (card.again ? whisper('Tuhle si dáme ještě jednou, v klidu.') : null);

  function record(card, ok) {
    const repeat = recordAnswer(app.srs, card, ok, app.today());
    app.saveSrs();
    if (repeat && !card.again) queue.push({ ...card, again: true });
  }

  function forward() {
    if (!alive) return;
    i += 1;
    show();
  }

  function show() {
    closeBox();
    if (i >= queue.length) { onPos(base); done(); return; }
    onPos(Math.min(first + i, base));
    const card = queue[i];
    const view = VIEWS[card.kind];
    if (view) view(card); else forward();
  }

  const note = (ok, text) => h('p', { class: 'd-note' + (ok ? ' is-ok' : ''), role: 'status' }, ok ? ico('tick') : null, h('span', { text: vazby(text) }));
  /** The situation a card puts her in (Czech, italic). */
  const cue = (card) => (card.cueCs ? h('p', { class: 'd-narr is-cue', text: vazby(card.cueCs) }) : null);

  /** The sentence in full: shown with every answer, so right and wrong both end on it. */
  const answerView = (card, label) => [
    eyebrow(label),
    h('p', { class: 'd-de', lang: 'de', text: quoted(card.de) }),
    pronLine(card.pron),
    h('p', { class: 'd-cs', text: card.cs }),
    audioRow(app, card.de),
  ];

  /**
   * Option cards. After her tap the right one stays lit, a wrong pick stays dimmed next to it,
   * the rest make room for the explanation.
   * @param {{ main: string, gloss?: string, pron?: string, de?: boolean }[]} options
   * @param {number} answer index of the right option
   * @param {(ok: boolean, picked: number) => string} explain the sentence shown afterwards
   * @param {(ok: boolean) => void} [afterPick] e.g. to reveal the sentence above
   */
  function choiceTurn(card, options, answer, explain, afterPick) {
    const cards = h('div', { class: 'choices' });
    const buttons = options.map((o, k) => {
      const b = h('button', { type: 'button', class: 'choice' },
        h('span', { class: o.de ? 'ger' : 'czech', lang: o.de ? 'de' : null, text: o.main }),
        pronSpan(o.pron),
        o.gloss ? h('span', { class: 'gloss', text: o.gloss }) : null);
      b.addEventListener('click', () => pick(k));
      cards.append(b);
      return b;
    });
    let picked = false;
    function pick(k) {
      if (picked) return;
      picked = true;
      const ok = k === answer;
      record(card, ok);
      buttons.forEach((b, n) => {
        b.disabled = true;
        if (n === answer) b.classList.add('is-right');
        else if (n === k) b.classList.add('is-off');
        else b.remove();
      });
      if (afterPick) afterPick(ok);
      shell.setTurn(note(ok, explain(ok, k)), cards, primary('Dál', forward));
    }
    shell.setTurn(again(card), cards);
  }

  const VIEWS = {
    intro(card) {
      const last = i === queue.length - 1;
      shell.setScript(
        eyebrow(card.eyebrow ?? 'Nová věta'),
        h('p', { class: 'd-de', lang: 'de', text: quoted(card.de) }),
        pronLine(card.pron),
        h('p', { class: 'd-cs', text: card.cs }),
        audioRow(app, card.de),
        card.noteCs ? whisper(card.noteCs, { cls: 'is-note' }) : null);
      shell.setTurn(primary(last ? lastLabel : 'Dál', forward));
      autoSay(app, card.de);
    },

    listen(card) {
      const voice = hasVoice(app);
      const draw = (revealed) => shell.setScript(...(revealed
        ? answerView(card, 'Zaznělo')
        : [
          eyebrow('Poslouchej a vyber'),
          voice
            ? h('div', { class: 'd-hear' },
              h('button', { type: 'button', class: 'd-hear-btn', 'aria-label': 'Přehrát větu', onclick: () => sayDe(app, card.de) }, ico('play')),
              h('button', { type: 'button', class: 'pill', onclick: () => sayDe(app, card.de, true) }, ico('slow'), 'Pomalu'))
            : [pronLine(card.pron), h('p', { class: 'd-quiet', text: 'Tenhle telefon teď nemluví. Přečti si výslovnost a vyber, co to je.' })],
        ]));
      draw(false);
      choiceTurn(card, germanOptions(card.options), card.answer,
        (ok) => (ok ? RIGHT_CS : `Skoro. Zaznělo ${quoted(card.de)}`),
        () => draw(true));
      autoSay(app, card.de);
    },

    meaning(card) {
      shell.setScript(
        eyebrow('Co to znamená?'),
        h('p', { class: 'd-de', lang: 'de', text: quoted(card.de) }),
        pronLine(card.pron),
        audioRow(app, card.de));
      choiceTurn(card, card.options.map((cs) => ({ main: cs })), card.answer,
        (ok) => (ok ? RIGHT_CS : `Skoro. ${quoted(card.de)} znamená: ${card.cs}`));
      autoSay(app, card.de);
    },

    reply(card) {
      shell.setScript(
        eyebrow('Co odpovíš?'),
        speakerLine(app, card.who),
        h('p', { class: 'd-de', lang: 'de', text: quoted(card.de) }),
        h('p', { class: 'd-cs', text: card.cs }),
        pronLine(card.pron),
        audioRow(app, card.de));
      const answer = card.options.findIndex((o) => o.ok);
      const right = card.options[answer];
      choiceTurn(card, card.options.map((o) => ({ main: quoted(o.de), pron: o.pron, gloss: o.cs, de: true })), answer,
        (ok, k) => (ok ? RIGHT_CS : card.options[k].whyCs || `Skoro. Sem se hodí ${quoted(right?.de)}`),
        (ok) => { if (ok && right) autoSay(app, right.de); });
      autoSay(app, card.de);
    },

    fix(card) {
      shell.setScript(
        eyebrow('Tvoje věta z rozhovoru'),
        h('p', { class: 'd-ask', text: 'Která z nich je správně?' }));
      choiceTurn(card, card.options.map((de) => ({ main: quoted(de), de: true })), card.answer,
        (ok) => [ok ? RIGHT_CS : 'Skoro, správně je ta druhá.', card.why].filter(Boolean).join(' '),
        () => autoSay(app, card.now));
    },

    /** Czech → German among whole short sentences: what a one-chunk sentence gets instead of „Slož větu“. */
    pick(card) {
      const draw = (revealed) => shell.setScript(...(revealed
        ? answerView(card, 'Takhle se to řekne')
        : [
          eyebrow('Jak to řekneš německy?'),
          cue(card),
          h('p', { class: 'd-target', text: card.cs }),
        ]));
      draw(false);
      choiceTurn(card, germanOptions(card.options), card.answer,
        (ok) => (ok ? RIGHT_CS : `Skoro. Sem patří ${quoted(card.de)}`),
        () => { draw(true); autoSay(app, card.de); });
    },

    build(card) {
      const placed = [];   // indexes into card.tiles, in her order
      const line = h('div', { class: 'b-line', 'aria-label': 'Tvoje věta' });
      const pool = h('div', { class: 'b-tiles', 'aria-label': 'Dílky' });
      const check = primary('Hotovo', onCheck);
      const tile = (text, onclick) => h('button', { type: 'button', class: 'b-tile', lang: 'de', text, onclick });

      function redraw() {
        line.replaceChildren(...(placed.length
          ? placed.map((ti, k) => tile(card.tiles[ti], () => { placed.splice(k, 1); redraw(); }))
          : [h('span', { class: 'b-empty', text: 'Klepni na dílky ve správném pořadí.' })]));
        pool.replaceChildren(...card.tiles.map((text, ti) => {
          const b = tile(text, () => { placed.push(ti); redraw(); });
          if (placed.includes(ti)) { b.disabled = true; b.classList.add('is-used'); }
          return b;
        }));
        check.disabled = !placed.length;
      }

      function onCheck() {
        const ok = builtRight(placed.map((ti) => card.tiles[ti]), card.solution);
        record(card, ok);
        shell.setScript(...answerView(card, ok ? 'Tvoje věta' : 'Takhle je to celé'));
        shell.setTurn(note(ok, ok ? RIGHT_CS : 'Skoro. Nahoře je věta, jak má znít. Ještě se k ní vrátíme.'), primary('Dál', forward));
        autoSay(app, card.de);
      }

      shell.setScript(
        eyebrow('Slož větu'),
        cue(card),
        h('p', { class: 'd-target', text: card.cs }),
        line);
      shell.setTurn(again(card), pool, check);
      redraw();
    },

    say(card) {
      shell.setScript(
        eyebrow('Řekni to nahlas'),
        cue(card),
        h('p', { class: 'd-de', lang: 'de', text: quoted(card.de) }),
        pronLine(card.pron),
        h('p', { class: 'd-cs', text: card.cs }));
      box = sayBox(app, {
        sid: card.sid, de: card.de, alt: { label: 'Přeskočit', said: false },
        onDone: (said) => { box = null; if (said) record(card, true); forward(); },
      });
      shell.setTurn(box.el);
    },
  };

  show();
  return () => { alive = false; closeBox(); };
}

/**
 * Step 2a, the five new sentences, one by one.
 * @returns {() => void} cleanup
 */
export function sentencesStep(env, pos, next) {
  const all = env.day.sentences ?? [];
  const cards = all.map((s, n) => ({
    kind: 'intro', sid: s.id, de: s.de, cs: s.cs, pron: s.pron, noteCs: s.noteCs,
    eyebrow: `Věta ${n + 1} z ${all.length}`,
  }));
  return playCards(env, cards, { start: pos, onPos: env.mark, done: next, lastLabel: 'Vyzkoušet si je' });
}
