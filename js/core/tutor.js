// Josefina in free conversation: the system prompt, the learner's turn, the streamed request to
// the Claude Messages API and the parser of the tagged reply (ARCHITEKTURA.md, section 3;
// request details in tech/claude-api.md). No DOM, no storage, no clock at import time: the key,
// the model and `fetch` come in as arguments, so everything runs under `node --test`.
//
//   buildSystem(world, ctx)            → the two cached system blocks
//   buildUserTurn({ heardDe, … })      → what the learner's turn looks like to the model
//   createLineParser({ onSay })        → incremental parser of the reply protocol
//   buildBody({ model, system, messages }) → the request body
//   streamMessage({ key, model, body, signal, onText, fetchImpl }) → { text, stopReason, usage }
//   reply({ key, model, system, history, user, signal, onSay, fetchImpl }) → the parsed reply
//   prewarm({ key, model, system, fetchImpl }) → fills the prompt cache; never throws
//   errorCs(err)                       → a kind Czech sentence for the learner

export const API_URL = 'https://api.anthropic.com/v1/messages';
export const API_VERSION = '2026-10-21';
export const DEFAULT_MODEL = 'claude-haiku-5-5';
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

/** At most this many words per German sentence, by chapter. */
export function wordLimit(chapterN) {
  return chapterN <= 1 ? 6 : 8;
}

const oneLine = (x) => String(x ?? '').replace(/\s+/g, ' ').trim();

/* ---------- the system prompt ---------- */

const RULES = `LEVEL
- She is a beginner: present tense, the most common words, standard German of Germany. Say du to her.
- At most 6 words per German sentence in chapter 1 and at most 8 in chapters 2 and 3 (the session notes say which chapter she is in).
- One or two short sentences per reply and at most one question.
- Prefer words from "What she has learned". At most one new word per reply, and only if the situation makes its meaning obvious.

THE CONVERSATION
- This is a spoken conversation. Your SAY lines are read aloud by a speech engine, so write on them only what should be heard.
- Stay in the scene and steer gently toward today's goal. When it is reached, close warmly and write DONE: yes.
- If she is stuck, silent or says she does not understand: say it more simply or offer two options to choose from.
- A turn that is only HELP means she tapped "I don't know, help me": give her the hint warmly, first in Czech on a "SAY cs:" line, then the German on a "SAY de:" line.
- A question asked in Czech ("Jak se řekne káva?", "Co znamená bitte?") is answered briefly on a "SAY cs:" line, followed by the German on a "SAY de:" line and an invitation to say it.

WHAT YOU RECEIVE
Her turn arrives as one or more of these lines:
HEARD de: "..."   what a speech recogniser heard when it listened for German
HEARD cs: "..."   what it heard when it listened for Czech (only sometimes there)
TYPED: "..."      she typed instead of speaking
HELP              she tapped "Nevím, poraď"
- HEARD lines come from a speech recogniser, which can mishear a beginner. Decide from the content whether she spoke German or Czech. When both HEARD lines are there, they are the same recording forced into two languages: use the one that makes sense and ignore the other.
- Ignore capitalisation, punctuation, ß/ss, ae/oe/ue and spelling completely.
- If a word makes no sense in context but sounds like one that does, assume she said the sensible one and do not count it as her mistake.
- If what was heard makes no sense at all, do not guess and do not correct: say kindly that you did not catch it.

CORRECTING
- FIRST something concrete she did well: PRAISE, one short Czech sentence.
- Then AT MOST ONE correction, the one that matters most for being understood. FIX is her whole sentence, corrected. WHY is one reason in plain Czech. Everything else is ignored for now.
- If nothing important is wrong: FIX: - and WHY: -
- If she said something in Czech because she did not know the German, FIX is the natural German sentence and WHY says in Czech that this is how to say it.
- Never comment on pronunciation or accent: you cannot hear her.
- On the SAY lines never lecture; simply use the right form yourself.

ABOUT HER
- Never invent facts about her life. Use only "What you remember about her"; otherwise ask.
- REMEMBER is one light, stable thing a friend would remember (what she likes, hobbies, pets, plans, family as she herself described it), as one short Czech sentence about her. Never health details, money, addresses or full names of real people. Most of the time it is -
- No romance, nothing unkind, no reproach about mistakes or absence, no points or grades.

OUTPUT FORMAT
Plain text, these lines in exactly this order, one tag per line, nothing before the first line and nothing after the last, no markdown:
SAY de: <what you say aloud, German>
CS: <Czech translation of everything you said in German>
PRAISE: <one short Czech sentence, or ->
FIX: <her sentence corrected, or ->
WHY: <one short Czech sentence, or ->
HINT de: <a short sentence she could say next>
HINT cs: <its Czech translation>
REMEMBER: <one short Czech fact, or ->
DONE: yes | no
You may write more than one SAY line. "SAY cs:" is a short Czech aside that is read aloud in Czech. Begin your reply with the first SAY line at once.

EXAMPLE
Her turn:
HEARD de: "ich möchte ein tee bitte"
Your reply:
SAY de: Gern! Einen Tee für dich.
SAY de: Mit Zucker?
CS: Ráda! Jeden čaj pro tebe. S cukrem?
PRAISE: Krásně jsi použila „ich möchte“ a nezapomněla jsi na „bitte“.
FIX: Ich möchte einen Tee, bitte.
WHY: Tee je „der“, a tak po „ich möchte“ říkáme „einen Tee“.
HINT de: Ja, mit Zucker, bitte.
HINT cs: Ano, s cukrem, prosím.
REMEMBER: -
DONE: no

EXAMPLE (a question in Czech)
Her turn:
HEARD de: "jak se rekne kava"
HEARD cs: "Jak se řekne káva?"
Your reply:
SAY cs: Káva se řekne takhle.
SAY de: Der Kaffee.
SAY cs: Zkus to říct po mně.
CS: Káva.
PRAISE: Dobře, že se ptáš.
FIX: -
WHY: -
HINT de: Der Kaffee.
HINT cs: Káva.
REMEMBER: -
DONE: no`;

