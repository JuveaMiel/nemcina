// Boot: take over keys from the address, load progress and content, then let the hash router
// show one screen at a time. Screen modules are loaded on demand: `render(root, app, ctx)`
// draws into `root` and may return a cleanup function. On the very first visit the town is
// preceded by a short welcome (js/ui/uvod.js, shown once: progress.intro).

import { store, importKeysFromLocation, loadProgress, saveProgress, dayKey } from './core/store.js';
import { indexChapter } from './core/content.js';
import { parseRoute, IMMERSIVE } from './core/shell.js';
import * as voice from './core/voice.js';
import { applyAmbience } from './ui/vzhled.js';
import { h, icon } from './ui/dom.js';

/** The written chapters, in order. A new chapter is one more file here. */
const CHAPTER_FILES = ['kapitola-1.json', 'kapitola-2.json', 'kapitola-3.json', 'kapitola-4.json'];

/* 1. Keys handed over by QR code: before anything else reads the address or the store. */
const keysImported = importKeysFromLocation(store, window.location, window.history);

const root = document.getElementById('app');
const tabs = document.getElementById('tabs');

/** What the session knows beyond `app`; handed to screens as the third argument. */
const session = { gapDays: 0, keysImported };

/** @type {any} filled by boot() */
let app = null;
/** @type {(() => void) | null} */
let cleanup = null;
let showSeq = 0;
/** True until the first screen of this page load has been shown. */
let firstShow = true;

boot();

async function boot() {
  applyAmbience();
  voice.installUnlock();

  /* 2. progress */
  const today = dayKey(new Date());
  const { progress, gapDays } = loadProgress(store, today);
  session.gapDays = gapDays;

  /* 3. content */
  let world, mapa, chapters;
  try {
    [world, mapa, ...chapters] = await Promise.all([
      loadJson('svet.json'),
      loadJson('mapa-cesty.json').catch(() => null),   // the map falls back to its eight built-in places
      ...CHAPTER_FILES.map(loadJson),
    ]);
  } catch {
    showLoadError();
    return;
  }
  chapters = chapters.map(indexChapter).sort((a, b) => a.n - b.n);
  const sentencesById = Object.assign({}, ...chapters.map((chapter) => chapter.sentencesById));

  /* 4. the app object every screen gets (ARCHITEKTURA.md, section 6) */
  const srs = plainObject(store.get('lin.srs', {}));
  const savedMem = store.get('lin.mem', []);
  app = {
    store,
    progress,
    save: () => saveProgress(store, app.progress),
    srs,
    saveSrs: () => store.set('lin.srs', app.srs),
    mem: Array.isArray(savedMem) ? savedMem : [],
    world: { ...world, mapa },
    chapters,
    sentencesById,
    go: (hash) => { window.location.hash = '#' + String(hash ?? '').replace(/^#/, ''); },
    voice: voice.appVoice,
    today: () => dayKey(new Date()),
  };

  /* 5. ambience follows the clock */
  setInterval(applyAmbience, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) applyAmbience(); });

  /* 6. router */
  window.addEventListener('hashchange', show);
  await show();

  registerServiceWorker();
}

async function loadJson(name) {
  const res = await fetch('./data/' + name);
  if (!res.ok) throw new Error(name + ' ' + res.status);
  return res.json();
}

const plainObject = (x) => (x !== null && typeof x === 'object' && !Array.isArray(x) ? x : {});

/* ---------- router ---------- */

