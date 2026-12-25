// The parts of the daily session that need no screen: the order of steps, the list of screens
// a scene consists of, and the conversation prompt. Pure functions (no DOM, no storage, no
// clock), tested in tests/day.test.mjs.

import { sceneSoFar } from '../core/content.js';

/* ---------- steps ---------- */

/** The six stored steps (progress.cur.step) in order. */
export const STEPS = ['scene', 'sentences', 'games', 'talk', 'review', 'closing'];

/** The five steps the learner sees in the pill. */
export const PILL = ['Scéna', 'Věty', 'Rozhovor', 'Opakování', 'Závěr'];

const PILL_OF = { scene: 0, sentences: 1, games: 1, talk: 2, review: 3, closing: 4 };

/**
 * @param {string} step a stored step
 * @returns {number} its place in the pill, 0–4 (0 for anything unknown)
 */
export function pillIndex(step) {
  return PILL_OF[step] ?? 0;
}

/**
 * The step after `step`; review is left out when there is nothing to review.
 * @param {string} step
 * @param {{ review?: unknown[] }} plan what `buildDay` returned
 * @returns {string | null} null after the closing
 */
export function nextStep(step, plan) {
  let i = STEPS.indexOf(step) + 1;
  if (i <= 0) return 'scene';
  if (STEPS[i] === 'review' && !(plan?.review?.length > 0)) i++;
  return STEPS[i] ?? null;
}

/* ---------- the scene as a list of screens ---------- */

/**
 * @typedef {{ kind: "recap", cs: string } | { kind: "beat", beat: object, prev: object | null }
 *           | { kind: "memory", def: object } | { kind: "hook", cs: string }} SceneScreen
 */

/**
 * The screens of a scene as far as she can go right now: the recap of yesterday (when the day
 * has one), the beats up to the first choice she has not made yet, and once the scene is
 * complete the day's MEMORY questions and the hook line. Screens before an open choice never
 * change, so a position in this list stays valid while she plays.
 * @param {{ recapCs?: string | null, scene?: { beats?: object[], hookCs?: string }, memory?: object[] }} day
 * @param {{ flags?: Record<string, boolean>, choices?: Record<string, string> }} progress
 * @returns {{ list: SceneScreen[], beats: object[], complete: boolean }}
 *          beats: the beats in `list`, in order (for the stills); a beat screen's `prev` is the
 *          beat shown just before it
 */
export function sceneScreens(day, progress) {
  const walk = sceneSoFar(day?.scene?.beats, progress?.flags, progress?.choices);
  /** @type {SceneScreen[]} */
  const list = [];
  if (typeof day?.recapCs === 'string' && day.recapCs.trim()) list.push({ kind: 'recap', cs: day.recapCs });
  walk.list.forEach((beat, i) => list.push({ kind: 'beat', beat, prev: i > 0 ? walk.list[i - 1] : null }));
  if (walk.complete) {
    for (const def of Array.isArray(day?.memory) ? day.memory : []) {
      if (def?.key && Array.isArray(def.options) && def.options.length) list.push({ kind: 'memory', def });
    }
    const hook = day?.scene?.hookCs;
    if (typeof hook === 'string' && hook.trim()) list.push({ kind: 'hook', cs: hook });
  }
  return { list, beats: walk.list, complete: walk.complete };
}

/* ---------- the conversation prompt ---------- */

/** At most this many words per German sentence, by chapter (ARCHITEKTURA.md, section 3). */
export function wordLimit(chapterN) {
  return chapterN <= 1 ? 6 : 8;
}

/** The learner's turns in one conversation. */
export const MAX_TURNS = 8;

const line = (x) => String(x ?? '').replace(/\s+/g, ' ').trim();

/**
 * The instructions for Josefina in a live conversation: the live app's `rules()` with the
 * story around it. The JSON contract is the live one plus two optional fields, "pochvala" and
 * "hotovo".
 * @param {{ personaEn?: string, briefEn?: string, goalCs?: string, chapterN?: number,
 *           known?: { de: string, cs: string }[], mem?: { cs?: string }[], free?: boolean }} o
 *        known: the sentences she has learned plus today's five; mem: "nem.lin.mem";
 *        free: „Zavolat Josefině“ (no day, no goal)
 * @returns {string}
 */
