// Step 1, the scene: one beat at a time. Narration, a character's line, Josefina's whisper,
// a sentence to say, a choice that branches the story; then the day's MEMORY question and the
// hook line. The position is saved after every screen, so she can stop anywhere.

import { h } from './dom.js';
import { applyChoice, applyMemory } from '../core/session.js';
import { sceneScreens } from './day-logic.js';
import { obrazSceny, obrazHooku, obrazPameti, kulisaDne } from '../data/obrazy.js';
import { audioRow, autoSay, pronLine, pronSpan, whisper, primary, quoted, exclaimed, speakerLine } from './day-shell.js';
import { sayBox } from './day-say.js';

/**
 * @param {any} env { app, shell, day, fill(text, field), mark(pos) }
 * @param {number} startPos where she stopped
 * @param {() => void} next called after the hook line
 * @returns {() => void} cleanup
 */
export function sceneStep(env, startPos, next) {
  const { app, shell, day, fill } = env;
  let pos = Number.isInteger(startPos) && startPos > 0 ? startPos : 0;
  let box = null;
  let timer = 0;

  shell.setFrame('tall');

  const where = () => h('h1', { class: 'd-where' },
    h('span', { class: 'day-no', text: `${day.n}. den` }),
    h('span', { class: 'place', text: day.titleCs }));

  const narration = (text, cls = '') => h('p', { class: `d-narr ${cls}`.trim(), text });

  /** A character's line: name, German, Czech, pronunciation, the two audio buttons. */
  function lineView(beat, { context = false } = {}) {
    const de = fill(beat.de, 'de');
    return [
      speakerLine(app, beat.who),
      h('p', { class: 'd-de' + (context ? ' is-context' : ''), lang: 'de', text: quoted(de) }),
      h('p', { class: 'd-cs', text: fill(beat.cs, 'cs') }),
      pronLine(fill(beat.pron, 'pron')),
      context ? null : audioRow(app, de, { who: beat.who }),
    ];
  }

  /** The line she is answering stays on screen above her turn, as in the design. */
  const contextOf = (prev) => (prev?.t === 'l' ? lineView(prev, { context: true }) : null);

  const closeBox = () => { if (box) { box.destroy(); box = null; } };

  function advance() {
    pos += 1;
    if (pos >= sceneScreens(day, app.progress).list.length) { closeBox(); next(); } else show();
  }

  const onward = (label = 'Dál') => shell.setTurn(primary(label, advance));

  function show() {
    closeBox();
    clearTimeout(timer);
    const { list, beats } = sceneScreens(day, app.progress);
    if (!list.length) { next(); return; }
    if (pos >= list.length) pos = list.length - 1;
    env.mark(pos);
    const screen = list[pos];
    const shown = list.slice(0, pos + 1).filter((s) => s.kind === 'beat').map((s) => s.beat);

    if (screen.kind === 'recap') {
      shell.setStill(kulisaDne(day.id));
      shell.setScript(where(), h('p', { class: 'eyebrow d-eyebrow', text: 'Minule' }), narration(fill(screen.cs, 'cs')));
      onward();
      return;
    }
    if (screen.kind === 'hook') {
      shell.setStill(obrazHooku(day.id, beats));
      shell.setScript(where(), narration(fill(screen.cs, 'cs'), 'is-hook'));
      onward('K dnešním větám');
      return;
    }
    if (screen.kind === 'memory') { showMemory(screen.def); return; }

    const { beat, prev } = screen;
    shell.setStill(obrazSceny(day.id, shown));

    if (beat.t === 'n') {
      shell.setScript(where(), narration(fill(beat.cs, 'cs')));
      onward();
    } else if (beat.t === 'l') {
      shell.setScript(where(), lineView(beat));
      onward();
      autoSay(app, fill(beat.de, 'de'), beat.who);
    } else if (beat.t === 'w') {
      shell.setScript(where(), whisper(fill(beat.cs, 'cs'), { cls: 'is-aside' }));
      onward();
    } else if (beat.t === 'say') {
      showSay(beat, prev);
    } else if (beat.t === 'c') {
      showChoice(beat, prev);
    } else {
      advance();   // a beat type this version does not know is skipped, never shown broken
    }
  }

  function showSay(beat, prev) {
    const s = app.sentencesById[beat.sid];
    if (!s) { advance(); return; }
    shell.setScript(
      contextOf(prev),
      whisper(fill(beat.promptCs, 'cs')),
      h('div', { class: 'd-saycard' },
        h('p', { class: 'd-de', lang: 'de', text: quoted(s.de) }),
        pronLine(s.pron),
        h('p', { class: 'd-cs', text: s.cs })));
    box = sayBox(app, {
      sid: s.id, de: s.de, onDone: advance, alt: { label: 'Řekla jsem to', said: true },
    });
    shell.setTurn(box.el);
  }

  function showChoice(beat, prev) {
    shell.setScript(contextOf(prev), whisper(fill(beat.promptCs, 'cs')));
    const cards = h('div', { class: 'choices' });
    for (const option of beat.options ?? []) {
      const de = fill(option.de, 'de');
      const card = h('button', { type: 'button', class: 'choice' },
        h('span', { class: 'ger', lang: 'de', text: quoted(de) }),
        pronSpan(fill(option.pron, 'pron')),
        h('span', { class: 'gloss', text: fill(option.cs, 'cs') }));
      card.addEventListener('click', () => {
        if (cards.dataset.done) return;
        cards.dataset.done = '1';
        card.classList.add('is-picked');
        applyChoice(app.progress, beat, option.id);
        app.save();
        autoSay(app, de);
        timer = setTimeout(advance, 380);
      });
      cards.append(card);
    }
    shell.setTurn(cards);
  }

  /** What Josefina will remember: asked once, right after the scene. */
  function showMemory(def) {
    shell.setStill(obrazPameti(def.key));
    const ask = fill(def.askDe, 'de');
    shell.setScript(
      h('p', { class: 'd-speaker', text: 'Josefina' }),
      h('p', { class: 'd-de', lang: 'de', text: quoted(ask) }),
      h('p', { class: 'd-cs', text: fill(def.askCs, 'cs') }),
      pronLine(fill(def.askPron, 'pron')),
      audioRow(app, ask));
    const cards = h('div', { class: 'choices' });
    for (const option of def.options) {
      const card = h('button', { type: 'button', class: 'choice' },
        h('span', { class: 'ger', lang: 'de', text: option.de }),
        pronSpan(option.pron),
        h('span', { class: 'gloss', text: option.cs }));
      card.addEventListener('click', () => {
        if (cards.dataset.done) return;
        cards.dataset.done = '1';
        card.classList.add('is-picked');
        applyMemory(app.mem, def, option.id, app.today());
        app.store.set('lin.mem', app.mem);
        autoSay(app, option.de);
        timer = setTimeout(() => {
          shell.setScript(
            h('p', { class: 'd-speaker', text: 'Josefina' }),
            h('p', { class: 'd-de', lang: 'de', text: quoted(exclaimed(option.de)) }),
            pronLine(option.pron),
            narration(fill(def.laterCs, 'cs')));
          onward();
        }, 380);
      });
      cards.append(card);
    }
    shell.setTurn(cards);
    autoSay(app, ask);
  }

  show();
  return () => { clearTimeout(timer); closeBox(); };
}
