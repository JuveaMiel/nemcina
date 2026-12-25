// Pohlednice: the postcards she has received, as a calm grid. A tap opens one large; there it
// turns over to its greeting (German, reading, Czech, who sent it, play). Postcards that have
// not come yet are only a quiet line: no locked cards, no counters.

import { h, icon, sheet, vazby } from './dom.js';
import { postcardFront, postcardCard } from './odmeny.js';

/**
 * @param {HTMLElement} root
 * @param {any} app see ARCHITEKTURA.md, section 6
 * @returns {() => void} cleanup
 */
export function render(root, app) {
  const written = app.chapters
    .flatMap((chapter) => chapter.days)
    .map((day) => day.closing?.reward)
    .filter((reward) => reward?.type === 'postcard' && reward.id);
  const received = [...new Set(Array.isArray(app.progress.postcards) ? app.progress.postcards : [])]
    .map((id) => written.find((reward) => reward.id === id))
    .filter(Boolean)
    .reverse();                                   // the newest one first

  const sender = (reward) => app.world?.cast?.find((c) => c.id === reward.fromWho)?.name ?? '';
  let close = null;

  function open(reward) {
    if (close) close();
    const from = sender(reward);
    close = sheet({ title: reward.titleCs || 'Pohlednice', eyebrow: from ? `Píše ti ${from}` : 'Pohled z Lindenau', onClose: () => { close = null; try { app.voice.stop(); } catch { /* nothing was speaking */ } } },
      h('div', { class: 'pc-large' }, postcardCard(reward, { voice: app.voice, world: app.world })));
  }

  const page = h('div', { class: 'page pohledy' },
    h('header', { class: 'page-head is-tab' }, h('h1', { class: 'h-title', text: 'Pohlednice' })));

  if (!received.length) {
    page.append(h('div', { class: 'card dn-empty' },
      icon('leaf'),
      h('p', { class: 'lead', text: vazby('Zatím ti žádná pohlednice nepřišla. První dostaneš hned na konci prvního dne v Lindenau.') }),
      h('a', { class: 'btn-quiet amber', href: '#chvilka', text: 'Na Dnešní chvilku' })));
  } else {
    page.append(
      h('p', { class: 'lead', text: vazby('Pohledy, které ti přišly. Klepni na některý a otoč si ho.') }),
      h('ul', { class: 'pc-grid' }, received.map((reward) => {
        const from = sender(reward);
        return h('li', null, h('button', {
          type: 'button', class: 'pc-thumb', 'aria-label': `Otevřít pohlednici: ${reward.titleCs ?? ''}`, onclick: () => open(reward),
        },
        postcardFront(reward),
        h('span', { class: 'pc-thumb-t', text: reward.titleCs ?? '' }),
        from ? h('span', { class: 'pc-thumb-from', text: `od: ${from}` }) : null));
      })));
    if (received.length < written.length) page.append(h('p', { class: 'quiet-line', text: 'Další pohlednice přijdou cestou.' }));
  }

  root.append(page);
  return () => { if (close) close(); };
}
