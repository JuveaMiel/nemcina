// What the UI plays: turns the content (kapitola-N.json, svet.json) and the stored state
// (nem.lin, nem.lin.srs, nem.lin.mem, nem.mistakes) into cards, playlists and greetings, and
// writes the results of a finished day back into the state objects it is given.
//
// Pure logic: no DOM, no clock, no storage. Randomness comes only from the `rnd` that the
// caller passes in (rng.js), days are "YYYY-MM-DD" arguments.

import { add, answer, cardKind, due, pickReview } from './srs.js';
import { distractors, fillMem, norm, sceneSoFar } from './content.js';
import { mulberry32, pick, seedFrom, shuffled } from './rng.js';
import { addDays } from './store.js';

/**
 * @typedef {import('./content.js').Sentence} Sentence
 * @typedef {import('./content.js').Day} Day
 * @typedef {import('./content.js').Beat} Beat
 * @typedef {import('./srs.js').Srs} Srs
 * @typedef {{ was: string, now: string, why: string, at: number }} Mistake
 * @typedef {{ kind: "listen" | "meaning", sid: string, de: string, cs: string, pron: string,
 *             options: string[], answer: number }} ChoiceCard
 * @typedef {{ kind: "build", sid: string, de: string, cs: string, pron: string, cueCs: string,
 *             tiles: string[], solution: string[] }} BuildCard
 * @typedef {{ kind: "pick", sid: string, de: string, cs: string, pron: string, cueCs: string,
 *             options: string[], answer: number }} PickCard
 * @typedef {{ kind: "reply", de: string, cs: string, pron: string, who: string,
 *             options: { de: string, cs: string, pron: string, ok: boolean,
 *                        whyCs: string | null }[] }} ReplyCard
 * @typedef {{ kind: "say", sid: string, de: string, cs: string, pron: string, cueCs: string }} SayCard
 * @typedef {{ kind: "fix", mid: string, was: string, now: string, why: string,
 *             options: string[], answer: number }} FixCard
 * @typedef {{ kind: "intro", sid: string, de: string, cs: string, pron: string }} IntroCard
 * @typedef {ChoiceCard | BuildCard | PickCard | ReplyCard | SayCard | FixCard} Card
 * @typedef {{ progress: object, srs: Srs, mistakes?: Mistake[], today: string,
 *             caps?: { canSpeak?: boolean }, sentencesById: Record<string, Sentence>,
 *             rnd?: () => number, mem?: object[] }} Ctx
 * @typedef {{ type: "narr", cs: string, who?: string }
 *           | { type: "line", who: string, de: string, cs: string, pron: string }
 *           | { type: "pause", ms: number }
 *           | { type: "sentence", sid: string, de: string, cs: string }} ListenItem
 */

const arr = (x) => (Array.isArray(x) ? x : []);
const isText = (x) => typeof x === 'string' && x.trim() !== '';
const text = (x) => (typeof x === 'string' ? x : '');
const isMistakeId = (id) => id.startsWith('m:');

/** The caller's generator, or a repeatable one when none was passed. */
const rndOf = (rnd, seed) => (typeof rnd === 'function' ? rnd : mulberry32(seedFrom(seed)));

/* ---------- cards ---------- */

/** A "pick one of the texts" card: the right text of `field` among the wrong ones. */
function choiceCard(kind, s, field, wrong, rnd) {
  const right = s[field];
  const taken = new Set([norm(right)]);
  const all = [right];
  for (const w of arr(wrong)) {
    if (!isText(w) || taken.has(norm(w))) continue;
    taken.add(norm(w));
    all.push(w);
  }
  const options = shuffled(all, rnd);
  return { kind, sid: s.id, de: s.de, cs: s.cs, pron: text(s.pron), options, answer: options.indexOf(right) };
}

/**
 * The tiles of a build card in a mixed order. With three or more different tiles they never
 * start with the solution itself, so she never just taps them left to right.
 */
function mixTiles(solution, extras, rnd) {
  const all = [...solution, ...extras];
  let tiles = shuffled(all, rnd);
  if (new Set(all).size < 3) return tiles;
  const solved = (t) => solution.every((chunk, i) => t[i] === chunk);
  for (let i = 0; i < 6 && solved(tiles); i++) tiles = shuffled(all, rnd);
  for (let i = 1; i < all.length && solved(tiles); i++) tiles = [...tiles.slice(1), tiles[0]];
  return tiles;
}

