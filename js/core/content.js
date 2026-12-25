// Reading the story content (formats: obsah/ZADANI-OBSAH.md, section 9): look-up maps, story
// branches, {mem:key} tokens, the order of days, wrong answers for review cards, and the
// validator that tools/validate-content.mjs runs over every chapter.
//
// Pure functions over plain JSON: no DOM, no clock, no storage. Nothing here changes its input.

import { mulberry32, seedFrom, shuffled } from './rng.js';

/**
 * @typedef {{ t: "n" | "l" | "w" | "say" | "c", id?: string, who?: string, de?: string, cs?: string,
 *             pron?: string, sid?: string, promptCs?: string, if?: string, ifNot?: string,
 *             options?: ChoiceOption[] }} Beat
 * @typedef {{ id: string, de: string, cs: string, pron: string, sets: string | null,
 *             then: Beat[] }} ChoiceOption
 * @typedef {{ id: string, de: string, cs: string, pron: string, cueCs: string, chunks: string[],
 *             noteCs: string | null, reg: "du" | "Sie" | "n", from: string | null }} Sentence
 * @typedef {{ key: string, askDe: string, askCs: string, askPron: string, default: string,
 *             laterCs: string,
 *             options: { id: string, de: string, cs: string, pron: string }[] }} MemoryDef
 * @typedef {{ id: string, n: number, titleCs: string, recapCs: string | null,
 *             scene: { beats: Beat[], hookCs: string }, sentences: Sentence[], games: object[],
 *             talk: object, memory: MemoryDef[], closing: object }} Day
 * @typedef {{ id: string, n: number, placeId: string, titleCs: string, days: Day[] }} Chapter
 * @typedef {Chapter & { daysById: Record<string, Day>, sentencesById: Record<string, Sentence>,
 *             memoryByKey: Record<string, MemoryDef> }} IndexedChapter
 * @typedef {{ key: string, opt?: string, de?: string, cs?: string, at?: string,
 *             src?: string }} MemEntry one entry of "nem.lin.mem"
 * @typedef {{ done?: Record<string, unknown> }} ProgressLike
 * @typedef {{ level: "error" | "warn", where: string, msg: string }} Issue
 */

const arr = (x) => (Array.isArray(x) ? x : []);
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const isText = (x) => typeof x === 'string' && x.trim() !== '';

/* ---------- look-up maps ---------- */

/**
 * A copy of the chapter with look-up maps: days by id, sentences by id, and the MEMORY
 * definitions by key (ready to pass to `fillMem`).
 * @param {Chapter} json one kapitola-N.json
 * @returns {IndexedChapter}
 */
export function indexChapter(json) {
  const daysById = {};
  const sentencesById = {};
  const memoryByKey = {};
  for (const day of arr(json?.days)) {
    daysById[day.id] = day;
    for (const s of arr(day.sentences)) sentencesById[s.id] = s;
    for (const m of arr(day.memory)) memoryByKey[m.key] = m;
  }
  return { ...json, daysById, sentencesById, memoryByKey };
}

/* ---------- story branches ---------- */

const shown = (beat, flags) =>
  (!beat.if || Boolean(flags[beat.if])) && (!beat.ifNot || !flags[beat.ifNot]);

const chosen = (beat, choices) => arr(beat.options).find((o) => o.id === choices?.[beat.id]);

/**
 * The beats that belong to this branch of the story: a beat with `if: "x"` stays only when
 * `flags.x` is truthy, one with `ifNot: "x"` only when it is not. The `then` lists inside choice
 * options are filtered the same way (choice beats are copied, the input is not changed).
 * @param {Beat[]} beats
 * @param {Record<string, boolean>} [flags]
 * @returns {Beat[]}
 */
export function visibleBeats(beats, flags) {
  const on = flags ?? {};
  return arr(beats)
    .filter((beat) => shown(beat, on))
    .map((beat) => (beat.t !== 'c' ? beat : {
      ...beat,
      options: arr(beat.options).map((o) => ({ ...o, then: visibleBeats(o.then, on) })),
    }));
}

/**
 * The scene as far as she has got: beats in reading order, with the `then` beats of every
 * choice she has made placed right after that choice. The walk stops at the first choice that
 * has no answer yet. A flag set by a choice counts from that choice on (together with `flags`).
 * @param {Beat[]} beats
 * @param {Record<string, boolean>} [flags] flags from earlier days (progress.flags)
 * @param {Record<string, string>} [choices] choice id → option id (progress.choices)
 * @returns {{ list: Beat[], pending: Beat | null, complete: boolean }}
 *          `pending` is the choice waiting for her (also the last beat of `list`)
 */
