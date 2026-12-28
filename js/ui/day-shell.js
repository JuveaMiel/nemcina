// The frame every screen of the daily session is drawn in (the approved scene design): a film
// still on top with the way out and the step pill, the "subtitles" below it, and the learner's
// turn at thumb reach. Plus the small pieces the steps share.

import { h, svg, icon, vazby } from './dom.js';
import { obraz, portret } from '../data/obrazy.js';
import { PILL, pillIndex } from './day-logic.js';

const GRAIN = '<filter id="d-grain"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#d-grain)"/>';

/**
 * @param {HTMLElement} root
 * @param {{ go: (hash: string) => void }} app
 * @param {{ label?: string, closeLabel?: string }} [opts] label: shown instead of the step
 *        pill (the short modes and the free call)
 */
export function createShell(root, app, { label = '', closeLabel = 'Zavřít a vrátit se do městečka' } = {}) {
  const still = h('div', { class: 'd-still' },
    h('div', { class: 'd-shade', 'aria-hidden': 'true' }),
    svg(null, GRAIN, { class: 'd-grain' }));
  const steps = h('ol', { class: 'steps' });
  const chip = h('span', { class: 'd-chip', text: label });
  const bar = h('header', { class: 'd-bar' },
    h('button', { type: 'button', class: 'd-close', 'aria-label': closeLabel, onclick: () => app.go('mesto') },
      h('span', null, icon('close'))),
    label ? chip : steps);
  const frame = h('div', { class: 'd-frame' }, still, bar);
  const script = h('div', { class: 'd-script', 'aria-live': 'polite' });
  const turn = h('div', { class: 'd-turn' });
  const el = h('section', { class: 'day', 'data-frame': 'tall' }, frame, script, turn);
  root.replaceChildren(el);

  let stillId = null;
  let fadeTimer = 0;

  const shell = {
    el, script, turn,

    /** The step pill: where in today's session she is. */
    setStep(step) {
      const on = pillIndex(step);
      steps.setAttribute('aria-label', `Dnešní chvilka, krok ${on + 1} z ${PILL.length}: ${PILL[on]}`);
      steps.replaceChildren(...PILL.map((name, i) => h('li', {
        class: i === on ? 'on' : i < on ? 'was' : null, 'aria-current': i === on ? 'step' : null,
      }, h('i'), h('span', { text: name }))));
      el.dataset.step = step;
    },

    /** The label in the bar for screens without the pill. */
    setLabel(text) { chip.textContent = text; },

    /** "tall": the scene and the call; "low": cards and lists, the picture is a strip. */
    setFrame(kind) { el.dataset.frame = kind; },

    /** Cross-fades to another still (ids from js/data/obrazy.js). */
    setStill(id) {
      if (id === stillId) return;
      stillId = id;
      const pic = obraz(id);
      // (a close-up is the same file, enlarged around one point: no second download)
      const zoom = pic.zoom > 1 ? `;transform:scale(${pic.zoom});transform-origin:${pic.origin ?? '50% 50%'}` : '';
      const img = h('img', { class: 'd-img', src: pic.src, alt: pic.alt, style: `object-position:${pic.pos}${zoom}`, decoding: 'async' });
      const old = [...still.querySelectorAll('.d-img')];
      still.prepend(img);   // the new picture lies under the old one, which fades away on top of it
      clearTimeout(fadeTimer);
      const reveal = () => {
        img.classList.add('is-on');
        for (const o of old) o.classList.add('is-leaving');
        fadeTimer = setTimeout(() => { for (const o of old) o.remove(); }, 520);
      };
      if (!old.length || img.complete) reveal();
      else { img.addEventListener('load', reveal, { once: true }); img.addEventListener('error', reveal, { once: true }); }
    },

    /** Replaces the text part; the new content fades in. */
    setScript(...nodes) {
      const box = h('div', { class: 'd-in' }, ...nodes);
      script.replaceChildren(box);
      el.scrollTop = 0;
      return box;
    },

    /** Replaces the learner's turn. */
    setTurn(...nodes) {
      turn.replaceChildren(...nodes.flat().filter(Boolean));
    },

    destroy() { clearTimeout(fadeTimer); },
  };
  return shell;
}

