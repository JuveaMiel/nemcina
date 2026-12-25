// Deník: what she already has. Three tabs, each with its own address:
//
//   #denik          „Už umím říct“   the sentences of the days she finished, with her recordings,
//                                    one chapter at a time (the newest first; a row of chapter
//                                    names switches as soon as she has sentences from two)
//   #denik/opravy   „Moje opravy“    what Josefina corrected in conversation ("nem.mistakes")
//   #denik/fraze    „Fráze“          the old app's eight lessons as a phrasebook, with its quiz
//                                    (results stay in "nem.scores" in the old shape)
//
// Nothing here counts or grades: no percentages, no totals. The quiz stores its result as the
// old app did (a percentage per lesson) but shows it in words only.

import { h, icon, vazby } from './dom.js';
import { idb, mistakesApi } from '../core/store.js';
import { remove as srsRemove } from '../core/srs.js';
import { LESSONS, TIPY } from '../data/fraze.js';
import { hasVoice, sayDe, pronLine, pronSpan, primary, quoted, ico } from './day-shell.js';

const TABS = [['', 'Už umím říct'], ['opravy', 'Moje opravy'], ['fraze', 'Fráze']];

/** A lesson of the old app counts as done from this result on (as it did there). */
const DONE_FROM = 80;
const QUIZ_LENGTH = 6;

/**
 * @param {HTMLElement} root
 * @param {any} app see ARCHITEKTURA.md, section 6
 * @param {{ route?: { sub?: string } }} [ctx]
 * @returns {() => void} cleanup
 */
export function render(root, app, ctx = {}) {
  const sub = ctx.route?.sub ?? '';
  const body = h('div', { class: 'dn-body' });
  root.append(h('div', { class: 'page denik' },
    h('header', { class: 'page-head is-tab' }, h('h1', { class: 'h-title', text: 'Deník' })),
    h('nav', { class: 'seg', 'aria-label': 'Části deníku' }, TABS.map(([id, label]) => h('a', {
      href: '#denik' + (id ? '/' + id : ''), 'aria-current': id === sub ? 'page' : null, text: label,
    }))),
    body));
  const stop = sub === 'opravy' ? opravy(body, app) : sub === 'fraze' ? fraze(body, app) : vety(body, app);
  return () => { if (stop) stop(); };
}

/* ---------- small pieces ---------- */

const playPill = (app, text, label = 'Přehrát') => h('button', { type: 'button', class: 'pill', onclick: () => sayDe(app, text) }, icon('play', 'amber'), label);
const slowPill = (app, text) => h('button', { type: 'button', class: 'pill', onclick: () => sayDe(app, text, true) }, icon('slow'), 'Pomalu');

const lead = (text) => h('p', { class: 'lead', text: vazby(text) });
const emptyCard = (text, link = null) => h('div', { class: 'card dn-empty' }, icon('leaf'), lead(text), link);

/* ---------- „Už umím říct“ ---------- */

/** The chapter she looked at last (kept while the app stays open; the newest one otherwise). */
let shownChapter = 0;

