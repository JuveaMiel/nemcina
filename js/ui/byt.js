// Můj byt: the picture of her attic flat and the things she has chosen for it, as a calm grid
// of small pictures with their Czech and German names (the newest first). A tap opens one thing
// in a sheet: its German name, the reading, a play button and both variants, so she can swap it
// for the other one. A thing she earned but has not chosen yet is offered here; things the
// story has not brought yet are only a quiet line.

import { h, icon, sheet, vazby } from './dom.js';
import { chooseItem } from '../core/session.js';
import { obraz } from '../data/obrazy.js';
import { itemArt, itemChoice } from './odmeny.js';
import { audioRow, pronLine } from './day-shell.js';

/**
 * @param {HTMLElement} root
 * @param {any} app see ARCHITEKTURA.md, section 6
 * @returns {() => void} cleanup
 */
export function render(root, app) {
  const pic = obraz('byt');
  const top = h('header', { class: 'byt-top' },
    h('img', { src: pic.src, alt: pic.alt, style: `object-position:${pic.pos}`, decoding: 'async' }),
    h('div', { class: 'byt-shade', 'aria-hidden': 'true' }),
    h('h1', { class: 'h-title', text: 'Můj byt' }));
  const body = h('div', { class: 'byt-body' });
  root.append(h('div', { class: 'page byt' }, top, body));
  let close = null;

  const variantOf = (reward) => {
    const variants = Array.isArray(reward.variants) ? reward.variants : [];
    return variants.find((v) => v.id === app.progress.items[reward.id]) ?? variants[0] ?? { id: app.progress.items[reward.id], nameCs: '' };
  };

  /** One thing she has, opened: the German name to hear and both variants to choose from. */
  function open(reward) {
    if (close) close();
    const status = h('p', { class: 'vh', role: 'status' });
    const name = h('p', { class: 'byt-var', text: vazby(variantOf(reward).nameCs) });
    const several = (reward.variants ?? []).length > 1;
    close = sheet({
      title: reward.titleCs ?? '', eyebrow: 'Ve tvém bytě',
      onClose: () => { close = null; try { app.voice.stop(); } catch { /* nothing was speaking */ } },
    },
    h('div', { class: 'byt-sheet' },
      h('div', { class: 'byt-word' },
        reward.de ? h('p', { class: 'dn-de', lang: 'de', text: reward.de }) : null,
        pronLine(reward.pron),
        name),
      audioRow(app, reward.de),
      several ? h('p', { class: 'byt-hint', text: vazby('Chceš tu mít tu druhou? Stačí na ni klepnout.') }) : null,
      several ? itemChoice(reward, {
        picked: variantOf(reward).id,
        onPick: (variantId) => {
          if (app.progress.items[reward.id] === variantId) return;
          chooseItem(app.progress, reward.id, variantId);
          app.save();
          name.textContent = vazby(variantOf(reward).nameCs);
          status.textContent = `Teď tu máš: ${variantOf(reward).nameCs}`;
          draw(reward.id);
        },
      }) : null,
      status));
  }

  /** One thing she has, in the grid: its picture and both names. */
  function tile(reward, changed) {
    const cur = variantOf(reward);
    return h('li', null, h('button', {
      type: 'button', class: 'card byt-item', 'data-item': reward.id,
      'aria-label': `${reward.titleCs ?? ''}: ${cur.nameCs}. Otevřít.`, onclick: () => open(reward),
    },
    h('span', { class: 'byt-pic' + (changed ? ' is-new' : '') }, itemArt(reward.id, cur.id)),
    h('span', { class: 'byt-cs', text: reward.titleCs ?? '' }),
    reward.de ? h('span', { class: 'byt-de', lang: 'de', text: reward.de }) : null));
  }

  /** @param {string | null} [changedId] the thing whose variant has just been swapped */
  function draw(changedId = null) {
    const items = app.chapters.flatMap((chapter) => chapter.days)
      .map((day) => ({ day, reward: day.closing?.reward }))
      .filter(({ reward }) => reward?.type === 'item' && reward.id);
    const has = (reward) => Boolean(app.progress.items?.[reward.id]);
    const mine = items.filter(({ reward }) => has(reward)).reverse();          // the newest one first
    const waiting = items.filter(({ day, reward }) => !has(reward) && app.progress.done?.[day.id]);
    const later = items.length - mine.length - waiting.length;

    body.replaceChildren();
    if (!mine.length && !waiting.length) {
      body.append(h('div', { class: 'card dn-empty' },
        icon('leaf'),
        h('p', { class: 'lead', text: vazby('Zatím tu máš jen pohovku, lampu a krabice, které čekají na vybalení. První věc si sem vybereš už brzy: přinese ti ji příběh.') }),
        h('a', { class: 'btn-quiet amber', href: '#chvilka', text: 'Na Dnešní chvilku' })));
      return;
    }
    for (const { reward } of waiting) {
      body.append(h('section', { class: 'sec byt-wait' },
        h('h2', { class: 'h-sec', text: 'Tohle na tebe ještě čeká' }),
        h('div', { class: 'card' }, itemChoice(reward, {
          picked: null,
          onPick: (variantId) => { chooseItem(app.progress, reward.id, variantId); app.save(); draw(); },
        }))));
    }
    if (mine.length) {
      body.append(h('section', { class: 'sec' },
        h('h2', { class: 'h-sec', text: 'Tvoje věci' }),
        h('p', { class: 'byt-lead', text: vazby('Klepni na některou: uslyšíš, jak se jí říká, a můžeš si ji vyměnit za tu druhou.') }),
        h('ul', { class: 'byt-grid' }, mine.map(({ reward }) => tile(reward, reward.id === changedId)))));
    }
    if (later > 0) body.append(h('p', { class: 'quiet-line', text: 'Další věci přibudou s příběhem.' }));
  }

  draw();
  return () => { if (close) close(); };
}