async function show() {
  // a late key link (the app was already open in this tab): import, then land on Settings
  if (window.location.hash.startsWith('#klice=')) {
    session.keysImported = importKeysFromLocation(store, window.location, window.history) || session.keysImported;
  }
  const route = parseRoute(window.location.hash);
  if (route.rewrite) {
    try { window.history.replaceState(null, '', window.location.pathname + window.location.search + route.canonical); } catch { /* keep the old address */ }
  }

  // a new version arrived while she was in a session: load it now that she is out of it
  if (reloadWhenIdle && !IMMERSIVE.includes(route.name)) { window.location.reload(); return; }

  // the very first visit: the welcome stands in for the town, once
  const welcome = route.name === 'mesto' && app.progress.intro !== true;
  const moduleName = welcome ? 'uvod' : route.module;

  const seq = ++showSeq;
  if (cleanup) { try { cleanup(); } catch { /* a screen that fails to tidy up must not block the next one */ } cleanup = null; }
  voice.stop();

  document.body.dataset.route = route.name;
  delete document.body.dataset.immersive;
  for (const tab of tabs.querySelectorAll('a')) {
    if (tab.dataset.tab === route.name) tab.setAttribute('aria-current', 'page'); else tab.removeAttribute('aria-current');
  }

  let mod = null;
  try {
    mod = await import(`./ui/${moduleName}.js`);
  } catch (err) {
    // The screen is not written yet (or failed to load): say so kindly, never a blank page.
    console.info(`[lindenau] obrazovka ${moduleName}.js zatím není k dispozici:`, err?.message ?? err);
  }
  if (seq !== showSeq) return;

  root.replaceChildren();
  window.scrollTo(0, 0);
  if (!mod || typeof mod.render !== 'function') { showPlaceholder(); return; }

  // boot: the page was loaded straight into this address (a reload, or the phone woke a sleeping tab)
  const ctx = { route: { name: route.name, sub: route.sub, params: route.params }, gapDays: session.gapDays, keysImported: session.keysImported, boot: firstShow };
  firstShow = false;
  if (welcome) ctx.done = () => { app.progress.intro = true; app.save(); show(); };
  if (route.name === 'nastaveni') session.keysImported = false;   // the confirmation is shown once
  try {
    if (welcome || IMMERSIVE.includes(route.name)) document.body.dataset.immersive = '';
    cleanup = mod.render(root, app, ctx) || null;
  } catch (err) {
    console.error(err);
    delete document.body.dataset.immersive;
    root.replaceChildren();
    showPlaceholder('Tady se něco pokazilo', 'Zkus to prosím za chvilku znovu. O nic jsi nepřišla, všechno zůstalo uložené.');
  }
}

function backHome() {
  if (parseRoute(window.location.hash).name === 'mesto') show(); else window.location.hash = '#mesto';
}

function showPlaceholder(title = 'Tahle část se právě staví.', text = 'Brzy tu bude otevřeno. Zatím se můžeš vrátit do městečka.') {
  root.replaceChildren(h('section', { class: 'placeholder' },
    icon('leaf'),
    h('h1', { class: 'h-title', text: title }),
    h('p', { class: 'lead', text }),
    h('button', { type: 'button', class: 'btn-primary', onclick: backHome }, h('span', { text: 'Zpět do Městečka' })),
  ));
}

function showLoadError() {
  root.replaceChildren(h('section', { class: 'placeholder' },
    icon('leaf'),
    h('h1', { class: 'h-title', text: 'Lindenau se nepodařilo načíst' }),
    h('p', { class: 'lead', text: 'Nejspíš jen vypadlo připojení. Zkus to prosím znovu.' }),
    h('button', { type: 'button', class: 'btn-primary', onclick: () => window.location.reload() }, h('span', { text: 'Zkusit znovu' })),
  ));
}

/* ---------- offline ---------- */

/** A newer version took over while a session was running: reload as soon as she leaves it. */
let reloadWhenIdle = false;

/**
 * Registers ./sw.js (the versioned offline copy of the app). When a newer version takes over,
 * the page reloads once to run it, but never in the middle of a session or a call. Whenever
 * the app comes back to the front it looks for a newer version.
 */
async function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(window.location.protocol)) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;                       // the first install: nothing older is running
    if (document.body.dataset.immersive !== undefined) reloadWhenIdle = true; else window.location.reload();
  });
  try {
    const reg = await navigator.serviceWorker.register('./sw.js');
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  } catch { /* offline, blocked or not there: the app works without it */ }
}