function vety(body, app) {
  const voice = hasVoice(app);
  // one group per chapter she has sentences from; inside it the newest day on top
  const groups = app.chapters
    .map((chapter) => ({ chapter, days: chapter.days.filter((day) => app.progress.done?.[day.id]).reverse() }))
    .filter((group) => group.days.length);

  if (!groups.length) {
    body.append(emptyCard(
      'Sem se ti budou ukládat věty, které už umíš říct. První přibudou hned po tvé první Dnešní chvilce. Josefina už na tebe čeká.',
      h('a', { class: 'btn-quiet amber', href: '#chvilka', text: 'Na Dnešní chvilku' })));
    return null;
  }

  let alive = true;
  let player = null;
  let url = null;
  let drawn = 0;
  /** sentence id → the place for her recording buttons */
  const slots = new Map();

  function stopPlayer() {
    if (player) { try { player.pause(); } catch { /* not playing */ } player = null; }
    if (url) { URL.revokeObjectURL(url); url = null; }
  }

  /** Plays one of her recordings ({ buf, type } as day-say.js stores it; a Blob is fine too). */
  function playMine(record) {
    try { app.voice.stop(); } catch { /* nothing was speaking */ }
    stopPlayer();
    const blob = record.blob instanceof Blob ? record.blob : new Blob([record.buf], { type: record.type || 'audio/webm' });
    url = URL.createObjectURL(blob);
    player = new Audio(url);
    player.addEventListener('ended', stopPlayer, { once: true });
    player.play().catch(() => {});
  }

  const minePill = (label, aria, record) => h('button', { type: 'button', class: 'pill is-mine', 'aria-label': aria, onclick: () => playMine(record) }, icon('mic'), label);

  const sentence = (s) => {
    const mine = h('div', { class: 'dn-row dn-mine' });
    slots.set(s.id, mine);
    return h('li', { class: 'card dn-sent' },
      h('p', { class: 'dn-de', lang: 'de', text: s.de }),
      pronLine(s.pron),
      h('p', { class: 'dn-cs', text: s.cs }),
      voice ? h('div', { class: 'dn-row' }, playPill(app, s.de), slowPill(app, s.de)) : null,
      mine);
  };

  const list = h('div', { class: 'dn-chapter' });
  const tabs = groups.length > 1
    ? h('div', { class: 'dn-chapters', role: 'group', 'aria-label': 'Kapitoly' }, groups.map(({ chapter }) => h('button', {
      type: 'button', class: 'dn-chip', 'data-chapter': String(chapter.n), onclick: () => show(chapter.n),
    }, h('span', { class: 'dn-chip-n', 'aria-hidden': 'true', text: String(chapter.n) }), h('span', { text: chapter.titleCs }))))
    : null;

  /** Draws one chapter: its days and sentences, then her recordings for them. */
  function show(n) {
    const group = groups.find((g) => g.chapter.n === n) ?? groups.at(-1);
    shownChapter = group.chapter.n;
    const mine = ++drawn;
    stopPlayer();
    slots.clear();
    for (const chip of tabs?.children ?? []) chip.setAttribute('aria-pressed', String(chip.dataset.chapter === String(shownChapter)));
    list.replaceChildren(...group.days.map((day) => h('section', { class: 'sec dn-day' },
      h('h2', { class: 'h-sec' },
        h('span', { class: 'dn-no', text: `${day.n}. den` }),
        day.titleCs),
      h('ul', { class: 'dn-list' }, (day.sentences ?? []).map(sentence)))));
    recordings(mine);
  }

  body.append(lead('Tohle všechno už jsi řekla německy. Kdykoli si to tu můžeš poslechnout a zkusit znovu.'), tabs, list);
  show(shownChapter);

  // her own recordings, when there are any: the first one she ever made and the latest one
  async function recordings(mine) {
    const current = () => alive && mine === drawn;
    const keys = new Set(await idb.keys('rec'));
    for (const [sid, slot] of [...slots]) {
      if (!current()) return;
      const first = keys.has(`${sid}|first`) ? await idb.get('rec', `${sid}|first`) : null;
      const last = keys.has(`${sid}|last`) ? await idb.get('rec', `${sid}|last`) : null;
      const usable = (r) => Boolean(r && (r.buf || r.blob));
      if (!current()) return;
      if (usable(first) && usable(last) && first.at !== last.at) {
        slot.append(
          minePill('Dřív', 'Moje první nahrávka', first),
          minePill('Dnes', 'Moje poslední nahrávka', last));
      } else if (usable(last) || usable(first)) {
        slot.append(minePill('Moje nahrávka', 'Moje nahrávka', usable(last) ? last : first));
      }
    }
  }

  return () => { alive = false; stopPlayer(); };
}

/* ---------- „Moje opravy“ ---------- */

