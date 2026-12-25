// The daily session („Dnešní chvilka“) and its relatives:
//
//   #chvilka               five steps: Scéna · Věty · Rozhovor · Opakování · Závěr (resumable)
//   #chvilka?mode=quick    „Jen 2 minuty“: review cards only, the story does not move
//   #chvilka?mode=listen   „Jen poslouchám“: the scene and known sentences, hands-free
//   #rozhovor              „Zavolat Josefině“: the free conversation
//
// The steps live in day-*.js; this file decides what to show and keeps progress.cur up to date
// (saved after every step and every position inside a step). All logic comes from js/core/.

import { h, vazby } from './dom.js';
import { buildDay, buildQuick, REVIEW_LIMIT } from '../core/session.js';
import { allDayIds, nextDayId, fillMem } from '../core/content.js';
import { mistakesApi } from '../core/store.js';
import { mapPlaces, restCs } from '../core/shell.js';
import { kulisaDne } from '../data/obrazy.js';
import { STEPS, nextStep } from './day-logic.js';
import { createShell, primary, linkBtn } from './day-shell.js';
import { sceneStep } from './day-scene.js';
import { playCards, sentencesStep } from './day-cards.js';
import { talkStep, freeTalk } from './day-talk.js';
import { closingStep, rewardBlock } from './day-closing.js';
import { listenMode } from './day-listen.js';

/** Item rewards she was already asked about since the page loaded (asked once per visit). */
const askedItems = new Set();

/**
 * @param {HTMLElement} root
 * @param {any} app see ARCHITEKTURA.md, section 6
 * @param {{ route?: { name: string, params: Record<string, string> } }} [ctx]
 * @returns {() => void} cleanup
 */
export function render(root, app, ctx = {}) {
  const route = ctx.route ?? { name: 'chvilka', params: {} };
  if (route.name === 'rozhovor') return freeTalk(root, app);
  if (route.params?.mode === 'quick') return quickMode(root, app);
  if (route.params?.mode === 'listen') return listenMode(root, app);
  return dailySession(root, app, { boot: ctx.boot === true });
}

/* ---------- shared ---------- */

const dayById = (app, id) => app.chapters.find((c) => c.daysById[id]) ?? null;

/** What session.js needs to know to build cards. */
function sessionCtx(app) {
  let canSpeak = false;
  try { canSpeak = Boolean(app.voice.caps().canRecord); } catch { /* no microphone */ }
  return {
    progress: app.progress, srs: app.srs, mistakes: mistakesApi(app.store).list(), today: app.today(),
    caps: { canSpeak }, sentencesById: app.sentencesById, mem: app.mem,
  };
}

/**
 * {mem:…} tokens filled from what Josefina remembers. Czech text also gets its one-letter
 * prepositions tied to the next word, so that no line of the story ends in „v“ or „a“.
 */
function filler(app) {
  const defs = Object.assign({}, ...app.chapters.map((c) => c.memoryByKey));
  return (text, field = 'cs') => {
    const out = fillMem(text, app.mem, field, defs);
    return field === 'cs' ? vazby(out) : out;
  };
}

/* ---------- the daily session ---------- */

function dailySession(root, app, { boot = false } = {}) {
  const order = allDayIds(app.chapters);
  const done = app.progress.done ?? {};

  // She was looking at a day's closing when the page was loaded again (a reload, or the phone
  // put the tab to sleep): today she gets that closing back with its reward, not the next day's
  // first scene. Any other time a closing she left behind is simply over.
  const left = app.progress.cur;
  if (left?.step === 'closing' && done[left.dayId]) {
    const chapter = dayById(app, left.dayId);
    if (boot && chapter && done[left.dayId].at === app.today()) return closingAgain(root, app, chapter, chapter.daysById[left.dayId]);
    app.progress.cur = null;
    app.save();
  }

  // an item she earned but has not chosen yet (she left the closing early): ask before going on
  const owed = order.find((id) => {
    const reward = dayById(app, id)?.daysById[id].closing?.reward;
    return done[id] && reward?.type === 'item' && !app.progress.items?.[reward.id] && !askedItems.has(reward.id);
  });
  if (owed) return owedItem(root, app, dayById(app, owed).daysById[owed]);

  const cur = app.progress.cur;
  const curValid = cur && dayById(app, cur.dayId) && !done[cur.dayId];
  const dayId = curValid ? cur.dayId : nextDayId(order, app.progress);
  if (!dayId) return allDone(root, app);

  const chapter = dayById(app, dayId);
  const day = chapter.daysById[dayId];
  const plan = buildDay(day, sessionCtx(app));
  const shell = createShell(root, app);
  const fill = filler(app);
  let step = curValid && STEPS.includes(cur.step) ? cur.step : 'scene';
  let stop = null;
  let alive = true;
  let turnNo = 0;

  const env = {
    app, shell, day, chapter, plan, fill,
    /** Remembers where she is inside the current step. */
    mark(pos) {
      if (step === 'closing') return;   // completeDay has cleared the cursor: the day is done
      app.progress.cur = { dayId, step, pos: Number.isInteger(pos) && pos > 0 ? pos : 0 };
      app.save();
    },
  };

  function halt() {
    if (stop) { try { stop(); } catch { /* a step that fails to tidy up must not block the next */ } stop = null; }
    try { app.voice.stop(); } catch { /* nothing was speaking */ }
  }

  function go(name, pos = 0) {
    halt();
    step = name;
    const mine = ++turnNo;
    shell.setStep(step);
    env.mark(pos);
    // a step may finish while it is still being started (nothing left to show): move on only
    // after its cleanup has been stored, and only once
    const next = () => Promise.resolve().then(() => {
      if (!alive || mine !== turnNo) return;
      const after = nextStep(step, plan);
      if (after) go(after); else app.go('mesto');
    });
    if (step === 'scene') stop = sceneStep(env, pos, next);
    else if (step === 'sentences') { cardFrame(); stop = sentencesStep(env, pos, next); }
    else if (step === 'games') { cardFrame(); stop = playCards(env, plan.games, { start: pos, onPos: env.mark, done: next }); }
    else if (step === 'talk') stop = talkStep(env, pos, next);
    else if (step === 'review') {
      // `pos`: the review cards she had already seen when the page was loaded again. The plan
      // is built anew then (what she answered is no longer due), so without this count every
      // reload would hand her a fresh half dozen.
      cardFrame();
      const left = reviewLeft().slice(0, Math.max(0, REVIEW_LIMIT - pos));
      stop = playCards(env, left, { onPos: (p) => env.mark(pos + p), done: next });
    }
    else stop = closingStep(env);
  }

  function cardFrame() {
    shell.setFrame('low');
    shell.setStill(kulisaDne(day.id));
  }

  /** Review cards she has not answered today (so a resumed session never asks one twice). */
  function reviewLeft() {
    const today = app.today();
    return plan.review.filter((card) => app.srs[card.sid ?? card.mid]?.last !== today);
  }

  if (step === 'review' && !plan.review.length) step = 'closing';
  go(step, curValid ? cur.pos : 0);

  return () => { alive = false; halt(); shell.destroy(); };
}