export function talkRules({ personaEn, briefEn, goalCs, chapterN = 1, known = [], mem = [], free = false } = {}) {
  const max = wordLimit(chapterN);
  const knownLines = known.filter((s) => line(s?.de)).map((s) => `- ${line(s.de)} = ${line(s.cs)}`);
  const facts = mem.map((m) => line(m?.cs)).filter(Boolean);
  const scene = free
    ? 'A relaxed phone call between two neighbours who are becoming friends: friendly small talk built only from what she has learned so far. There is no task today; simply enjoy the chat and keep it easy.'
    : line(briefEn);
  return [
    'You are Josefina, a warm, patient German conversation partner for a Czech woman who is learning German from scratch.',
    line(personaEn),
    'Scene: ' + scene,
    free ? '' : 'The goal of today\'s conversation (she sees it in Czech): ' + line(goalCs),
    `Level: she is an absolute beginner. Use only the present tense, the most common words and German sentences of at most ${max} words. One or two short sentences per reply and at most one simple question.`,
    knownLines.length
      ? 'What she has learned so far (build your replies from these; at most one new word per reply, and only when the situation makes its meaning obvious):\n' + knownLines.join('\n')
      : 'She has not learned any German sentences yet: stay with single words like Hallo, Ja, Nein, Danke, Bitte and help in Czech.',
    facts.length
      ? 'What you remember about her (use it naturally, never invent anything else about her life; if you need a fact, ask):\n' + facts.map((f) => '- ' + f).join('\n')
      : 'You do not know anything about her life yet: never invent facts about her; if you need one, ask.',
    'Say du to her. Stay in the scene and keep the conversation moving with one short follow-up question' + (free ? '.' : ', steering gently toward the goal.'),
    'Every message from her is her spoken or typed turn in the conversation. Spoken turns come through speech recognition, which can mishear a beginner: if a word makes no sense in context but sounds like one that does, assume she said the sensible one, answer that, and do not count it as her mistake. If what was heard makes no sense at all, do not guess and do not correct: say kindly that you did not catch it.',
    'Never comment on pronunciation or accent: you cannot hear her, the input is speech recognition. Ignore spelling, capitalisation and punctuation completely. If the only issue is ae/oe/ue/ss instead of ä/ö/ü/ß, count it as correct.',
    'For each of her turns do two things:',
    '1) Look at her German. FIRST say something concrete she did well, in one short Czech sentence, in "pochvala". THEN correct AT MOST ONE mistake, the one that matters most for being understood, and ignore the rest for now: put her whole sentence, corrected, in "opraveno" and one short reason in plain Czech in "vysvetleni", and set "spravne" to false. If nothing important is wrong, set "spravne" to true and leave "opraveno" and "vysvetleni" empty. If she writes in Czech (fully or partly), she does not know how to say it: put the natural German version in "opraveno" and say in Czech in "vysvetleni" that this is how to say it.',
    '2) Reply in the scene in German, then give a Czech translation of your reply, and suggest one short German sentence she could say next, with its Czech translation. In your German reply never lecture; simply use the right form yourself.',
    free
      ? 'Set "hotovo" to true only when she says goodbye.'
      : 'When the goal of today\'s conversation is reached, close warmly in your reply and set "hotovo" to true; otherwise false.',
    'No romance, nothing unkind, no reproach about mistakes or absence, no points or grades.',
    'Reply with ONLY one JSON object, no other text, in exactly this shape:',
    '{"spravne": true|false, "pochvala": "one short Czech sentence on what she did well", "opraveno": "corrected German sentence or empty string", "vysvetleni": "short Czech reason or empty string", "odpoved_de": "your German reply", "odpoved_cs": "Czech translation of your reply", "napoveda_de": "a German sentence she could say next", "napoveda_cs": "its Czech translation", "hotovo": true|false}',
  ].filter(Boolean).join('\n');
}