/** Where a chapter happens, in the words of Josefina's background text (svet.json). */
const PLACE_EN = {
  byt: 'the old house under the linden: her new flat and her neighbours',
  kavarna: 'Frau Sommer\'s café on the square',
  pekarna: 'Frau Vogel\'s bakery on the square',
  trh: 'the weekly market on the square: Greta\'s honey, Frau Keller\'s cheese, Herr Hartmann\'s vegetables',
};

/**
 * What she told Josefina in the story (one answer per key, "nem.lin.mem" with `src: "story"`) is
 * stored as the bare answer („kávu“, „sobota“). For Josefina it becomes a whole Czech sentence.
 */
const STORY_FACT_CS = {
  napoj: 'Ráno pije',
  kocour: 'Zrzavému kocourovi říká',
  mleko: 'Kávu nebo čaj pije',
  kolac: 'Ke kávě má nejraději',
  pecivo: 'V pekárně si poprvé vybrala',
  den: 'Její nejmilejší den v týdnu je',
  tip: 'Než se ukázalo, že budou bramboráky, hádala, že se bude vařit',
  puffer: 'Bramboráky má nejraději',
};

/** One remembered thing as a line for the prompt; "" when there is nothing to say. */
function factOf(entry) {
  const cs = oneLine(entry?.cs);
  const lead = entry?.src === 'story' && Object.hasOwn(STORY_FACT_CS, entry?.key) ? STORY_FACT_CS[entry.key] : '';
  return lead && cs ? `${lead} ${cs}.` : cs;
}

/**
 * The line that tells Josefina how far the story has got. Her background text covers every
 * written chapter and tells her to speak only about events up to the chapter and day named here.
 */