function opravy(body, app) {
  const api = mistakesApi(app.store);
  const voice = hasVoice(app);

  function forget(m) {
    const at = api.list().findIndex((x) => x.at === m.at && x.was === m.was && x.now === m.now);
    if (at >= 0) api.remove(at);
    if (m.at != null) { srsRemove(app.srs, `m:${m.at}`); app.saveSrs(); }   // it no longer comes back in review
    draw();
  }

  function draw() {
    const list = api.list();
    body.replaceChildren(lead('Věty, které ti Josefina v rozhovoru opravila. Přečti si je nahlas a příště to zkus říct takhle.'));
    if (!list.length) {
      body.append(emptyCard('Zatím tu nic není, a je to tak v pořádku. Opravy se tu objeví, až si budeš s Josefinou povídat.'));
      return;
    }
    body.append(h('ul', { class: 'dn-list' }, list.map((m) => h('li', { class: 'card dn-fix' },
      h('p', { class: 'dn-label', text: 'Řekla jsi' }),
      h('p', { class: 'dn-was', lang: 'de', text: String(m.was ?? '') }),
      h('p', { class: 'dn-label', text: 'Lépe takto' }),
      h('p', { class: 'dn-de', lang: 'de', text: String(m.now ?? '') }),
      m.why ? h('p', { class: 'dn-cs', text: String(m.why) }) : null,
      h('div', { class: 'dn-row' },
        voice && m.now ? playPill(app, m.now) : null,
        h('button', { type: 'button', class: 'btn-quiet', 'aria-label': `Už to umím, smazat opravu: ${m.now}`, onclick: () => forget(m) }, icon('tick'), 'Už to umím'))))));
  }

  draw();
  return null;
}