/** A chunk that is a word (has a letter or a digit), not just „…“ or a dash. */
const isWord = (chunk) => isText(chunk) && /[\p{L}\p{N}]/u.test(chunk);

/**
 * The tiles a sentence is built from: its chunks, except that a chunk without any letter (the
 * „…“ of „Ich heiße …“) stays on the tile of the word before it. A tile of three dots would
 * only puzzle her.
 * @param {Sentence} s
 * @returns {string[]}
 */
export function tilesOf(s) {
  const out = [];
  for (const chunk of arr(s?.chunks).filter(isText)) {
    if (out.length && !isWord(chunk)) out[out.length - 1] += ' ' + chunk; else out.push(chunk);
  }
  return out;
}

function buildCard(s, extras, rnd) {
  const solution = tilesOf(s);
  return {
    kind: 'build', sid: s.id, de: s.de, cs: s.cs, pron: text(s.pron), cueCs: text(s.cueCs),
    tiles: mixTiles(solution, arr(extras).filter(isWord), rnd), solution,
  };
}

const sayCard = (s) => (
  { kind: 'say', sid: s.id, de: s.de, cs: s.cs, pron: text(s.pron), cueCs: text(s.cueCs) });

/** A sentence of a single chunk („Danke.“) has nothing to put in order. */
const oneChunk = (s) => tilesOf(s).length < 2;

/**
 * „Jak to řekneš?“: the situation and the Czech meaning, and she picks the German among other
 * short sentences. It stands in for the build card wherever the sentence is a single chunk:
 * "building" one tile would be no exercise at all.
 * @returns {PickCard | null} null when there is no wrong sentence to offer
 */
function pickCard(s, wrong, rnd) {
  const card = choiceCard('pick', s, 'de', wrong, rnd);
  return card.options.length >= 2 ? { ...card, cueCs: text(s.cueCs) } : null;
}

/**
 * The card for one GAME entry of a day.
 * @param {object} game a GAME from kapitola-N.json (g: listen | build | meaning | reply | say)
 * @param {Day} day the day the game belongs to (its sentences are looked up by `sid`)
 * @param {() => number} [rnd]
 * @returns {Card | null} null for an unknown game or a sentence the day does not have
 */
export function gameCard(game, day, rnd) {
  const next = rndOf(rnd, `${day?.id}|${game?.g}|${game?.sid ?? game?.de}`);
  if (game?.g === 'reply') {
    const options = arr(game.options).map((o) => (
      { de: o.de, cs: o.cs, pron: text(o.pron), ok: o.ok === true, whyCs: o.whyCs ?? null }));
    return {
      kind: 'reply', de: game.de, cs: game.cs, pron: text(game.pron), who: game.who,
      options: shuffled(options, next),
    };
  }
  const s = arr(day?.sentences).find((x) => x.id === game?.sid);
  if (!s) return null;
  switch (game.g) {
    case 'listen': return choiceCard('listen', s, 'de', game.distractors, next);
    case 'meaning': return choiceCard('meaning', s, 'cs', game.distractorsCs, next);
    // a one-chunk sentence: the "extra" tiles of such a game are whole short sentences
    case 'build': return oneChunk(s) ? pickCard(s, game.extra, next) ?? sayCard(s) : buildCard(s, game.extra, next);
    case 'say': return sayCard(s);
    default: return null;
  }
}

/** One of her own corrected sentences: which of the two is right? */
function fixCard(id, mistakes, rnd) {
  const m = arr(mistakes).find((x) => x && `m:${x.at}` === id);
  if (!m || !isText(m.was) || !isText(m.now) || norm(m.was) === norm(m.now)) return null;
  const options = shuffled([m.was, m.now], rnd);
  return { kind: 'fix', mid: id, was: m.was, now: m.now, why: text(m.why), options, answer: options.indexOf(m.now) };
}

/** A build card for review: the sentence's tiles and one tile borrowed from another sentence. */
function reviewBuild(s, pool, rnd) {
  const own = new Set(arr(s.chunks).map(norm));
  const borrowed = [];
  for (const other of arr(pool)) {
    if (other?.id === s.id) continue;
    for (const chunk of arr(other?.chunks)) {
      if (isWord(chunk) && !own.has(norm(chunk)) && !borrowed.includes(chunk)) borrowed.push(chunk);
    }
  }
  return buildCard(s, pick(borrowed, 1, rnd), rnd);
}