/* ---------- voice ---------- */

/** True when anything can speak on this phone (the natural voice or the phone's own). */
export function hasVoice(app) {
  try { const c = app.voice.caps(); return Boolean(c.ttsNatural || c.ttsBuiltin); } catch { return false; }
}

/**
 * Says a German text when a voice exists; silently does nothing otherwise.
 * @param {boolean} [slow] true: slowly; omitted: as the „Pomalá výslovnost“ setting says
 * @param {string} [who] a cast id: the character speaks with his or her own voice
 */
export function sayDe(app, text, slow, who) {
  if (!text || !hasVoice(app)) return;
  try { app.voice.say(text, { ...(slow == null ? {} : { slow }), ...(who ? { who } : {}) }); } catch { /* speech is optional */ }
}

/** Says it once by itself, when the „auto“ setting is on. */
export function autoSay(app, text, who) {
  if (app.store.get('auto', true) === true) sayDe(app, text, undefined, who);
}

/**
 * „Přehrát“ and „Pomalu“ for a German text (`who`: the character whose line it is). Nothing is
 * drawn when the phone has no voice. „Pomalu“ plays the same recording slower, without a new request.
 * @returns {HTMLElement | null}
 */
export function audioRow(app, text, { first = 'Přehrát', who } = {}) {
  if (!text || !hasVoice(app)) return null;
  return h('div', { class: 'd-audio' },
    h('button', { type: 'button', class: 'pill', onclick: () => sayDe(app, text, undefined, who) }, icon('play', 'amber'), first),
    h('button', { type: 'button', class: 'pill', onclick: () => sayDe(app, text, true, who) }, icon('slow'), 'Pomalu'));
}

/* ---------- small pieces ---------- */

/**
 * German in typographic quotes, as the design sets dialogue. The „…“ that stands for her own
 * name („Ich heiße …“) never starts a line by itself: it stays with the word before it. Quotes
 * inside the sentence („Und was ist „das da“?“) become single ones, as German sets them.
 */
export const quoted = (text) => `„${String(text ?? '').trim().replace(/ (?=…)/g, '\u00a0').replace(/(\p{L})-(?=\p{Lu})/gu, '$1-\u2060').replace(/„([^„“]*)“/g, '‚$1‘')}“`;

/** A word or two said on their own („mit Milch“) as an exclamation: the first letter grows. */
export const exclaimed = (text) => { const s = String(text ?? '').trim(); return s.charAt(0).toUpperCase() + s.slice(1) + '!'; };

/**
 * A reading as nodes: a word written with hyphens („fünf-unt-cvancich“, „ge-öfnet“) is one
 * word and never ends a line in the middle (css: .nb).
 */
function pronNodes(text) {
  if (!text.includes('-')) return [text];
  return text.split(/(\S*-\S*)/).filter(Boolean).map((part) => (part.includes('-') ? h('i', { class: 'nb', text: part }) : part));
}

/** „čti: …“ under a German sentence. */
export function pronLine(pron) {
  const text = String(pron ?? '').trim();
  return text ? h('p', { class: 'd-pron' }, h('span', { text: 'čti: ' }), ...pronNodes(text)) : null;
}

/** The same hint inside an option card or next to a short line (a <span>; null when empty). */
export function pronSpan(pron) {
  const text = String(pron ?? '').trim();
  return text ? h('span', { class: 'pron' }, h('b', { text: 'čti: ' }), ...pronNodes(text)) : null;
}

/** Josefina's whisper: her small face and an italic line (Czech). */
export function whisper(text, { cls = '' } = {}) {
  return h('div', { class: `d-whisper ${cls}`.trim() },
    h('span', { class: 'face' }, h('img', { src: './img/josefina.jpg', alt: 'Josefina' })),
    h('p', { text: vazby(text) }));
}