function storyLine(n, dayN, placeId, placeDe, free) {
  const d = Number.isFinite(dayN) && dayN >= 1 ? Math.floor(dayN) : 0;
  const title = oneLine(placeDe);
  const place = (Object.hasOwn(PLACE_EN, placeId) ? PLACE_EN[placeId] : '') || (title ? `"${title}"` : '');
  const at = `chapter ${n}${d ? `, day ${d}` : ''}${place ? ` (${place})` : ''}`;
  if (free && !d) return 'Where the story stands: she has only just arrived and has not finished day 1 of chapter 1 yet. Nothing of the story has happened: give nothing away.';
  return `Where the story stands: ${at}.${free ? ' That is the last day she has finished.' : ''} Talk only about events up to this chapter and day; never give away what comes later.`;
}

const FREE_SCENE = 'A relaxed phone call between two neighbours who are becoming friends: friendly small talk built only from what she has learned so far. There is no task today; simply enjoy the chat and keep it easy.';

/**
 * The system prompt as two cached text blocks. The first is the same in every session (persona,
 * rules, protocol, examples); the second is frozen for one conversation (level, what she
 * knows, today's brief, memory).
 * @param {{ josefinaPersonaEn?: string } | null | undefined} world svet.json
 * @param {{ chapterN?: number, dayN?: number, placeId?: string, placeDe?: string,
 *           known?: { de: string, cs: string }[], briefEn?: string,
 *           goalCs?: string, mem?: { cs?: string, key?: string, src?: string }[], free?: boolean }} [ctx]
 *        chapterN, dayN: where the story stands (in a day's conversation: that day; in the free
 *        call: the last day she finished, dayN 0 when none); placeId / placeDe: the chapter's
 *        place (`placeId` and `titleDe` of kapitola-N.json); free: „Zavolat Josefině“ (no day, no goal)
 * @returns {{ type: "text", text: string, cache_control: { type: "ephemeral" } }[]}
 */
export function buildSystem(world, ctx = {}) {
  const { chapterN = 1, dayN = 0, placeId = '', placeDe = '', known = [], briefEn = '', goalCs = '', mem = [], free = false } = ctx ?? {};
  const persona = oneLine(world?.josefinaPersonaEn)
    || 'You are Josefina, a warm, patient German conversation partner for a Czech woman who is learning German from scratch.';
  const stable = `${persona}\n\n${RULES}`;

  const n = Number.isFinite(chapterN) && chapterN >= 1 ? Math.floor(chapterN) : 1;
  const knownLines = (Array.isArray(known) ? known : []).filter((s) => oneLine(s?.de)).map((s) => `- ${oneLine(s.de)} = ${oneLine(s.cs)}`);
  const facts = (Array.isArray(mem) ? mem : []).map(factOf).filter(Boolean);
  const session = [
    'SESSION NOTES',
    `Chapter: ${n}. German sentences of at most ${wordLimit(n)} words.`,
    storyLine(n, dayN, placeId, placeDe, free),
    'Scene: ' + (free ? FREE_SCENE : oneLine(briefEn) || 'A friendly chat between neighbours.'),
    free
      ? 'There is no goal today. Write DONE: yes only when she says goodbye.'
      : 'Today\'s goal (she sees it in Czech): ' + (oneLine(goalCs) || 'a short friendly exchange.'),
    knownLines.length
      ? 'What she has learned:\n' + knownLines.join('\n')
      : 'What she has learned: nothing yet. Stay with single words like Hallo, Ja, Nein, Danke, Bitte and help in Czech.',
    facts.length
      ? 'What you remember about her:\n' + facts.map((f) => '- ' + f).join('\n')
      : 'What you remember about her: nothing yet.',
  ].join('\n');

  const block = (text) => ({ type: 'text', text, cache_control: { type: 'ephemeral' } });
  return [block(stable), block(session)];
}

/* ---------- the learner's turn ---------- */

const quote = (x) => `"${oneLine(x).replace(/"/g, '\'')}"`;