/**
 * The review card for one srs id.
 * A sentence gets the exercise that fits its box (srs `cardKind`); wrong answers are borrowed
 * from `pool`. A one-chunk sentence is never "built": where a build card is due it becomes a
 * pick card (Czech → German). When the pool cannot give two wrong answers the card becomes a
 * build card, and when that has a single tile, a meaning card with whatever wrong answer exists
 * (at least one).
 * @param {string} id sentence id or mistake id ("m:<at>")
 * @param {{ sentencesById: Record<string, Sentence>, srs?: Srs, mistakes?: Mistake[],
 *           pool?: Sentence[], caps?: { canSpeak?: boolean }, rnd?: () => number }} ctx
 *        pool: all sentences she has learned
 * @returns {Card | null} null when the id can no longer be resolved
 */
export function reviewCard(id, { sentencesById, srs, mistakes, pool, caps, rnd } = {}) {
  if (typeof id !== 'string') return null;
  const next = rndOf(rnd, id);
  if (isMistakeId(id)) return fixCard(id, mistakes, next);
  const s = sentencesById?.[id];
  if (!s) return null;
  const kind = cardKind(srs?.[id] ?? { box: 0, seen: 0 }, caps ?? {});
  if (kind === 'say') return sayCard(s);
  if (kind !== 'build') {
    const field = kind === 'listen' ? 'de' : 'cs';
    const wrong = distractors(s, pool, 2, field, next);
    if (wrong.length >= 2) return choiceCard(kind, s, field, wrong, next);
  }
  if (oneChunk(s)) {
    const pickOne = kind === 'build' ? pickCard(s, distractors(s, pool, 2, 'de', next), next) : null;
    if (pickOne) return pickOne;
  } else {
    const build = reviewBuild(s, pool, next);
    if (build.tiles.length >= 2) return build;
  }
  const wrong = distractors(s, pool, 2, 'cs', next);
  if (wrong.length >= 1) return choiceCard('meaning', s, 'cs', wrong, next);
  return caps?.canSpeak ? sayCard(s) : null;
}

/** The sentences she has met so far (tracked in srs and still in the content), in story order. */
function learnedSentences(srs, sentencesById) {
  return Object.keys(sentencesById ?? {}).filter((id) => srs?.[id]).map((id) => sentencesById[id]);
}

/**
 * Review cards for now: sentences from srs `pickReview`, with at most `maxFix` of her own
 * mistakes mixed in, and only mistakes whose srs item is due.
 */
function reviewCards(ctx, rnd, { limit, min, exclude = [], maxFix = 2 }) {
  const srs = ctx.srs ?? {};
  const pool = learnedSentences(srs, ctx.sentencesById);
  const fixes = [];
  for (const id of due(srs, ctx.today)) {
    if (fixes.length >= maxFix) break;
    const card = isMistakeId(id) ? fixCard(id, ctx.mistakes, rnd) : null;
    if (card) fixes.push(card);
  }
  // Mistakes are handled above; ids the content no longer has would only waste a place.
  const skip = new Set(exclude);
  for (const id of Object.keys(srs)) if (isMistakeId(id) || !ctx.sentencesById?.[id]) skip.add(id);
  const ids = pickReview(srs, ctx.today, {
    limit: limit - fixes.length, min: Math.max(0, min - fixes.length), exclude: skip,
  });
  const cards = ids
    .map((id) => reviewCard(id, { ...ctx, srs, pool, rnd }))
    .filter(Boolean);
  for (const card of fixes) cards.splice(Math.floor(rnd() * (cards.length + 1)), 0, card);
  return cards;
}

/* ---------- the day, the two-minute round, listening ---------- */

/** Review inside the daily session: at most this many cards. */
export const REVIEW_LIMIT = 6;

/**
 * Everything one story day plays, in order: scene → sentences → games → talk → review → closing.
 * Changes nothing in `ctx`.
 * @param {Day} day
 * @param {Ctx} ctx
 * @returns {{ dayId: string, scene: object, sentences: Sentence[], games: Card[], talk: object,
 *             review: Card[], closing: object }}
 */