/** Icons only the session needs (the shared ones live in dom.js). */
const EXTRA = {
  stop: '<rect x="7" y="7" width="10" height="10" rx="2.4" fill="currentColor" stroke="none"/>',
  pause: '<path d="M8.5,6 V18 M15.5,6 V18" stroke-width="2.6"/>',
  keys: '<rect x="3" y="7" width="18" height="10.5" rx="2.2"/><path d="M7,11 h.01 M11,11 h.01 M15,11 h.01 M8.2,14.2 h7.6"/>',
  bulb: '<path d="M9.4,18 h5.2 M10.4,20.8 h3.2 M12,3.4 a5.8,5.8 0 0 0 -3.9,10.1 c.8,.7 1.1,1.5 1.1,2.3 h5.6 c0,-.8 .3,-1.6 1.1,-2.3 A5.8,5.8 0 0 0 12,3.4 Z"/>',
  again: '<path d="M5.2,12 a6.8,6.8 0 1 0 2.2,-5 M5,4.4 V7.6 H8.2"/>',
  turn: '<path d="M4.6,9.4 C6.4,5.6 10.2,4 13.8,5 C17,5.9 19.2,8.6 19.4,11.8 M19.6,7.4 V11.9 H15.2 M19.4,14.6 C17.6,18.4 13.8,20 10.2,19 C7,18.1 4.8,15.4 4.6,12.2 M4.4,16.6 V12.1 H8.8"/>',
  prev: '<path d="M14.6,5.6 L8.2,12 L14.6,18.4"/>',
  next: '<path d="M9.4,5.6 L15.8,12 L9.4,18.4"/>',
  send: '<path d="M4.6,12 H18.6 M13,6.2 L18.8,12 L13,17.8"/>',
  ask: '<path d="M5.4,4.8 h13.2 a2.2,2.2 0 0 1 2.2,2.2 v7.6 a2.2,2.2 0 0 1 -2.2,2.2 h-6.4 l-4.4,3.4 v-3.4 h-2.4 a2.2,2.2 0 0 1 -2.2,-2.2 v-7.6 a2.2,2.2 0 0 1 2.2,-2.2 z"/><path d="M10.1,9.1 a1.9,1.9 0 1 1 2.8,1.7 c-.6,.3 -.9,.7 -.9,1.3 M12,14.4 h.01"/>',
};

/** An icon by name: the session's own, otherwise one of dom.js. */
export function ico(name, cls = '') {
  return EXTRA[name] ? svg('0 0 24 24', EXTRA[name], { class: ('ico ' + cls).trim() }) : icon(name, cls);
}

/** The big amber button; `glyph` is an icon name. */
export function primary(label, onclick, { glyph = null, cls = '' } = {}) {
  return h('button', { type: 'button', class: `btn-primary is-row ${cls}`.trim(), onclick },
    glyph ? ico(glyph) : null, h('span', { class: 'label', text: label }));
}

/** A quiet text link (at least 48 px tall). */
export function linkBtn(label, onclick) {
  return h('button', { type: 'button', class: 'd-link', onclick, text: label });
}

/**
 * The line that says who speaks. Somebody without a portrait (the picture then stays on the
 * place) gets a small monogram in front of the name: the same amber ring as Josefina's little
 * face, with the initial of the name she is called by („Frau Sommer“ → S).
 * @param {any} app
 * @param {string} who cast id
 * @returns {HTMLElement}
 */
export function speakerLine(app, who) {
  const name = castName(app, who);
  const faceless = Boolean(who) && who !== 'ty' && !portret(who);
  const initial = (name.trim().split(/\s+/).at(-1) ?? '').slice(0, 1).toLocaleUpperCase('de');
  return h('p', { class: 'd-speaker' + (faceless && initial ? ' has-mono' : '') },
    // (the letter is drawn by CSS from the attribute: the text of the line stays the name alone)
    faceless && initial ? h('span', { class: 'd-mono', 'aria-hidden': 'true', 'data-mono': initial }) : null,
    h('span', { class: 'd-name', text: name }));
}

/** A character's display name from svet.json; „Ty“ for the learner. */
export function castName(app, who) {
  if (!who || who === 'ty') return 'Ty';
  return app.world?.cast?.find((c) => c.id === who)?.name ?? who;
}