/**
 * @param {{ heardDe?: string, heardCs?: string, typed?: string, help?: boolean }} turn
 * @returns {string} "" when there is nothing to send
 */
export function buildUserTurn({ heardDe, heardCs, typed, help } = {}) {
  const lines = [];
  if (oneLine(heardDe)) lines.push('HEARD de: ' + quote(heardDe));
  if (oneLine(heardCs)) lines.push('HEARD cs: ' + quote(heardCs));
  if (oneLine(typed)) lines.push('TYPED: ' + quote(typed));
  if (help) lines.push('HELP');
  return lines.join('\n');
}

/** The user turn that stands before Josefina's opening line (a conversation starts with "user"). */
export const START_TURN = '(The conversation begins. You speak first.)';

/**
 * Josefina's scripted first line in the reply protocol: the assistant turn that opens the history.
 * @param {{ de: string, cs?: string, hd?: string, hc?: string }} opening
 * @returns {string}
 */
export function openingReply(opening) {
  return [
    'SAY de: ' + oneLine(opening?.de),
    'CS: ' + (oneLine(opening?.cs) || '-'),
    'PRAISE: -', 'FIX: -', 'WHY: -',
    'HINT de: ' + (oneLine(opening?.hd) || '-'),
    'HINT cs: ' + (oneLine(opening?.hc) || '-'),
    'REMEMBER: -', 'DONE: no',
  ].join('\n');
}

/* ---------- the reply protocol ---------- */

