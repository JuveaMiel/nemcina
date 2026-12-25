// The welcome: one short screen on the very first visit (progress.intro), which she can skip.
// It says what Lindenau is, that Josefina is an AI friend and not a real person, and that
// everything stays in this phone. When the old app left phrases or corrections behind, one
// sentence tells her where they are now.

import { h, icon, vazby } from './dom.js';

/** True when the old app left something behind ("nem.scores" or "nem.mistakes" is not empty). */
export function hasOldData(store) {
  const scores = store.get('scores', null);
  const mistakes = store.get('mistakes', null);
  const anyScore = scores !== null && typeof scores === 'object' && !Array.isArray(scores) && Object.keys(scores).length > 0;
  return anyScore || (Array.isArray(mistakes) && mistakes.length > 0);
}

/**
 * @param {HTMLElement} root
 * @param {any} app see ARCHITEKTURA.md, section 6
 * @param {{ done?: () => void }} [ctx] done: called once she goes on (main.js stores
 *        progress.intro and shows the town)
 */
export function render(root, app, ctx = {}) {
  const done = () => { if (ctx.done) ctx.done(); };
  const point = (...parts) => h('li', null, icon('leaf'), h('p', null, ...parts.map((part) => (typeof part === 'string' ? vazby(part) : part))));

  root.append(h('section', { class: 'uvod', 'aria-labelledby': 'uvod-title' },
    h('div', { class: 'uv-top' },
      h('div', { class: 'uv-brand' }, icon('leaf'), h('span', { text: 'Lindenau' })),
      h('button', { type: 'button', class: 'd-link', onclick: done, text: 'Přeskočit' })),
    h('div', { class: 'uv-face' }, h('img', { src: './img/josefina.jpg', alt: 'Josefina', width: '900', height: '675' })),
    h('h1', { class: 'h-title', id: 'uvod-title', text: 'Vítej v Lindenau' }),
    h('ul', { class: 'uv-points' },
      point('Lindenau je malé německé městečko z příběhu. Každý den v něm prožiješ kousek dál a naučíš se pár německých vět. Stačí pár minut, bez známek a bez spěchu.'),
      point('Provází tě Josefina. ', h('strong', { text: 'Není to skutečný člověk' }), ', je to kamarádka, za kterou mluví umělá inteligence. Poradí ti, pomůže a nikdy tě nezkouší.'),
      point('Všechno, co tu uděláš, se ukládá jen v tomhle telefonu.'),
      hasOldData(app.store) ? point('Tvoje dřívější fráze a opravy na tebe čekají v Deníku.') : null),
    h('button', { type: 'button', class: 'btn-primary', onclick: done }, h('span', { text: 'Pojď dál' }))));
}