/**
 * Josefina's first line as the assistant turn that opens the history (the live JSON shape).
 * @param {{ de: string, cs: string, hd?: string, hc?: string }} opening
 * @returns {{ role: "assistant", content: string }}
 */
export function openingTurn(opening) {
  return {
    role: 'assistant',
    content: JSON.stringify({
      spravne: true, opraveno: '', vysvetleni: '', odpoved_de: opening.de, odpoved_cs: opening.cs,
      napoveda_de: opening.hd ?? '', napoveda_cs: opening.hc ?? '',
    }),
  };
}

const str = (v) => (typeof v === 'string' ? v.trim() : '');

/**
 * Reads Josefina's JSON reply. Praise comes first; a correction counts only when she marked
 * the turn as not right AND gave a corrected sentence.
 * @param {any} r what `askClaude` returned
 * @returns {{ de: string, cs: string, hd: string, hc: string, praise: string, ok: boolean,
 *             fixed: string, why: string, done: boolean } | null} null when there is no reply in it
 */
export function readReply(r) {
  if (!r || typeof r !== 'object' || !str(r.odpoved_de)) return null;
  const fixed = str(r.opraveno);
  const ok = r.spravne === true || !fixed;
  return {
    de: str(r.odpoved_de), cs: str(r.odpoved_cs), hd: str(r.napoveda_de), hc: str(r.napoveda_cs),
    praise: str(r.pochvala), ok, fixed: ok ? '' : fixed, why: str(r.vysvetleni), done: r.hotovo === true,
  };
}

/**
 * The sentences Josefina may count on: everything from finished days, then today's.
 * @param {{ days?: { id: string, sentences?: { de: string, cs: string }[] }[] }[]} chapters
 * @param {{ done?: Record<string, unknown> }} progress
 * @param {{ id: string, sentences?: { de: string, cs: string }[] } | null} [today]
 * @returns {{ de: string, cs: string }[]}
 */
export function knownForTalk(chapters, progress, today) {
  const done = progress?.done ?? {};
  const out = [];
  for (const chapter of chapters ?? []) {
    for (const day of chapter?.days ?? []) {
      if (done[day.id] && day.id !== today?.id) out.push(...(day.sentences ?? []));
    }
  }
  if (today) out.push(...(today.sentences ?? []));
  return out.map((s) => ({ de: s.de, cs: s.cs }));
}

/**
 * Where the story stands, for Josefina: in a day's conversation that day; in the free call the
 * last day she finished (in story order). Her background text covers every chapter, so she is
 * told the chapter, the day and the place and speaks only about what has happened by then.
 * @param {{ n: number, placeId?: string, titleDe?: string, days?: { id: string, n: number }[] }[]} chapters
 * @param {{ done?: Record<string, unknown> }} progress
 * @param {{ id: string } | null} [today] the day whose conversation it is; null for the free call
 * @returns {{ chapterN: number, dayN: number, placeId: string, placeDe: string }}
 *          dayN 0 (and chapter 1): the free call before she has finished any day
 */
export function storyPoint(chapters, progress, today = null) {
  const done = progress?.done ?? {};
  let at = null;
  for (const chapter of [...(chapters ?? [])].sort((a, b) => a.n - b.n)) {
    for (const day of chapter?.days ?? []) {
      if (today ? day.id === today.id : done[day.id]) at = { chapter, day };
    }
  }
  if (!at) {
    const first = [...(chapters ?? [])].sort((a, b) => a.n - b.n)[0];
    return { chapterN: 1, dayN: 0, placeId: first?.placeId ?? '', placeDe: first?.titleDe ?? '' };
  }
  return { chapterN: at.chapter.n, dayN: at.day.n, placeId: at.chapter.placeId ?? '', placeDe: at.chapter.titleDe ?? '' };
}

/**
 * The build card's check: the tiles she put down, in order, are the solution.
 * @param {string[]} placed
 * @param {string[]} solution
 * @returns {boolean}
 */
export function builtRight(placed, solution) {
  return placed.length === solution.length && placed.every((chunk, i) => chunk === solution[i]);
}