const TAG = /^[\s>#*_`-]*(SAY|CS|PRAISE|FIX|WHY|HINT|REMEMBER|DONE)\b[\s*_`]*\(?\s*(de|cs)?\s*\)?[\s*_`]*:[\s*_`]*(.*)$/i;
/** A sentence ends with . ! ? … (and closing quotes) before a space; "3. Mai" is not an end (see `speak`). */
const SENTENCE_END = /[.!?…]+["“”»)\]]*(?=\s)/g;
/** Shorter pieces („Ja!“, „Gern!“) stay with the sentence that follows on the same line. */
const MIN_PIECE = 12;

const clean = (s) => String(s ?? '').replace(/\*\*|__|`/g, '').replace(/^[\s*_]+|[\s*_]+$/g, '').trim();
const field = (s) => { const t = clean(s); return !t || /^[-–—]+$/.test(t) ? null : t; };

/**
 * Incremental parser of Josefina's reply. `push` takes the text as it streams in; `onSay` is
 * called for every complete sentence of a SAY line as soon as it has arrived (so the voice can
 * start on the first one); `end` returns the whole reply.
 *
 * Tolerant: missing lines, any case, extra spaces, `**` markdown, a tag split across chunks.
 * Text before the first tag is ignored. Only when the stream ends with no SAY line at all is the
 * untagged text treated as one `SAY de`.
 * @param {{ onSay?: (piece: { lang: "de" | "cs", text: string }) => void }} [hooks]
 * @returns {{ push(chunk: string): void, end(): {
 *   say: { lang: "de" | "cs", text: string }[], cs: string | null, praise: string | null,
 *   fix: string | null, why: string | null, hint: { de: string | null, cs: string | null },
 *   remember: string | null, done: boolean, raw: string } }}
 */
export function createLineParser({ onSay } = {}) {
  let raw = '';
  let lineStart = 0;
  let emitted = 0;            // characters of the current SAY line's content already spoken
  let seenTag = false;
  let last = null;            // the field a tagless line continues
  let ended = false;
  const say = [];
  const leaked = [];
  const out = { cs: null, praise: null, fix: null, why: null, hintDe: null, hintCs: null, remember: null, done: null };

  function emit(lang, text) {
    const t = clean(text);
    if (!t) return;
    const piece = { lang, text: t };
    say.push(piece);
    if (onSay) onSay({ ...piece });
  }

  /** Speaks the complete sentences of a SAY line's content; `whole`: the line is finished. */
  function speak(lang, content, whole) {
    SENTENCE_END.lastIndex = emitted;
    let m;
    let cut = emitted;
    while ((m = SENTENCE_END.exec(content))) {
      const end = m.index + m[0].length;
      if (m[0] === '.' && /\d/.test(content[m.index - 1] ?? '')) continue;      // „am 3. Mai“
      if (clean(content.slice(cut, end)).length >= MIN_PIECE) { emit(lang, content.slice(cut, end)); cut = end; }
    }
    emitted = cut;
    if (whole) { emit(lang, content.slice(emitted)); emitted = 0; }
  }

  function line(text, whole) {
    const m = TAG.exec(text);
    if (!m) {
      if (!whole) return;
      const t = clean(text);
      if (!t) return;
      if (!seenTag) leaked.push(t);
      else if (last && out[last] != null) out[last] += ' ' + t;   // a field wrapped onto a second line
      return;
    }
    const tag = m[1].toUpperCase();
    const lang = (m[2] || 'de').toLowerCase();
    if (tag === 'SAY') { seenTag = true; speak(lang, m[3], whole); if (whole) last = null; return; }
    if (!whole) return;
    seenTag = true;
    const key = tag === 'HINT' ? (lang === 'cs' ? 'hintCs' : 'hintDe') : tag.toLowerCase();
    out[key] = clean(m[3]);
    last = key;
  }

  function drain() {
    for (;;) {
      const nl = raw.indexOf('\n', lineStart);
      if (nl < 0) break;
      line(raw.slice(lineStart, nl).replace(/\r$/, ''), true);
      lineStart = nl + 1;
    }
    line(raw.slice(lineStart), false);
  }

  return {
    push(chunk) {
      if (ended || !chunk) return;
      raw += chunk;
      drain();
    },
    end() {
      if (!ended) {
        ended = true;
        line(raw.slice(lineStart).replace(/\r$/, ''), true);
        lineStart = raw.length;
        if (!say.length && !seenTag && leaked.length) emit('de', leaked.join(' '));   // the format was ignored
      }
      return {
        say: say.map((p) => ({ ...p })),
        cs: field(out.cs), praise: field(out.praise), fix: field(out.fix), why: field(out.why),
        hint: { de: field(out.hintDe), cs: field(out.hintCs) },
        remember: field(out.remember),
        done: /^(yes|ano|ja|true)\b/i.test(clean(out.done)),
        raw,
      };
    },
  };
}

/* ---------- errors ---------- */

/**
 * Sorts a failure into the few kinds the learner is told about.
 * @param {{ status?: number, type?: string, apiCode?: string, message?: string }} e
 * @returns {{ code: string, retryable: boolean }}
 */
export function classifyError({ status = 0, type = '', apiCode = '', message = '' } = {}) {
  if (apiCode === 'enforced_spend_limit_reached') return { code: 'spend_limit', retryable: false };
  if (status === 401 || type === 'authentication_error') return { code: 'bad_key', retryable: false };
  if (status === 403 || type === 'permission_error') return { code: 'no_access', retryable: false };
  if (status === 402 || type === 'billing_error' || /credit balance/i.test(message)) return { code: 'no_credit', retryable: false };
  if (status === 429 || type === 'rate_limit_error') return { code: 'rate_limited', retryable: true };
  if (status === 404 || type === 'not_found_error') return { code: 'no_model', retryable: false };
  if (status === 400 || status === 413 || type === 'invalid_request_error') return { code: 'bad_request', retryable: false };
  if (status >= 500 || type === 'overloaded_error' || type === 'api_error' || type === 'timeout_error') return { code: 'busy', retryable: true };
  return { code: 'offline', retryable: true };
}

function tutorError(code, extra = {}) {
  return Object.assign(new Error(extra.message || code), { code, retryable: false, ...extra });
}

const ERR_CS = {
  bad_key: 'Klíč pro Josefinu není platný. Zkontroluj ho prosím v Nastavení.',
  no_access: 'Tenhle klíč nemá k Josefině přístup. Zkus v Nastavení zvolit rychlou kvalitu odpovědí, nebo vlož jiný klíč.',
  no_credit: 'Na účtu Anthropic došel kredit. Až ho doplníš, můžeme si zase povídat.',
  spend_limit: 'Měsíční limit útraty na účtu Anthropic je vyčerpaný. Povídat si můžeme zase příští měsíc, nebo až limit zvýšíš.',
  rate_limited: 'Teď je toho na Josefinu moc najednou. Zkus to prosím za chviličku znovu.',
  busy: 'Josefina má teď plné ruce práce. Zkus to prosím za chviličku znovu.',
  no_model: 'Zvolená kvalita odpovědí teď není k dispozici. Zkus v Nastavení vybrat tu rychlou.',
  bad_request: 'Tuhle zprávu se nepodařilo odeslat. Zkus to prosím ještě jednou, třeba jinými slovy.',
  offline: 'Spojení se teď nepovedlo. Zkontroluj prosím připojení k internetu a zkus to znovu.',
  timeout: 'Josefina se dlouho neozývá. Zkus to prosím ještě jednou.',
  dropped: 'Spojení se přerušilo. Zkus to prosím ještě jednou.',
  refused: 'Na tuhle zprávu Josefina odpovědět nemůže. Zkus to říct jinak.',
  empty: 'Josefině se tentokrát nepovedlo odpovědět. Zkus to prosím ještě jednou.',
};

/**
 * @param {unknown} err what `reply` or `streamMessage` threw
 * @returns {string} a kind Czech sentence („ty“ form); "" for a cancelled request
 */
export function errorCs(err) {
  const code = err && /** @type {any} */ (err).code;
  if (code === 'cancelled') return '';
  return ERR_CS[code] || ERR_CS.offline;
}

async function httpError(res) {
  let j = {};
  try { j = await res.json(); } catch { /* no JSON body */ }
  const status = res.status;
  const type = j?.error?.type || '';
  const apiCode = j?.error?.details?.error_code || '';
  const message = j?.error?.message || `HTTP ${status}`;
  const kind = classifyError({ status, type, apiCode, message });
  const header = (name) => { try { return res.headers.get(name); } catch { return null; } };
  const should = header('x-should-retry');
  return tutorError(kind.code, {
    message, status, apiType: type,
    retryable: should === 'false' ? false : kind.retryable,
    retryAfter: Number(header('retry-after')) || 0,
  });
}

/* ---------- the request ---------- */

const headers = (key, beta) => ({
  'content-type': 'application/json',
  'x-api-key': key,
  'anthropic-version': API_VERSION,
  'anthropic-dangerous-direct-browser-access': 'true',
  ...(beta ? { 'anthropic-beta': beta } : {}),
});

const isHaiku = (model) => /^claude-haiku-5/.test(model);
/** Models with server-side fallback on classifier refusals (tech/claude-api.md §0). */
const hasFallback = (model) => /^claude-(fable-5|mythos-5|opus-5|sonnet-5-[56])/.test(model);

/**
 * The request body. Haiku 5.5 runs without its thinking phase (the wait before the first word);
 * the stronger models cannot switch it off, so they get room for it and the refusal fallback.
 * `model`, `thinking` and `effort` must stay the same within a conversation (prompt cache).
 * @param {{ model?: string, system: object[], messages: { role: string, content: string }[] }} o
 * @returns {object}
 */
export function buildBody({ model = DEFAULT_MODEL, system, messages }) {
  const body = {
    model,
    max_tokens: isHaiku(model) ? 700 : 2000,
    output_config: { effort: 'low' },
    cache_control: { type: 'ephemeral' },      // a moving breakpoint: the whole history so far
    system,
    messages,
  };
  if (isHaiku(model)) body.thinking = { type: 'disabled' };
  else if (hasFallback(model)) body.fallbacks = 'default';
  return body;
}

/**
 * Reads a server-sent event stream: `push` takes decoded text in any pieces, `onEvent` gets the
 * parsed `data:` object of every complete event.
 * @param {(event: any) => void} onEvent
 * @returns {{ push(text: string): void }}
 */
export function createSseReader(onEvent) {
  let buf = '';
  return {
    push(text) {
      buf = (buf + text).replace(/\r\n/g, '\n');
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const data = block.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trimStart()).join('\n');
        if (!data) continue;
        let ev;
        try { ev = JSON.parse(data); } catch { continue; }
        onEvent(ev);
      }
    },
  };
}

/**
 * One streamed request to the Messages API.
 * @param {{ key: string, model?: string, body: object, signal?: AbortSignal,
 *           onText?: (delta: string) => void, fetchImpl?: typeof fetch }} o
 * @returns {Promise<{ text: string, stopReason: string | null, stopDetails: object | null, usage: object }>}
 * @throws an Error with `code` (see errorCs), `retryable`, and `partial` (the text so far)
 */
export async function streamMessage({ key, model, body, signal, onText, fetchImpl }) {
  const doFetch = fetchImpl || globalThis.fetch;
  const full = { ...body, ...(model ? { model } : {}), stream: true };
  let res;
  try {
    res = await doFetch(API_URL, { method: 'POST', headers: headers(key, full.fallbacks ? FALLBACK_BETA : ''), body: JSON.stringify(full), signal });
  } catch (e) {
    if (e?.name === 'AbortError' || signal?.aborted) throw tutorError('cancelled');
    throw tutorError('offline', { retryable: true, message: String(e?.message || e) });
  }
  if (!res.ok) throw await httpError(res);

  let text = '', stopReason = null, stopDetails = null, usage = {}, finished = false, failure = null;
  const sse = createSseReader((ev) => {
    if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') {
      text += ev.delta.text;
      if (onText) onText(ev.delta.text);
    } else if (ev.type === 'message_start') {
      usage = { ...(ev.message?.usage ?? {}) };
    } else if (ev.type === 'message_delta') {
      stopReason = ev.delta?.stop_reason ?? stopReason;
      stopDetails = ev.delta?.stop_details ?? null;
      Object.assign(usage, ev.usage ?? {});
    } else if (ev.type === 'message_stop') {
      finished = true;
    } else if (ev.type === 'error') {
      const kind = classifyError({ type: ev.error?.type, message: ev.error?.message });
      failure = tutorError(kind.code, { message: ev.error?.message, apiType: ev.error?.type, retryable: kind.retryable });
    }                                            // ping, thinking and unknown events: ignored
  });
  try {
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      sse.push(dec.decode(value, { stream: true }));
      if (failure) { try { await reader.cancel(); } catch { /* already closed */ } break; }
    }
  } catch (e) {
    if (e?.name === 'AbortError' || signal?.aborted) throw tutorError('cancelled', { partial: text });
    throw tutorError('dropped', { retryable: true, partial: text, message: String(e?.message || e) });
  }
  if (failure) throw Object.assign(failure, { partial: text });
  if (!finished) throw tutorError('dropped', { retryable: true, partial: text, message: 'stream closed without message_stop' });
  return { text, stopReason, stopDetails, usage };
}

const RETRY_DELAYS = [500, 1500];
const FIRST_TEXT_MS = 7000;
const RETRY_BUDGET_MS = 12000;
const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * One turn: sends the history plus the learner's turn and returns the parsed reply. `onSay`
 * fires for each sentence to speak while the reply is still streaming. A failure is retried
 * (twice at most, 0.5 s and 1.5 s apart) only while nothing has been spoken yet.
 * @param {{ key: string, model?: string, system: object[],
 *           history: { role: "user" | "assistant", content: string }[], user: string,
 *           signal?: AbortSignal, onSay?: (piece: { lang: "de" | "cs", text: string }) => void,
 *           fetchImpl?: typeof fetch, sleep?: (ms: number) => Promise<void>, now?: () => number,
 *           firstTextMs?: number }} o
 * @returns {Promise<ReturnType<ReturnType<typeof createLineParser>["end"]> &
 *           { text: string, usage: object, stopReason: string | null, partial: boolean }>}
 *          text: the assistant turn to append to the history, verbatim
 * @throws an Error with `code` (see errorCs); `spoken`: how many sentences were already said
 */
export async function reply({ key, model = DEFAULT_MODEL, system, history = [], user, signal, onSay, fetchImpl,
  sleep = realSleep, now = Date.now, firstTextMs = FIRST_TEXT_MS }) {
  const body = buildBody({ model, system, messages: [...history, { role: 'user', content: user }] });
  const started = now();
  for (let attempt = 0; ; attempt++) {
    let spoken = 0;
    const parser = createLineParser({ onSay: (piece) => { spoken += 1; if (onSay) onSay(piece); } });
    const ctl = new AbortController();
    const onAbort = () => ctl.abort();
    if (signal) { if (signal.aborted) ctl.abort(); else signal.addEventListener('abort', onAbort, { once: true }); }
    let timedOut = false;
    let timer = setTimeout(() => { timedOut = true; ctl.abort(); }, firstTextMs);
    const gotText = () => { if (timer) { clearTimeout(timer); timer = null; } };
    try {
      const res = await streamMessage({ key, body, signal: ctl.signal, fetchImpl, onText: (d) => { gotText(); parser.push(d); } });
      gotText();
      if (res.stopReason === 'refusal') throw tutorError('refused', { stopDetails: res.stopDetails });
      const parsed = parser.end();
      if (!parsed.say.length) throw tutorError('empty', { retryable: true });
      return { ...parsed, text: res.text, usage: res.usage, stopReason: res.stopReason, partial: false };
    } catch (raw) {
      gotText();
      let err = raw?.code ? raw : tutorError('offline', { retryable: true, message: String(raw?.message || raw) });
      if (err.code === 'cancelled' && timedOut && !signal?.aborted) err = tutorError('timeout', { retryable: true });
      if (err.code === 'cancelled') throw err;
      // the connection broke after she already heard a sentence: keep what arrived
      if (spoken > 0 && err.code !== 'refused') {
        const parsed = parser.end();
        return { ...parsed, text: parsed.raw, usage: {}, stopReason: null, partial: true };
      }
      err.spoken = spoken;
      const wait = Math.max(RETRY_DELAYS[attempt] ?? 0, Math.min((err.retryAfter || 0) * 1000, 3000));
      const canRetry = err.retryable && spoken === 0 && attempt < RETRY_DELAYS.length
        && !(err.retryAfter > 3) && now() - started + wait < RETRY_BUDGET_MS;
      if (!canRetry) throw err;
      await sleep(wait);
      if (signal?.aborted) throw tutorError('cancelled');
    } finally {
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }
}

/**
 * Fills the prompt cache (and opens the connection) before her first sentence: the same model,
 * system and settings as a real turn, `max_tokens: 0`, not streamed. Never throws.
 * @param {{ key: string, model?: string, system: object[], fetchImpl?: typeof fetch, signal?: AbortSignal }} o
 * @returns {Promise<boolean>} true when the API accepted it
 */
export async function prewarm({ key, model = DEFAULT_MODEL, system, fetchImpl, signal }) {
  try {
    if (!key) return false;
    const b = buildBody({ model, system, messages: [{ role: 'user', content: 'warmup' }] });
    const body = { model: b.model, max_tokens: 0, output_config: b.output_config, system: b.system, messages: b.messages };
    if (b.thinking) body.thinking = b.thinking;
    const res = await (fetchImpl || globalThis.fetch)(API_URL, { method: 'POST', headers: headers(key, ''), body: JSON.stringify(body), signal });
    return Boolean(res && res.ok);
  } catch { return false; }
}