export function sceneSoFar(beats, flags, choices) {
  const live = { ...flags };
  const list = [];
  let pending = null;
  const walk = (sequence) => {
    for (const beat of arr(sequence)) {
      if (!shown(beat, live)) continue;
      list.push(beat);
      if (beat.t !== 'c') continue;
      const option = chosen(beat, choices);
      if (!option) { pending = beat; return false; }
      if (option.sets) live[option.sets] = true;
      if (!walk(option.then)) return false;
    }
    return true;
  };
  const complete = walk(beats);
  return { list, pending, complete };
}

/**
 * The flags that her choices in this scene set. Follows only the options she picked (also
 * choices nested in their `then` lists); `if` / `ifNot` play no part here.
 * @param {Beat[]} beats
 * @param {Record<string, string>} [choices] choice id → option id
 * @returns {Record<string, true>}
 */
export function flagsFromChoices(beats, choices) {
  const flags = {};
  const walk = (sequence) => {
    for (const beat of arr(sequence)) {
      const option = beat.t === 'c' ? chosen(beat, choices) : null;
      if (!option) continue;
      if (option.sets) flags[option.sets] = true;
      walk(option.then);
    }
  };
  walk(beats);
  return flags;
}

/* ---------- what Josefina remembers ---------- */

const MEM_TOKEN = /\{mem:([^{}]*)\}/g;

/** The text that stands for {mem:key}; "" when nothing is known. */
function memValue(key, mem, field, memoryDefs) {
  const def = Array.isArray(memoryDefs) ? memoryDefs.find((d) => d?.key === key) : memoryDefs?.[key];
  let entry = null; // the newest entry for this key
  for (const m of mem) {
    if (m?.key === key && (!entry || String(m.at ?? '') >= String(entry.at ?? ''))) entry = m;
  }
  const options = arr(def?.options);
  let value = options.find((o) => o.id === entry?.opt)?.[field];
  // Remembered, but the content no longer has that option: the stored German word still fits.
  if (!value && field === 'de') value = entry?.de;
  if (!value) value = options.find((o) => o.id === def?.default)?.[field];
  return typeof value === 'string' ? value : '';
}

/**
 * Replaces every {mem:key} by what she told Josefina: the remembered option's `de`, `cs` or
 * `pron`. When nothing is remembered for a key, the MEMORY definition's default option is used.
 * A key that nobody defines is dropped and the gap is closed. The result never contains "{mem:".
 * @param {string | null | undefined} text
 * @param {MemEntry[]} mem the "nem.lin.mem" array (the newest entry of a key wins)
 * @param {"de" | "cs" | "pron"} [field] "de" for German fields, "cs" for Czech ones
 * @param {Record<string, MemoryDef> | MemoryDef[]} [memoryDefs] MEMORY definitions, by key
 *        (`indexChapter(...).memoryByKey`) or as a list
 * @returns {string} "" when `text` is not a string
 */
export function fillMem(text, mem, field = 'cs', memoryDefs = {}) {
  if (typeof text !== 'string') return '';
  if (!text.includes('{mem:')) return text;
  let dropped = false;
  let out = text.replace(MEM_TOKEN, (_, key) => {
    const value = memValue(key.trim(), arr(mem), field, memoryDefs);
    if (!value) dropped = true;
    return value;
  });
  if (out.includes('{mem:')) { // a token somebody forgot to close
    out = out.replace(/\{mem:[^\s{}]*\}?/g, '');
    dropped = true;
  }
  if (!dropped) return out;
  return out.replace(/\s+([,.!?;:])/g, '$1').replace(/\s{2,}/g, ' ').trim();
}

/* ---------- the order of days ---------- */

/**
 * The ids of all written days in story order (chapters by their number, days as listed).
 * @param {Chapter[]} chapters
 * @returns {string[]}
 */
export function allDayIds(chapters) {
  return [...arr(chapters)]
    .sort((a, b) => a.n - b.n)
    .flatMap((chapter) => arr(chapter.days).map((day) => day.id));
}

/**
 * The first day she has not finished yet.
 * @param {string[]} order all written day ids in order (`allDayIds`)
 * @param {ProgressLike | null | undefined} progress
 * @returns {string | null} null when everything written is done
 */
export function nextDayId(order, progress) {
  const done = progress?.done ?? {};
  return arr(order).find((id) => !done[id]) ?? null;
}

/** The day ids of chapter `n`, from chapter objects or from a plain list of day ids. */
function dayIdsOf(n, chapters) {
  const all = arr(chapters);
  if (typeof all[0] === 'string') return all.filter((id) => id.startsWith(`k${n}d`));
  return arr(all.find((chapter) => chapter?.n === n)?.days).map((day) => day.id);
}

/**
 * Where chapter `n` stands on the journey map.
 * "unwritten": on the map but without content yet. "done": every day finished. "open": chapter
 * 1, or every day of chapter n−1 finished. Otherwise "locked" (also for a number that is not on
 * the map).
 * @param {number} n chapter number, from 1
 * @param {Chapter[] | string[]} chapters the written chapters (or all written day ids in order)
 * @param {ProgressLike | null | undefined} progress
 * @param {number} [totalChapters] how many chapters the journey map has
 * @returns {"done" | "open" | "locked" | "unwritten"}
 */