/* ---------- „Fráze“ ---------- */

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function fraze(body, app) {
  const voice = hasVoice(app);
  /** "nem.scores" as the old app keeps it: { lessonId: percent }. */
  const readScores = () => {
    const saved = app.store.get('scores', {});
    return saved !== null && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  };
  let lesson = null;
  let quiz = null;

  const backBtn = (label, onclick) => h('button', { type: 'button', class: 'btn-quiet fr-back', onclick }, icon('back'), label);

  function draw() {
    body.replaceChildren(...(quiz ? quizView() : lesson ? lessonView() : listView()).filter(Boolean));
  }
  function go(next) {
    next();
    draw();
    window.scrollTo(0, 0);
  }

  function listView() {
    const scores = readScores();
    return [
      lead('Osm okruhů frází po ruce, kdykoli je potřebuješ. Poslechni si je a zkus si krátký test.'),
      h('ol', { class: 'fr-list' }, LESSONS.map((l, i) => {
        const sc = Number(scores[l.id]);
        const tried = Object.hasOwn(scores, l.id) && Number.isFinite(sc);
        const done = tried && sc >= DONE_FROM;
        return h('li', null, h('button', { type: 'button', class: 'card fr-lesson', onclick: () => go(() => { lesson = l; }) },
          h('span', { class: 'fr-n', 'aria-hidden': 'true', text: String(i + 1) }),
          h('span', { class: 'fr-t' }, h('b', { text: l.title }), h('small', { lang: 'de', text: l.sub })),
          h('span', { class: 'fr-state' + (done ? ' is-done' : '') }, done ? icon('tick') : null, done ? 'Hotovo' : tried ? 'Vyzkoušeno' : `${l.p.length} frází`)));
      })),
    ];
  }

  function lessonView() {
    const l = lesson;
    return [
      backBtn('Všechny okruhy', () => go(() => { lesson = null; })),
      h('h2', { class: 'h-sec', text: l.title }),
      h('div', { class: 'card fr-tip' }, h('p', { class: 't-label', text: 'Tip' }), h('p', { text: TIPY[l.id] ?? l.tip })),
      h('ul', { class: 'fr-phrases' }, l.p.map(([de, cs, pron]) => h('li', null,
        voice ? h('button', { type: 'button', class: 'fr-play', 'aria-label': `Přehrát: ${de}`, onclick: () => sayDe(app, de) }, icon('play')) : null,
        h('div', { class: 'fr-tx' },
          h('p', { class: 'dn-de', lang: 'de', text: de }),
          pronLine(pron),
          h('p', { class: 'dn-cs', text: cs }))))),
      primary('Vyzkoušet se', () => startQuiz(l)),
    ];
  }

  /* the old app's quiz: up to six phrases, „how do you say it in German“, four options */
  function startQuiz(l) {
    go(() => { quiz = { l, items: shuffle(l.p).slice(0, Math.min(QUIZ_LENGTH, l.p.length)), i: 0, right: 0, picked: null, opts: null, saved: false }; });
  }

  function quizView() {
    const q = quiz;
    const l = q.l;
    const back = backBtn(l.title, () => go(() => { quiz = null; }));

    if (q.i >= q.items.length) {
      const pct = Math.round((q.right / q.items.length) * 100);
      if (!q.saved) {                       // exactly as the old app: only a better result is kept
        q.saved = true;
        const scores = readScores();
        if (pct > (Number(scores[l.id]) || 0)) { scores[l.id] = pct; app.store.set('scores', scores); }
      }
      const good = pct >= DONE_FROM;
      return [
        back,
        h('div', { class: 'card fr-result' },
          h('h2', { class: 'h-sec', text: good ? 'Výborně!' : 'Ještě jednou a půjde to' }),
          h('p', { class: 'fr-count', role: 'status', text: `${q.right} z ${q.items.length} správně` }),
          lead(good
            ? 'Tenhle okruh máš zvládnutý. Kdykoli se k němu můžeš vrátit.'
            : 'Projdi si fráze ještě jednou a zkus to znovu. V klidu, nikam nespěcháme.'),
          h('div', { class: 'row' },
            h('button', { type: 'button', class: 'btn-quiet', text: 'Zkusit znovu', onclick: () => startQuiz(l) }),
            h('button', { type: 'button', class: 'btn-quiet', text: 'Zpět na fráze', onclick: () => go(() => { quiz = null; }) }))),
      ];
    }

    const item = q.items[q.i];
    if (!q.opts) q.opts = shuffle([item, ...shuffle(l.p.filter((x) => x !== item && x[0] !== item[0])).slice(0, 3)]);
    const answered = q.picked != null;
    const shown = answered ? q.opts.filter((o) => o === item || o === q.picked) : q.opts;
    const choices = h('div', { class: 'choices' }, shown.map((o) => {
      const b = h('button', { type: 'button', class: 'choice' },
        h('span', { class: 'ger', lang: 'de', text: quoted(o[0]) }),
        pronSpan(o[2]));
      if (answered) {
        b.disabled = true;
        if (o === item) b.classList.add('is-right'); else if (o === q.picked) b.classList.add('is-off');
      }
      b.addEventListener('click', () => {
        if (q.picked != null) return;
        q.picked = o;
        if (o === item) q.right += 1;
        sayDe(app, item[0]);
        draw();
        const next = body.querySelector('.fr-next');
        if (next) { next.focus({ preventScroll: true }); next.scrollIntoView({ block: 'nearest' }); }
      });
      return b;
    }));
    const ok = q.picked === item;
    const next = primary(q.i + 1 < q.items.length ? 'Další' : 'Vyhodnotit', () => go(() => { q.i += 1; q.picked = null; q.opts = null; }), { cls: 'fr-next' });
    return [
      back,
      h('p', { class: 'eyebrow', text: `Otázka ${q.i + 1} z ${q.items.length}` }),
      lead('Jak se řekne německy:'),
      h('p', { class: 'fr-q', text: item[1] }),
      choices,
      answered
        ? h('p', { class: 'd-note' + (ok ? ' is-ok' : ''), role: 'status' }, ok ? ico('tick') : null,
          h('span', { text: ok ? 'Ano, přesně tak.' : `Skoro. Správně je ${quoted(item[0])}` }))
        : null,
      answered && voice ? h('div', { class: 'dn-row' }, playPill(app, item[0]), slowPill(app, item[0])) : null,
      answered ? next : null,
    ];
  }

  draw();
  return null;
}