export function buildDay(day, ctx) {
  const rnd = rndOf(ctx?.rnd, `${day.id}|${ctx?.today}`);
  const todays = arr(day.sentences).map((s) => s.id);
  const learned = learnedSentences(ctx?.srs, ctx?.sentencesById).some((s) => !todays.includes(s.id));
  return {
    dayId: day.id,
    scene: day.scene,
    sentences: day.sentences,
    games: arr(day.games).map((game) => gameCard(game, day, rnd)).filter(Boolean),
    talk: day.talk,
    review: reviewCards(ctx ?? {}, rnd, { limit: REVIEW_LIMIT, min: learned ? 3 : 0, exclude: todays }),
    closing: day.closing,
  };
}

/**
 * „Jen 2 minuty“: five review cards. Before she has learned anything it is a taste of the next
 * day instead: its first two sentences shown, then asked. The story never advances here.
 * @param {Ctx} ctx
 * @param {Day | null} [nextDay] the day she would play next (needed only for the taste)
 * @returns {{ cards: (Card | IntroCard)[], taste: boolean }}
 */
export function buildQuick(ctx, nextDay) {
  const rnd = rndOf(ctx?.rnd, `quick|${ctx?.today}`);
  if (learnedSentences(ctx?.srs, ctx?.sentencesById).length) {
    return { cards: reviewCards(ctx, rnd, { limit: 5, min: 5 }), taste: false };
  }
  const all = arr(nextDay?.sentences);
  const two = all.slice(0, 2);
  const intro = two.map((s) => ({ kind: 'intro', sid: s.id, de: s.de, cs: s.cs, pron: text(s.pron) }));
  const asked = two.map((s) => choiceCard('meaning', s, 'cs', distractors(s, all, 2, 'cs', rnd), rnd));
  return { cards: [...intro, ...asked], taste: true };
}

/** How long she gets to repeat a sentence after hearing it. */
const pauseAfter = (de) => Math.min(4000, 1200 + 80 * de.length);

/** The scene as she lived it: her stored choices, the first option where she made none. */
function livedScene(day, progress) {
  const beats = arr(day?.scene?.beats);
  const choices = { ...progress?.choices };
  let walk = sceneSoFar(beats, progress?.flags, choices);
  for (let guard = 0; walk.pending && guard < 100; guard++) {
    const first = arr(walk.pending.options)[0];
    if (!first) break;
    choices[walk.pending.id] = first.id;
    walk = sceneSoFar(beats, progress?.flags, choices);
  }
  return { list: walk.list, choices };
}

/**
 * „Jen poslouchám“: the scene of the last finished day as she lived it (the first day's scene
 * before she has finished any), then up to twelve sentences she knows, each followed by a pause.
 * {mem:…} tokens are filled in from `ctx.mem` (the "nem.lin.mem" array; the content's default
 * when nothing is remembered). No item is ever empty.
 * @param {Ctx} ctx
 * @param {{ lastDay?: Day | null, firstDay?: Day | null,
 *           memoryDefs?: Record<string, object> | object[] }} [content]
 *        lastDay: the last day she finished; memoryDefs: MEMORY definitions for `fillMem`
 * @returns {ListenItem[]}
 */