export function chapterState(n, chapters, progress, totalChapters = Infinity) {
  const done = progress?.done ?? {};
  const allDone = (ids) => ids.every((id) => done[id]);
  const ids = dayIdsOf(n, chapters);
  if (!ids.length) return n >= 1 && n <= totalChapters ? 'unwritten' : 'locked';
  if (allDone(ids)) return 'done';
  return n === 1 || allDone(dayIdsOf(n - 1, chapters)) ? 'open' : 'locked';
}

/* ---------- wrong answers for review cards ---------- */

/**
 * Text reduced to what matters when two answers are compared: lower case, ß as ss, no
 * punctuation, single spaces.
 * @param {unknown} text
 * @returns {string}
 */
export function norm(text) {
  return String(text ?? '').toLowerCase().replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/**
 * Wrong answers for a card: `n` values of `field` taken from other sentences, never the same as
 * the sentence's own value or as each other (compared with `norm`), picked from the ones closest
 * in length. Returns fewer when the pool is too small.
 * @param {Sentence} sentence the right answer
 * @param {Sentence[]} pool sentences to borrow from (may include `sentence` itself)
 * @param {number} [n]
 * @param {"de" | "cs"} [field]
 * @param {() => number} [rnd] returns numbers in [0, 1); the same generator state gives the same
 *        result. When omitted, a generator seeded by the sentence id is used.
 * @returns {string[]}
 */
export function distractors(sentence, pool, n = 2, field = 'de', rnd) {
  const own = String(sentence?.[field] ?? '');
  const taken = new Set([norm(own)]);
  const others = [];
  for (const other of arr(pool)) {
    const value = other?.[field];
    if (typeof value !== 'string' || !norm(value) || taken.has(norm(value))) continue;
    taken.add(norm(value));
    others.push(value);
  }
  const count = Math.max(0, n);
  const distance = (value) => Math.abs(value.length - own.length);
  const nearest = others.sort((a, b) => distance(a) - distance(b)).slice(0, count + 2);
  const next = typeof rnd === 'function' ? rnd : mulberry32(seedFrom(`${sentence?.id}|${field}`));
  return shuffled(nearest, next).slice(0, count);
}

/* ---------- validation ---------- */

const PRON_BAD = /[^aábcčdďeéěfghiíjklmnňoóprřsštťuúůvyýzžöü -]/gu;
const CZECH_ONLY = /[ěščřžýáíůúťďň]/giu; // letters German never has
const CZECH_MARK = /[áčďéěíňóřšťúůýž]/iu;
// No look-behind here: an older phone browser would refuse to load the whole module.
const SZ_WRONG = /(?:^|[^\p{L}])(daß|muß|mußt|kuß|fluß)(?!\p{L})/giu;
const SS_WRONG = new RegExp('(?:^|[^\\p{L}])((?:heiss|strasse|gross|fuss(?!el)|süss|weiss(?!ag)'
  + '|grüsse|gruss|draussen|ausser)\\p{L}*)', 'giu');
const MONTH_DAY = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const GAPS = ['1-2', '3-7', '8+'];

const show = (x) => JSON.stringify(x) ?? String(x);
const isGerman = (key) => key === 'de' || /De$/.test(key) || ['chunks', 'extra', 'distractors'].includes(key);
const isCzech = (key) => key === 'cs' || /Cs$/.test(key);
const isPron = (key) => key === 'pron' || /Pron$/.test(key);

/** What every check needs: the issue list and what the world defines. */
function checker(world) {
  /** @type {Issue[]} */
  const issues = [];
  const ids = (list, key) => new Set(arr(list).map((x) => x?.[key]).filter(isText));
  const names = arr(world?.cast).map((c) => c?.name).filter(isText);
  return {
    issues,
    err: (where, msg) => { issues.push({ level: 'error', where, msg }); },
    warn: (where, msg) => { issues.push({ level: 'warn', where, msg }); },
    worldOk: isObj(world),
    cast: ids(world?.cast, 'id'),
    flags: ids(world?.flags, 'id'),
    memory: new Map(arr(world?.memoryKeys).filter(isObj).map((m) => [m.key, m])),
    // whole names first, then their words, so that "Frau Lange" and "Lange" both count as names
    names: [...names, ...names.flatMap((name) => name.split(/\s+/))].sort((a, b) => b.length - a.length),
    seen: new Map(), // "kind|id" → where it was first used
    sentences: new Map(), // sentence id → { s, day: index of its day }
    n: 1, // chapter number
  };
}

/** Required non-empty text fields. */
function need(v, obj, keys, where) {
  for (const key of [].concat(keys)) {
    if (isText(obj[key])) continue;
    const absent = obj[key] == null || typeof obj[key] === 'string';
    v.err(where, absent ? `missing ${key}` : `${key} must be text`);
  }
}

function needWho(v, who, where, key = 'who') {
  if (!isText(who)) v.err(where, `missing ${key}`);
  else if (v.worldOk && !v.cast.has(who)) v.err(where, `${key} "${who}" is not in the world's cast`);
}

function needFlag(v, flag, where, key) {
  if (!isText(flag)) v.err(where, `${key} must name a flag`);
  else if (v.worldOk && !v.flags.has(flag)) v.err(where, `${key} names the unknown flag "${flag}"`);
}

function unique(v, kind, id, where) {
  const key = `${kind}|${id}`;
  if (v.seen.has(key)) v.err(where, `duplicate ${kind} "${id}" (first at ${v.seen.get(key)})`);
  else v.seen.set(key, where);
}

function textList(v, list, where, min, max, level = 'err') {
  if (!Array.isArray(list) || !list.every(isText)) return v.err(where, 'must be a list of non-empty texts');
  if (list.length < min || list.length > max) {
    v[level](where, `expected ${min} to ${max} items, found ${list.length}`);
  }
}

/** A sentence id used by a beat, a game or a talk: taught today, earlier, or in an earlier chapter. */
function checkSid(v, sid, where, dayIdx) {
  if (!isText(sid)) { v.err(where, 'missing sid'); return null; }
  const hit = v.sentences.get(sid);
  if (hit) {
    if (hit.day > dayIdx) v.err(where, `sentence "${sid}" is taught on a later day`);
    return hit.s;
  }
  const earlier = /^k(\d+)d\d+s\d+$/.exec(sid);
  if (!earlier || Number(earlier[1]) >= v.n) v.err(where, `sentence "${sid}" does not exist`);
  return null;
}

/** Wrong answers of a game: how many, none equal to the right one, none twice. */
function checkWrong(v, list, key, where, min, max, right, rightIs) {
  if (!Array.isArray(list) || !list.every(isText)) {
    return v.err(where, `${key} must be a list of non-empty texts`);
  }
  if (list.length < min || list.length > max) {
    v.err(where, `${key}: expected ${min === max ? min : `${min} or ${max}`}, found ${list.length}`);
  }
  const own = new Set(right.map(norm));
  const used = new Set();
  for (const text of list) {
    if (own.has(norm(text))) v.err(where, `${key}: ${show(text)} is ${rightIs}`);
    else if (used.has(norm(text))) v.err(where, `${key}: ${show(text)} is there twice`);
    used.add(norm(text));
  }
}

/** Answers offered to her: exactly one right, and a kind reason on every wrong one. */
function checkAnswers(v, options, where, min, max) {
  const list = arr(options);
  if (list.length < min || list.length > max) {
    v.err(where, `expected ${min} to ${max} options, found ${list.length}`);
  }
  list.forEach((o, i) => {
    const at = `${where}.options[${i}]`;
    if (!isObj(o)) return v.err(at, 'the option is not an object');
    need(v, o, ['de', 'cs'], at);
    if (typeof o.ok !== 'boolean') v.err(at, 'ok must be true or false');
    else if (!o.ok && !isText(o.whyCs)) v.err(at, 'a wrong option needs whyCs');
  });
  const right = list.filter((o) => o?.ok === true).length;
  if (right !== 1) v.err(where, `expected exactly one option with ok:true, found ${right}`);
}

function checkBeats(v, beats, where, day, stats) {
  arr(beats).forEach((beat, i) => {
    const at = `${where}[${i}]`;
    if (!isObj(beat)) return v.err(at, 'the beat is not an object');
    for (const key of ['if', 'ifNot']) if (beat[key] !== undefined) needFlag(v, beat[key], at, key);
    if (beat.if !== undefined && beat.if === beat.ifNot) {
      v.err(at, 'if and ifNot name the same flag: the beat never shows');
    }
    if (beat.t === 'n') need(v, beat, 'cs', at);
    else if (beat.t === 'w') { needWho(v, beat.who, at); need(v, beat, 'cs', at); }
    else if (beat.t === 'l') { needWho(v, beat.who, at); need(v, beat, ['de', 'cs', 'pron'], at); }
    else if (beat.t === 'say') {
      stats.active += 1;
      checkSid(v, beat.sid, at, day.idx);
      need(v, beat, 'promptCs', at);
    } else if (beat.t === 'c') {
      stats.active += 1;
      checkChoice(v, beat, at, day, stats);
    } else v.err(at, `unknown beat type ${show(beat.t)}`);
  });
}

function checkChoice(v, beat, at, day, stats) {
  const number = isText(beat.id) && beat.id.startsWith(`${day.id}c`) ? beat.id.slice(day.id.length + 1) : '';
  if (!/^[1-9]\d*$/.test(number)) {
    v.err(at, `choice id must look like "${day.id}c1", found ${show(beat.id)}`);
  }
  if (isText(beat.id)) unique(v, 'choice id', beat.id, at);
  need(v, beat, 'promptCs', at);
  const options = arr(beat.options);
  if (options.length < 2 || options.length > 3) {
    v.err(at, `a choice needs 2 or 3 options, found ${options.length}`);
  }
  const ids = new Set();
  options.forEach((o, j) => {
    const here = `${at}.options[${j}]`;
    if (!isObj(o)) return v.err(here, 'the option is not an object');
    need(v, o, ['id', 'de', 'cs', 'pron'], here);
    if (ids.has(o.id)) v.err(here, `duplicate option id "${o.id}"`);
    ids.add(o.id);
    if (o.sets !== null) needFlag(v, o.sets, here, 'sets');
    if (!Array.isArray(o.then)) v.err(here, 'then must be a list of beats (it may be empty)');
    checkBeats(v, o.then, `${here}.then`, day, stats);
  });
}

function checkScene(v, scene, where, day) {
  if (!isObj(scene)) return v.err(where, 'missing scene');
  need(v, scene, 'hookCs', where);
  const at = `${where}.beats`;
  if (!Array.isArray(scene.beats) || !scene.beats.length) return v.err(at, 'missing beats');
  const count = scene.beats.length;
  if (count < 8 || count > 14) v.warn(at, `${count} top-level beats (8 to 14 expected)`);
  const stats = { active: 0 }; // "say" and "c" beats, also inside "then" lists
  checkBeats(v, scene.beats, at, day, stats);
  if (!stats.active) v.err(at, 'no "say" or "c" beat: she would only be reading');
}

function checkSentence(v, s, where, day, maxWords) {
  if (!isObj(s)) return v.err(where, 'the sentence is not an object');
  const id = /^(.+)s[1-5]$/.exec(isText(s.id) ? s.id : '');
  if (!id || id[1] !== day.id) {
    v.err(where, `sentence id must be "${day.id}s1" to "${day.id}s5", found ${show(s.id)}`);
  }
  if (isText(s.id)) unique(v, 'sentence id', s.id, where);
  need(v, s, ['de', 'cs', 'pron', 'cueCs'], where);
  if (!Array.isArray(s.chunks) || !s.chunks.length || !s.chunks.every(isText)) {
    v.err(where, 'chunks must be a non-empty list of tiles');
  } else if (s.chunks.join(' ') !== s.de) {
    v.err(where, `chunks join to ${show(s.chunks.join(' '))}, but de is ${show(s.de)}`);
  }
  if (!['du', 'Sie', 'n'].includes(s.reg)) {
    v.err(where, `reg must be "du", "Sie" or "n", found ${show(s.reg)}`);
  }
  for (const key of ['noteCs', 'from']) {
    if (s[key] !== null && !isText(s[key])) v.err(where, `${key} must be text or null`);
  }
  const words = isText(s.de) ? s.de.trim().split(/ +/).length : 0;
  if (words > maxWords) {
    v.err(where, `${words} words, but a sentence of this chapter may have at most ${maxWords}`);
  }
}

function checkGames(v, games, where, day, sentenceIds) {
  if (!Array.isArray(games)) return v.err(where, 'missing games');
  if (games.length < 5 || games.length > 6) v.err(where, `expected 5 or 6 games, found ${games.length}`);
  const kinds = new Set();
  const used = new Set();
  games.forEach((game, i) => {
    const at = `${where}[${i}]`;
    if (!isObj(game)) return v.err(at, 'the game is not an object');
    kinds.add(game.g);
    if (game.g === 'reply') {
      need(v, game, ['de', 'cs', 'pron'], at);
      needWho(v, game.who, at);
      return checkAnswers(v, game.options, at, 2, 3);
    }
    if (!['listen', 'build', 'meaning', 'say'].includes(game.g)) {
      return v.err(at, `unknown game type ${show(game.g)}`);
    }
    const s = checkSid(v, game.sid, at, day.idx);
    used.add(game.sid);
    if (game.g === 'listen') {
      checkWrong(v, game.distractors, 'distractors', at, 2, 2, s ? [s.de] : [], 'the sentence itself');
    } else if (game.g === 'meaning') {
      checkWrong(v, game.distractorsCs, 'distractorsCs', at, 2, 2, s ? [s.cs] : [], 'the right meaning');
    } else if (game.g === 'build') {
      checkWrong(v, game.extra, 'extra', at, 1, 2, arr(s?.chunks), 'one of the sentence\'s own tiles');
    }
  });
  for (const kind of ['listen', 'build', 'reply', 'say']) {
    if (!kinds.has(kind)) v.err(where, `no "${kind}" game`);
  }
  const unused = sentenceIds.filter((id) => !used.has(id));
  if (unused.length) v.err(where, `no game uses ${unused.join(', ')}`);
}

function checkTalk(v, talk, where, day) {
  if (!isObj(talk)) return v.err(where, 'missing talk');
  need(v, talk, ['goalCs', 'setupCs', 'openDe', 'openCs', 'openPron', 'winCs', 'briefEn'], where);
  if (!Array.isArray(talk.use) || !talk.use.length) v.err(where, 'use must list the sentences she needs');
  else talk.use.forEach((sid, i) => checkSid(v, sid, `${where}.use[${i}]`, day.idx));
  const at = `${where}.offline`;
  if (!Array.isArray(talk.offline)) return v.err(at, 'missing offline script');
  const turns = talk.offline;
  if (turns.length < 4 || turns.length > 6) v.err(at, `expected 4 to 6 turns, found ${turns.length}`);
  if (!turns.some((turn) => turn?.who === 'ty')) v.err(at, 'she never gets a turn ("who": "ty")');
  turns.forEach((turn, i) => {
    const here = `${at}[${i}]`;
    if (!isObj(turn)) return v.err(here, 'the turn is not an object');
    if (turn.who !== 'ty') {
      needWho(v, turn.who, here);
      return need(v, turn, ['de', 'cs', 'pron'], here);
    }
    if (turns[i - 1]?.who === 'ty') {
      v.err(here, 'two "ty" turns in a row: somebody has to speak in between');
    }
    checkAnswers(v, turn.options, here, 1, 3);
  });
}

function checkMemory(v, memory, where, day) {
  if (!Array.isArray(memory)) return v.err(where, 'memory must be a list (empty when nothing is asked)');
  if (memory.length > 1) v.err(where, `at most one memory hook a day, found ${memory.length}`);
  memory.forEach((m, i) => {
    const at = `${where}[${i}]`;
    if (!isObj(m)) return v.err(at, 'the memory hook is not an object');
    need(v, m, ['key', 'askDe', 'askCs', 'askPron', 'laterCs'], at);
    if (isText(m.key)) {
      unique(v, 'memory key', m.key, at);
      const known = v.memory.get(m.key);
      if (v.worldOk && !known) v.err(at, `key "${m.key}" is not in the world's memoryKeys`);
      else if (isText(known?.askedIn) && known.askedIn !== day.id) {
        v.warn(at, `the world says "${m.key}" is asked in ${known.askedIn}`);
      }
    }
    const options = arr(m.options);
    if (options.length < 2) v.err(at, `a memory hook needs at least 2 options, found ${options.length}`);
    const ids = new Set();
    options.forEach((o, j) => {
      const here = `${at}.options[${j}]`;
      if (!isObj(o)) return v.err(here, 'the option is not an object');
      need(v, o, ['id', 'de', 'cs', 'pron'], here);
      if (ids.has(o.id)) v.err(here, `duplicate option id "${o.id}"`);
      ids.add(o.id);
    });
    if (!ids.has(m.default)) v.err(at, `default ${show(m.default)} is not one of the options`);
  });
}

function checkClosing(v, closing, where) {
  if (!isObj(closing)) return v.err(where, 'missing closing');
  textList(v, closing.canSayCs, `${where}.canSayCs`, 2, 3);
  need(v, closing, 'teaserCs', where);
  const reward = closing.reward;
  const at = `${where}.reward`;
  if (!isObj(reward)) return v.err(at, 'missing reward');
  if (isText(reward.id)) unique(v, 'reward id', reward.id, at);
  if (reward.type === 'postcard') {
    need(v, reward, ['id', 'titleCs', 'artPrompt', 'backDe', 'backCs', 'backPron'], at);
    needWho(v, reward.fromWho, at, 'fromWho');
  } else if (reward.type === 'item') {
    need(v, reward, ['id', 'titleCs', 'de', 'pron'], at);
    const variants = arr(reward.variants);
    if (variants.length !== 2) v.err(at, `an item needs exactly two variants, found ${variants.length}`);
    variants.forEach((variant, i) => {
      if (!isObj(variant)) return v.err(`${at}.variants[${i}]`, 'the variant is not an object');
      need(v, variant, ['id', 'nameCs', 'artPrompt'], `${at}.variants[${i}]`);
    });
    if (variants.length === 2 && variants[0]?.id === variants[1]?.id) {
      v.err(at, 'the two variants need different ids');
    }
  } else v.err(at, `reward type must be "postcard" or "item", found ${show(reward.type)}`);
}

function checkDay(v, day, i, where, chapterId, maxWords) {
  if (!isObj(day)) return v.err(where, 'the day is not an object');
  const id = `${chapterId}d${i + 1}`;
  if (day.id !== id) v.err(where, `day id must be "${id}", found ${show(day.id)}`);
  if (isText(day.id)) unique(v, 'day id', day.id, where);
  if (day.n !== i + 1) v.err(where, `n must be ${i + 1}, found ${show(day.n)}`);
  need(v, day, 'titleCs', where);
  const veryFirst = v.n === 1 && i === 0;
  if (day.recapCs !== null && !isText(day.recapCs)) v.err(where, 'recapCs must be text or null');
  else if (veryFirst && day.recapCs !== null) {
    v.warn(where, 'the very first day has nothing to recap: recapCs should be null');
  } else if (!veryFirst && day.recapCs === null) {
    v.warn(where, 'recapCs is null: remind her of yesterday\'s open ending');
  }

  const ctx = { id, idx: i };
  checkScene(v, day.scene, `${where}.scene`, ctx);
  const sentences = arr(day.sentences);
  if (sentences.length !== 5) {
    v.err(`${where}.sentences`, `expected exactly 5 sentences, found ${sentences.length}`);
  }
  sentences.forEach((s, j) => checkSentence(v, s, `${where}.sentences[${j}]`, ctx, maxWords));
  checkGames(v, day.games, `${where}.games`, ctx, sentences.map((s) => s?.id).filter(isText));
  checkTalk(v, day.talk, `${where}.talk`, ctx);
  checkMemory(v, day.memory, `${where}.memory`, ctx);
  checkClosing(v, day.closing, `${where}.closing`);
}

/** Calls `fn(text, key, where)` for every string inside `node`; items of a list keep the list's key. */
function eachString(node, where, key, fn) {
  if (typeof node === 'string') fn(node, key, where);
  else if (Array.isArray(node)) node.forEach((item, i) => eachString(item, `${where}[${i}]`, key, fn));
  else if (isObj(node)) {
    for (const [k, value] of Object.entries(node)) eachString(value, `${where}.${k}`, k, fn);
  }
}

/**
 * Checks on one string: spaces, {mem:key} tokens, pron letters, German and Czech spelling slips.
 * `dayNo` is the number of the day the string belongs to (0 for chapter-level text).
 */
function checkString(v, text, key, where, dayNo) {
  if (text !== text.trim()) v.warn(where, 'space at the start or the end');
  if (/ {2}/.test(text)) v.warn(where, 'double space');

  for (const [token, raw] of text.matchAll(MEM_TOKEN)) {
    const known = v.memory.get(raw);
    if (!/^[a-z][a-z0-9_]*$/.test(raw)) v.err(where, `malformed token ${token}`);
    else if (v.worldOk && !known) v.err(where, `${token} is not defined in the world's memoryKeys`);
    const asked = /^k(\d+)d(\d+)$/.exec(known?.askedIn ?? '');
    if (asked && dayNo && (v.n - asked[1] || dayNo - asked[2]) < 0) {
      v.warn(where, `${token} is used before it is asked (${known.askedIn})`);
    }
  }
  const plain = text.replace(MEM_TOKEN, '');
  if (plain.includes('{mem')) v.err(where, 'malformed {mem:key} token');

  if (isPron(key)) {
    const bad = [...new Set(plain.match(PRON_BAD))].map(show).join(' ');
    if (bad) {
      v.err(where, `pron may contain only lower-case Czech letters, ö, ü, spaces and hyphens; found ${bad}`);
    }
  }
  if (isGerman(key)) {
    const noNames = v.names.reduce((rest, name) => rest.split(name).join(' '), plain);
    const czech = [...new Set(noNames.match(CZECH_ONLY))].join(' ');
    if (czech) v.warn(where, `German text with Czech letters (${czech}), which is fine only in a name`);
    for (const [, word] of plain.matchAll(SZ_WRONG)) v.warn(where, `"${word}" is written with ss (short vowel)`);
    for (const [, word] of plain.matchAll(SS_WRONG)) v.warn(where, `"${word}" is written with ß in Germany`);
  }
  if (isCzech(key)) {
    if (plain.length > 40 && !CZECH_MARK.test(plain)) v.warn(where, 'Czech text without a single diacritic');
    if (plain.includes('"')) v.warn(where, 'straight double quote in Czech text (use „ “)');
  }
}

/**
 * Checks one chapter against the content formats and the teaching rules. Never throws, whatever
 * the input. An empty list means the chapter is fine; "warn" issues are for a human to look at.
 * @param {unknown} json one kapitola-N.json
 * @param {unknown} world svet.json (cast, flags, memoryKeys)
 * @param {{ days?: number, maxWords?: number } | null} [options] `days`: how many days the
 *        chapter must have (7); `maxWords`: longest allowed sentence (6 in chapter 1, 8 later)
 * @returns {Issue[]}
 */
export function validateChapter(json, world, options) {
  const { days = 7, maxWords } = options ?? {};
  const v = checker(world);
  if (!isObj(json)) { v.err('chapter', 'the chapter is not an object'); return v.issues; }
  if (!v.worldOk) v.err('world', 'no world given: cast, flags and memory keys are not checked');

  const ch = isText(json.id) ? json.id : 'chapter';
  if (!/^k[1-9]\d*$/.test(ch)) v.err(ch, `chapter id must look like "k1", found ${show(json.id)}`);
  if (!Number.isInteger(json.n) || json.n < 1) {
    v.err(ch, `n must be a whole number from 1, found ${show(json.n)}`);
  } else if (json.id !== `k${json.n}`) v.err(ch, `id ${show(json.id)} does not match n ${json.n}`);
  v.n = Number.isInteger(json.n) ? json.n : Number(/^k(\d+)$/.exec(ch)?.[1] ?? 1);
  need(v, json, ['placeId', 'titleCs', 'titleDe', 'titlePron', 'introCs', 'placeArtPrompt'], ch);
  textList(v, json.canDoCs, `${ch}.canDoCs`, 3, 5, 'warn');
  if (!Array.isArray(json.cast) || !json.cast.length) {
    v.err(`${ch}.cast`, 'cast must list the cast ids of this chapter');
  } else json.cast.forEach((who, i) => needWho(v, who, `${ch}.cast[${i}]`, 'cast id'));

  const dayList = arr(json.days);
  if (dayList.length !== days) v.err(`${ch}.days`, `expected exactly ${days} days, found ${dayList.length}`);
  const whereOf = (day, i) => (isText(day?.id) ? day.id : `${ch}.days[${i}]`);
  dayList.forEach((day, i) => {
    for (const s of arr(day?.sentences)) {
      if (isText(s?.id) && !v.sentences.has(s.id)) v.sentences.set(s.id, { s, day: i });
    }
  });
  const limit = maxWords ?? (v.n === 1 ? 6 : 8);
  dayList.forEach((day, i) => checkDay(v, day, i, whereOf(day, i), ch, limit));

  // The texts: everything but the days first (and not the maps of indexChapter), then day by day.
  const { days: _days, daysById: _d, sentencesById: _s, memoryByKey: _m, ...head } = json;
  eachString(head, ch, '', (text, key, where) => checkString(v, text, key, where, 0));
  dayList.forEach((day, i) => {
    eachString(day, whereOf(day, i), '', (text, key, where) => checkString(v, text, key, where, i + 1));
  });
  return v.issues;
}

/**
 * Checks svet.json: the lists the app relies on, their ids, and the same spelling checks as in
 * chapters. Never throws.
 * @param {unknown} world
 * @returns {Issue[]}
 */
export function validateWorld(world) {
  const v = checker(world);
  if (!isObj(world)) { v.err('svet', 'the world is not an object'); return v.issues; }
  /** Every row of the list `key` has the `texts`; `idKey` is unique; `more` checks the rest. */
  const rows = (key, texts, idKey, more) => {
    if (!Array.isArray(world[key])) return v.err(`svet.${key}`, 'must be a list');
    world[key].forEach((row, i) => {
      const where = `svet.${key}[${i}]`;
      if (!isObj(row)) return v.err(where, 'not an object');
      need(v, row, texts, where);
      if (idKey && isText(row[idKey])) unique(v, `${key} ${idKey}`, row[idKey], where);
      more?.(row, where);
    });
  };
  rows('cast', ['id', 'name', 'pron', 'roleCs', 'voiceNoteCs'], 'id', (c, where) => {
    if (!['du', 'Sie'].includes(c.usesWithLearner)) {
      v.err(where, `usesWithLearner must be "du" or "Sie", found ${show(c.usesWithLearner)}`);
    }
  });
  if (!v.cast.has('josefina')) v.err('svet.cast', 'the cast must include "josefina"');
  rows('flags', ['id', 'setsWhenCs', 'paysOffCs'], 'id');
  rows('memoryKeys', ['key', 'whatCs', 'askedIn', 'usedLaterCs'], 'key', (m, where) => {
    if (isText(m.askedIn) && !/^k[1-9]\d*d[1-9]\d*$/.test(m.askedIn)) {
      v.err(where, `askedIn must be a day id like "k2d1", found ${show(m.askedIn)}`);
    }
  });
  rows('welcomeBack', ['gap', 'de', 'cs', 'pron'], null, (w, where) => {
    if (!GAPS.includes(w.gap)) v.err(where, `gap must be "1-2", "3-7" or "8+", found ${show(w.gap)}`);
  });
  for (const gap of GAPS) {
    if (!arr(world.welcomeBack).some((w) => w?.gap === gap)) {
      v.err('svet.welcomeBack', `no welcome-back line for the gap "${gap}"`);
    }
  }
  rows('seasonal', ['from', 'to', 'de', 'cs', 'pron'], null, (s, where) => {
    for (const key of ['from', 'to']) {
      if (isText(s[key]) && !MONTH_DAY.test(s[key])) {
        v.err(where, `${key} must be a date "MM-DD", found ${show(s[key])}`);
      }
    }
  });
  rows('germanisms', ['cs', 'de', 'pron'], null, (g, where) => {
    if (!Number.isInteger(g.chapter) || g.chapter < 1) {
      v.err(where, `chapter must be a whole number from 1, found ${show(g.chapter)}`);
    }
  });
  need(v, world, 'josefinaPersonaEn', 'svet');
  eachString(world, 'svet', '', (text, key, where) => checkString(v, text, key, where, 0));
  return v.issues;
}