/** The closing of a day she has already finished today (see dailySession). */
function closingAgain(root, app, chapter, day) {
  const shell = createShell(root, app);
  shell.setStep('closing');
  const stop = closingStep({ app, shell, day, chapter, fill: filler(app) });
  return () => { stop(); shell.destroy(); };
}

/** Everything written is finished: a warm word and the ways to keep going. */
function allDone(root, app) {
  const shell = createShell(root, app, { label: 'Dnešní chvilka' });
  const rest = restCs(mapPlaces(app.world?.mapa, app.chapters, app.progress));
  shell.setFrame('tall');
  shell.setStill('josefina');
  shell.setScript(
    h('h1', { class: 'h-title d-title', text: rest.title }),
    h('p', { class: 'lead d-lead', text: vazby(rest.long) }));
  shell.setTurn(
    primary('Zopakovat si', () => app.go('chvilka?mode=quick')),
    h('div', { class: 'd-links' }, linkBtn('Zpět do městečka', () => app.go('mesto'))));
  return () => shell.destroy();
}

/** The item of a finished day that still waits for her choice. */
function owedItem(root, app, day) {
  const reward = day.closing.reward;
  askedItems.add(reward.id);
  const shell = createShell(root, app, { label: 'Dnešní chvilka' });
  shell.setFrame('low');
  shell.setStill('byt');
  shell.setScript(
    h('p', { class: 'eyebrow d-eyebrow', text: 'Ještě než začneme' }),
    h('p', { class: 'd-narr', text: 'Minule sis nestihla vybrat, co si dáš do bytu. Josefina to pro tebe schovala.' }),
    rewardBlock(app, reward));
  let inner = null;   // the session that follows is drawn into the same root; its cleanup replaces this one
  shell.setTurn(primary('Pokračovat', () => { shell.destroy(); inner = dailySession(root, app); }));
  return () => { if (inner) inner(); else shell.destroy(); };
}

/* ---------- „Jen 2 minuty“ ---------- */

function quickMode(root, app) {
  const shell = createShell(root, app, { label: 'Jen 2 minuty' });
  const nextId = nextDayId(allDayIds(app.chapters), app.progress);
  const nextDay = nextId ? dayById(app, nextId).daysById[nextId] : null;
  const { cards, taste } = buildQuick(sessionCtx(app), nextDay);
  const home = () => app.go('mesto');
  let stop = null;

  shell.setFrame('low');
  shell.setStill('josefina');

  function thanks() {
    shell.setFrame('tall');
    shell.setScript(
      h('p', { class: 'd-narr', text: vazby(taste
        ? 'To byla malá ochutnávka. Celý první den na tebe počká, až budeš mít chvilku.'
        : 'Díky, že sis našla chvilku. I dvě minuty se počítají.') }));
    shell.setTurn(primary('Zpět do městečka', home));
  }

  if (!cards.length) {
    shell.setFrame('tall');
    shell.setScript(h('p', { class: 'd-narr', text: vazby('Zatím tu není co opakovat. Stačí prožít první den a příště tu na tebe budou čekat tvoje věty.') }));
    shell.setTurn(primary('Zpět do městečka', home));
  } else {
    const marked = cards.map((card) => (card.kind === 'intro' ? { ...card, eyebrow: 'Ochutnávka' } : card));
    stop = playCards({ app, shell }, marked, { done: thanks });
  }
  return () => { if (stop) stop(); try { app.voice.stop(); } catch { /* nothing was speaking */ } shell.destroy(); };
}