export function buildListen(ctx, { lastDay, firstDay, memoryDefs } = {}) {
  const rnd = rndOf(ctx?.rnd, `listen|${ctx?.today}`);
  const byId = ctx?.sentencesById ?? {};
  const de = (value) => fillMem(value, ctx?.mem, 'de', memoryDefs).trim();
  const cs = (value) => fillMem(value, ctx?.mem, 'cs', memoryDefs).trim();
  const pron = (value) => fillMem(value, ctx?.mem, 'pron', memoryDefs).trim();
  /** @type {ListenItem[]} */
  const list = [];
  const line = (who, source) => {
    // the reading goes along: the line is also on screen while it plays
    const item = { type: 'line', who: who || 'ty', de: de(source?.de), cs: cs(source?.cs), pron: pron(source?.pron) };
    if (item.de && item.cs) list.push(item);
  };

  const day = lastDay ?? firstDay;
  const scene = livedScene(day, ctx?.progress);
  for (const beat of scene.list) {
    if (beat.t === 'n' || beat.t === 'w') {
      const item = { type: 'narr', cs: cs(beat.cs) };
      if (beat.t === 'w' && isText(beat.who)) item.who = beat.who;
      if (item.cs) list.push(item);
    } else if (beat.t === 'l') {
      line(beat.who, beat);
    } else if (beat.t === 'say') {
      line('ty', byId[beat.sid] ?? arr(day?.sentences).find((s) => s.id === beat.sid));
    } else if (beat.t === 'c') {
      line('ty', arr(beat.options).find((o) => o.id === scene.choices[beat.id]));
    }
  }
  if (list.length) list.push({ type: 'pause', ms: 1500 });

  const srs = ctx?.srs ?? {};
  const order = Object.keys(byId);
  const learned = learnedSentences(srs, byId).sort((a, b) => (
    (srs[a.id].added < srs[b.id].added ? 1 : srs[a.id].added > srs[b.id].added ? -1 : 0)
    || order.indexOf(a.id) - order.indexOf(b.id)));
  const chosen = learned.length
    ? [...learned.slice(0, 5), ...pick(learned.slice(5), 7, rnd)]
    : arr((firstDay ?? lastDay)?.sentences).slice(0, 5);
  for (const s of chosen) {
    const item = { type: 'sentence', sid: s.id, de: de(s.de), cs: cs(s.cs) };
    if (!item.de || !item.cs) continue;
    list.push(item, { type: 'pause', ms: pauseAfter(item.de) });
  }
  return list;
}

/* ---------- writing results back ---------- */

/**
 * Marks a day as finished: `progress.done`, the five sentences into srs, the reward.
 * A postcard goes straight into `progress.postcards`. An item is handed back so the UI can ask
 * which variant she wants (then `chooseItem`). Calling it again changes nothing.
 * @param {object} progress "nem.lin", changed in place
 * @param {Srs} srs "nem.lin.srs", changed in place
 * @param {Day} day
 * @param {string} today
 * @param {string} [mode] how she played it ("full")
 * @returns {{ reward: object | null, first: boolean }} reward: the item reward still waiting
 *          for her choice; first: false when the day was already finished
 */
export function completeDay(progress, srs, day, today, mode = 'full') {
  if (!progress.done || typeof progress.done !== 'object') progress.done = {};
  const first = !progress.done[day.id];
  if (first) progress.done[day.id] = { at: today, mode };
  progress.cur = null;
  for (const s of arr(day.sentences)) add(srs, s.id, today);
  const reward = day.closing?.reward;
  if (!isText(reward?.id)) return { reward: null, first };
  if (reward.type === 'postcard') {
    if (!Array.isArray(progress.postcards)) progress.postcards = [];
    if (!progress.postcards.includes(reward.id)) progress.postcards.push(reward.id);
    return { reward: null, first };
  }
  const waiting = reward.type === 'item' && !progress.items?.[reward.id];
  return { reward: waiting ? reward : null, first };
}

/**
 * Stores which variant of a flat item she picked.
 * @param {object} progress changed in place
 * @param {string} itemId
 * @param {string} variantId
 * @returns {object} the same progress
 */
export function chooseItem(progress, itemId, variantId) {
  if (!progress.items || typeof progress.items !== 'object') progress.items = {};
  progress.items[itemId] = variantId;
  return progress;
}

/**
 * Stores her answer to a story choice and switches the flag that option sets. When she answers
 * the same choice differently later, the flag of the option she left is switched off again.
 * @param {object} progress changed in place
 * @param {Beat} beat a "c" beat
 * @param {string} optionId
 * @returns {object | null} the chosen option; null (and no change) when the beat has no such option
 */
export function applyChoice(progress, beat, optionId) {
  const option = arr(beat?.options).find((o) => o.id === optionId);
  if (!option || !isText(beat.id)) return null;
  if (!progress.choices || typeof progress.choices !== 'object') progress.choices = {};
  if (!progress.flags || typeof progress.flags !== 'object') progress.flags = {};
  progress.choices[beat.id] = optionId;
  for (const other of beat.options) {
    if (other.sets && other.sets !== option.sets) delete progress.flags[other.sets];
  }
  if (option.sets) progress.flags[option.sets] = true;
  return option;
}

/**
 * Stores what she told Josefina (one MEMORY question of the story). An earlier answer to the
 * same key is replaced.
 * @param {object[]} mem the "nem.lin.mem" array, changed in place
 * @param {import('./content.js').MemoryDef} memoryDef
 * @param {string} optionId
 * @param {string} today
 * @returns {object[]} the same array (unchanged when the definition has no such option)
 */
