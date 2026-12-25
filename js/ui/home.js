// Městečko: the map of Lindenau, Josefina's greeting and the way into today's moment.

import { nextDayId, allDayIds } from '../core/content.js';
import { mapPlaces, knownSentences, pluralVet, greetingCs, todayButtonCs, restCs, SEASON_CS, PART_CS } from '../core/shell.js';
import { buildTown } from './town.js';
import { currentAmbience } from './vzhled.js';
import { h, svg, icon, vazby } from './dom.js';

const STATE_CS = { done: 'prožito', now: 'tady právě jsi', dim: 'příběh tě sem teprve zavede' };

/**
 * @param {HTMLElement} root
 * @param {any} app see ARCHITEKTURA.md, section 6
 * @param {{ gapDays?: number }} [ctx]
 * @returns {() => void} cleanup
 */
export function render(root, app, ctx = {}) {
  const places = mapPlaces(app.world?.mapa, app.chapters, app.progress);
  const town = buildTown(places);

  const order = allDayIds(app.chapters);
  const nextId = nextDayId(order, app.progress);
  const nextChapter = nextId ? app.chapters.find((c) => c.daysById[nextId]) : null;
  const nextDay = nextChapter ? nextChapter.daysById[nextId] : null;
  const known = knownSentences(app.chapters, app.progress);
  const nothingDone = !order.some((id) => app.progress.done[id]);
  const today = app.today();
  const doneToday = order.some((id) => app.progress.done[id]?.at === today);
  // the day the big button opens is already under way (she left it in the middle)
  const cur = app.progress.cur;
  const started = Boolean(nextId && cur && cur.dayId === nextId && (cur.step !== 'scene' || cur.pos > 0));

  /* ----- the stage: sky, town, weather, places ----- */
  const chip = h('span', { class: 'chip' });
  const paintChip = () => {
    const now = currentAmbience();
    const night = now.part === 'vecer' || now.part === 'noc';
    chip.replaceChildren(icon(night ? 'moon' : 'sun'), `${SEASON_CS[now.season]} · ${PART_CS[now.part]}`);
  };
  paintChip();
  document.addEventListener('lin:ambience', paintChip);

  const progressLine = () => ['Už umíš říct ', h('strong', { text: `${known} ${pluralVet(known)}` })];

  const spots = h('nav', { class: 'spots', 'aria-label': 'Místa v městečku' });
  for (const p of town.places) {
    const spot = h('button', {
      type: 'button',
      class: `spot is-${p.state}`,
      style: `--cx:${p.cx};--top:${p.top};--s:${p.s}`,
      'aria-label': `${p.name}: ${STATE_CS[p.state]}`,
      'aria-current': p.state === 'now' ? 'location' : null,
      onclick: () => (p.state === 'dim' ? soon(spot) : openPlace(p)),
    }, h('span', { class: 'lbl' }, p.state === 'done' ? icon('tick') : null, p.name));
    spots.append(spot);
  }

  const fall = (cls, tiles) => h('div', { class: cls, 'aria-hidden': 'true', style: `--fall-mask:url("${town.mask}")` },
    tiles.map(([name, inner]) => svg('0 0 390 1240', `<g>${inner}</g><g transform="translate(0 620)">${inner}</g>`, { class: name })));

  const stage = h('section', { class: 'stage', 'aria-label': 'Mapa městečka Lindenau' },
    h('div', { class: 'sky', 'aria-hidden': 'true' }),
    svg('0 0 390 300', town.stars, { class: 'stars' }),
    h('div', { class: 'town' },
      svg('0 0 390 452', town.land, { class: 'land', role: 'img', 'aria-label': 'Lindenau na svahu: cesta stoupá od tvého bytu kolem kavárny a staré lípy až nahoru k lékaři' }),
      fall('snow', [['drift-a', town.snowFar], ['drift-b', town.snowNear]]),
      fall('leaves', [['drift-a', town.leaves]]),
      spots,
    ),
    svg(null, '<filter id="grain-f"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#grain-f)"/>', { class: 'grain' }),
    h('header', { class: 'top' },
      h('div', { class: 'brand' }, icon('leaf'), h('h1', { text: 'Lindenau' })),
      h('div', { class: 'top-right' }, chip, h('a', { class: 'gear', href: '#nastaveni', 'aria-label': 'Nastavení' }, icon('gear'))),
      known > 0 ? h('p', { class: 'progress at-top' }, progressLine()) : null,
    ),
  );

  /* ----- the sheet: greeting and what to do now ----- */
  const now = new Date();
  const greeting = greetingCs({
    part: currentAmbience(now).part,
    gapDays: ctx.gapDays ?? 0,
    first: nothingDone,
    allDone: !nextDay,
    doneToday,
    welcomeBack: app.world?.welcomeBack,
    pick: now.getDate(),
  });

  const todayPlace = nextChapter ? (places.find((p) => p.chapter === nextChapter.n)?.name ?? nextChapter.titleCs) : '';
  const button = todayButtonCs({ doneToday, started });
  const main = nextDay
    ? h('a', { class: 'btn-primary today', href: '#chvilka' },
        h('span', { class: 'label', text: button.label }),
        h('span', { class: 'meta', text: `${todayPlace} · ${nextDay.n}.\u00a0den · ${button.note}` }))
    : restCard(places);

  const sheet = h('section', { class: 'sheet', 'aria-label': 'Dnešek' },
    svg('0 0 390 26', '<path d="M0,26 V13 C58,3 128,1 200,7 C268,12.6 330,11 390,4 V26 Z" style="fill:var(--sheet-a)"/><path d="M0,13 C58,3 128,1 200,7 C268,12.6 330,11 390,4" fill="none" style="stroke:var(--rim)" stroke-width="1.3" opacity=".42" vector-effect="non-scaling-stroke"/>', { class: 'drift', preserveAspectRatio: 'none' }),
    h('div', { class: 'hello' },
      h('div', { class: 'face' }, h('img', { src: './img/josefina.jpg', alt: 'Josefina', width: '900', height: '675' })),
      h('p', { text: vazby(`„${greeting}“`) })),
    known > 0 ? h('p', { class: 'progress at-button' }, icon('leaf'), h('span', null, progressLine())) : null,
    main,
    h('div', { class: 'quiet' },
      h('a', { class: 'btn-quiet', href: '#chvilka?mode=quick' }, icon('timer'), 'Jen 2 minuty'),
      h('a', { class: 'btn-quiet', href: '#chvilka?mode=listen' }, icon('headphones'), 'Jen poslouchám')),
    h('a', { class: 'call', href: '#rozhovor' }, icon('phone'), h('span', { text: 'Zavolat Josefině' })),
  );

  const screen = h('div', { class: 'home' }, stage, sheet);
  root.append(screen);

  // one town unit in px follows the size of the stage (see css/app.css, scéna)
  const fit = () => {
    const box = stage.getBoundingClientRect();
    if (!box.width || !box.height) return;
    stage.style.setProperty('--sw', box.width + 'px');
    stage.style.setProperty('--sh', box.height + 'px');
    stage.classList.add('is-sized');
  };
  fit();
  const watcher = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
  if (watcher) watcher.observe(stage); else window.addEventListener('resize', fit);

  /* ----- a place that is not open yet ----- */
  function soon(spot) {
    spot.querySelector('.soon')?.remove();
    const note = h('span', { class: 'soon', role: 'status', text: 'Brzy' });
    spot.append(note);
    setTimeout(() => note.remove(), 2200);
  }

  /* ----- an open place: the chapter and its seven days ----- */
  let closeSheet = null;
  function openPlace(place) {
    const chapter = app.chapters.find((c) => c.n === place.chapter);
    if (!chapter) { return; }
    if (closeSheet) closeSheet();
    const opener = document.activeElement;
    const upNext = chapter.days.find((d) => !app.progress.done[d.id]) ?? null;
    const isCurrent = Boolean(upNext && upNext.id === nextId);

    const days = h('ol', { class: 'days' }, chapter.days.map((day) => {
      const state = app.progress.done[day.id] ? 'done' : (isCurrent && day.id === upNext.id) ? 'next' : 'later';
      const note = state === 'done' ? 'prožito' : state === 'next' ? 'na řadě' : 'později';
      const inner = [
        h('span', { class: 'mark', 'aria-hidden': 'true' }, state === 'done' ? icon('tick') : null),
        h('span', { class: 'txt' },
          h('span', { class: 'n', text: `${day.n}. den · ${note}` }),
          h('span', { class: 't', text: day.titleCs })),
      ];
      return h('li', { class: `is-${state}` },
        state === 'next' ? h('a', { class: 'day-row', href: '#chvilka' }, inner) : h('div', { class: 'day-row' }, inner));
    }));

    const close = h('button', { type: 'button', class: 'msheet-close', 'aria-label': 'Zavřít', onclick: () => closeSheet() }, h('span', null, icon('close')));
    const panel = h('div', { class: 'msheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'place-title' },
      h('div', { class: 'grab', 'aria-hidden': 'true' }),
      h('div', { class: 'msheet-head' },
        h('div', { class: 'titles' },
          h('p', { class: 'eyebrow', text: `${chapter.n}. kapitola` }),
          h('h2', { class: 'h-title', id: 'place-title', text: chapter.titleCs })),
        close),
      h('p', { class: 'lead place-intro', text: chapter.introCs }),
      days,
      isCurrent ? h('a', { class: 'btn-primary', href: '#chvilka' }, h('span', { text: `Pokračovat: ${upNext.n}. den` })) : null,
    );
    const wrap = h('div', { class: 'msheet-wrap', onclick: (e) => { if (e.target === wrap) closeSheet(); } }, panel);
    const onKey = (e) => { if (e.key === 'Escape') closeSheet(); };
    closeSheet = () => {
      document.removeEventListener('keydown', onKey);
      wrap.remove();
      closeSheet = null;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
    document.addEventListener('keydown', onKey);
    document.body.append(wrap);
    close.focus({ preventScroll: true });
  }

  return () => {
    document.removeEventListener('lin:ambience', paintChip);
    if (watcher) watcher.disconnect(); else window.removeEventListener('resize', fit);
    if (closeSheet) closeSheet();
  };
}

/** After the last written day: a calm card instead of the big button. */
function restCard(places) {
  const rest = restCs(places);
  return h('div', { class: 'card rest' },
    h('h2', { class: 'h-sec', text: rest.title }),
    h('p', { class: 'lead', text: rest.lead }),
    h('a', { class: 'btn-quiet amber', href: '#chvilka?mode=quick', text: 'Zopakovat si' }));
}