export function applyMemory(mem, memoryDef, optionId, today) {
  const option = arr(memoryDef?.options).find((o) => o.id === optionId);
  if (!option || !isText(memoryDef.key)) return mem;
  const entry = { key: memoryDef.key, opt: option.id, cs: option.cs, de: option.de, at: today, src: 'story' };
  const at = mem.findIndex((m) => m?.key === entry.key);
  for (let i = mem.length - 1; i > at; i--) if (mem[i]?.key === entry.key) mem.splice(i, 1);
  if (at >= 0) mem[at] = entry; else mem.push(entry);
  return mem;
}

/**
 * Records one answer in srs (cards with `sid` or `mid`; reply and intro cards are not tracked).
 * A sentence she already got wrong today stays due tomorrow: answering it right when it is
 * asked once more at the end of the round does not lift it again.
 * @param {Srs} srs changed in place
 * @param {Card | IntroCard} card
 * @param {boolean} ok
 * @param {string} today
 * @returns {boolean} true when the card should be asked once more at the end of the round
 */
export function recordAnswer(srs, card, ok, today) {
  if (!card || card.kind === 'intro') return false;
  const id = card.kind === 'reply' ? null : card.sid ?? card.mid;
  if (isText(id)) {
    const item = srs[id];
    const failedToday = Boolean(item) && item.last === today && item.bad > 0 && item.due === addDays(today, 1);
    if (!failedToday) answer(srs, id, Boolean(ok), today);
  }
  return !ok;
}

/* ---------- greeting, counts ---------- */

const TIMES = [
  { kind: 'morning', de: 'Guten Morgen!', cs: 'Dobré ráno!', pron: 'gútn morgn' },
  { kind: 'day', de: 'Guten Tag!', cs: 'Dobrý den!', pron: 'gútn ták' },
  { kind: 'evening', de: 'Guten Abend!', cs: 'Dobrý večer!', pron: 'gútn ábnt' },
];

const two = (n) => String(n).padStart(2, '0');
const usable = (line) => isText(line?.de) && isText(line?.cs) && !/\d/.test(line.cs);
const inSeason = (md, from, to) => (from <= to ? md >= from && md <= to : md >= from || md <= to);

/**
 * How Josefina greets her when the app opens. On the same day it follows the time of day;
 * after a break it is a welcome-back line (never a reproach, never a count of days); a seasonal
 * greeting whose dates contain today comes before both.
 * @param {object} world svet.json
 * @param {object} progress "nem.lin" (not needed today; kept so later greetings can use the story)
 * @param {number} gapDays whole days since the app was last opened (store `loadProgress`)
 * @param {Date} now the current moment (local time decides the part of the day)
 * @returns {{ de: string, cs: string, pron: string,
 *             kind: "seasonal" | "back" | "morning" | "day" | "evening" }}
 */
export function greeting(world, progress, gapDays, now) {
  const date = now instanceof Date ? now : new Date(now);
  const md = `${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  const say = (line, kind) => ({ de: line.de, cs: line.cs, pron: text(line.pron), kind });

  const seasonal = arr(world?.seasonal)
    .find((e) => usable(e) && isText(e.from) && isText(e.to) && inSeason(md, e.from, e.to));
  if (seasonal) return say(seasonal, 'seasonal');

  if (gapDays >= 1) {
    const band = gapDays <= 2 ? '1-2' : gapDays <= 7 ? '3-7' : '8+';
    const lines = arr(world?.welcomeBack).filter((line) => line?.gap === band && usable(line));
    if (lines.length) {
      return say(lines[seedFrom(`${date.getFullYear()}-${md}`) % lines.length], 'back');
    }
  }
  const hour = date.getHours();
  return { ...(hour < 11 ? TIMES[0] : hour >= 18 ? TIMES[2] : TIMES[1]) };
}

/**
 * How many sentences she has learned: the sentences of the days she has finished.
 * @param {object} progress
 * @param {import('./content.js').Chapter[]} chapters the written chapters
 * @returns {number}
 */
export function learnedCount(progress, chapters) {
  const done = progress?.done ?? {};
  let count = 0;
  for (const chapter of arr(chapters)) {
    for (const day of arr(chapter?.days)) if (done[day.id]) count += arr(day.sentences).length;
  }
  return count;
}
