// Nastavení: the two API keys and their transfer by QR code, Josefina's voice, the test of
// voice and microphone, the conversation toggles of the old app (same nem.* keys) with the pace
// of waiting, what Josefina remembers, a preview of season and part of day, „Začít příběh
// znovu“, and at the very bottom a quiet link to the previous version of the app (stara/).

import { keysLink, loadProgress } from '../core/store.js';
import { memoryCs } from '../core/shell.js';
import { getPreview, setPreview } from './vzhled.js';
import { h, icon, confirmButton } from './dom.js';
import * as audio from '../core/audio.js';

/** The same tiny library, from the same address, as the live app loads on demand. */
const QR_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';

const MODELS = [
  ['claude-haiku-5-5', 'Rychlá (Haiku 5.5), vhodná pro plynulý rozhovor'],
  ['claude-opus-5-5', 'Důkladnější (Opus 5.5), pomalejší a dražší'],
];
const VOICES = [
  ['coral', 'Coral (vřelý ženský)'], ['marin', 'Marin (přirozený ženský)'], ['shimmer', 'Shimmer (jemný ženský)'],
  ['sage', 'Sage (klidný)'], ['alloy', 'Alloy (neutrální)'], ['cedar', 'Cedar (klidný mužský)'],
  ['nova', 'Nova (jen starší hlas, do ledna 2027)'],
];
/** "nem.pace": how long a pause ends her turn (js/core/sound.js). */
const PACES = [
  ['rychle', 'Rychle: stačí krátká odmlka'],
  ['klidne', 'Klidně: obvyklé tempo'],
  ['trpelive', 'Trpělivě: počkám i na delší odmlku'],
];
const CHECK_DE = 'Hallo! Hörst du mich gut?';
const CHECK_LISTEN_MS = 15000;
/** [label, key under "nem.", default]: exactly the toggles of the live app. */
const TOGGLES = [
  ['Číst Josefininy odpovědi nahlas', 'auto', true],
  ['Poslouchat hned po Josefinině odpovědi', 'hands', true],
  ['Pomalá výslovnost', 'slow', false],
  ['Ukazovat český překlad', 'showcs', true],
];
const SEASONS = [['', 'Podle času'], ['jaro', 'Jaro'], ['leto', 'Léto'], ['podzim', 'Podzim'], ['zima', 'Zima']];
const PARTS = [['', 'Podle času'], ['rano', 'Ráno'], ['den', 'Den'], ['vecer', 'Večer'], ['noc', 'Noc']];

/**
 * @param {HTMLElement} root
 * @param {any} app see ARCHITEKTURA.md, section 6
 * @param {{ keysImported?: boolean }} [ctx]
 */
export function render(root, app, ctx = {}) {
  const { store, voice } = app;

  /* ----- keys, model, voice ----- */
  const key = secretInput('api-key', 'sk-ant-…', store.get('key', ''));
  const oa = secretInput('oa-key', 'sk-…', store.get('oaKey', ''));
  const model = select('api-model', MODELS, store.get('model', 'claude-haiku-5-5'));
  const voiceSel = select('oa-voice', VOICES, store.get('voice', 'coral'));
  const out = h('p', { class: 'status', id: 'key-status', role: 'status' });
  // the live app's confirmation, word for word
  if (ctx.keysImported) out.textContent = 'Klíče z počítače jsou uložené v tomto telefonu. Můžete začít mluvit.';
  const qrBox = h('div', { class: 'qr', id: 'qr-box', hidden: true });

  const saveFields = () => {
    store.set('key', key.input.value.trim()); store.set('model', model.value);
    store.set('oaKey', oa.input.value.trim()); store.set('voice', voiceSel.value);
  };

  const save = h('button', { type: 'button', class: 'btn-quiet amber', id: 'save-keys', text: 'Uložit', onclick: async () => {
    saveFields();
    if (!voice.hasKey()) { out.textContent = 'Uloženo. Bez klíče Anthropic funguje všechno kromě volného rozhovoru s Josefinou.'; return; }
    out.textContent = 'Uloženo. Zkouším spojení…'; save.disabled = true;
    try {
      await voice.askClaude([{ role: 'user', content: 'Reply with only this JSON: {"ok": true}' }]);
      out.textContent = 'Hotovo, klíč funguje. Můžeš začít mluvit.';
    } catch (e) {
      out.textContent = voice.errorCs(e, 'Uloženo, ale spojení se nepovedlo. Zkontroluj připojení k internetu a zkus to znovu.');
    }
    save.disabled = false;
  } });

  const sample = h('button', { type: 'button', class: 'btn-quiet', id: 'voice-sample', text: 'Přehrát ukázku hlasu', onclick: () => {
    store.set('oaKey', oa.input.value.trim()); store.set('voice', voiceSel.value);
    voice.say('Hallo! Ich bin Josefina. Wie geht es dir heute?');
  } });

  /* ----- „Vyzkoušet hlas a mikrofon“: one sentence out, one sentence in, and what worked ----- */
  const checkOut = h('div', { class: 'check', id: 'check-out', role: 'status' });
  let checking = false, checkListening = false, checkStop = null, alive = true;
  const checkBtn = h('button', { type: 'button', class: 'btn-quiet wrap', id: 'voice-check', onclick: () => {
    if (checkListening) { audio.finishNow(); return; }
    if (!checking) runCheck();
  } }, icon('mic'), h('span', { text: 'Vyzkoušet hlas a mikrofon' }));
  const checkLabel = (text) => { checkBtn.lastChild.textContent = text; };
  const checkNote = (text) => checkOut.replaceChildren(h('p', { class: 'check-note', text }));

  async function runCheck() {
    checking = true;
    audio.unlock();                                   // inside the tap: phones play sound only then
    store.set('oaKey', oa.input.value.trim()); store.set('voice', voiceSel.value);
    audio.resetProviders();                           // everything gets a new chance
    checkLabel('Zkouším…'); checkBtn.disabled = true;
    checkNote('Zkouším hlas. Měla bys slyšet jednu německou větu.');

    /* 1. the voice */
    const t0 = performance.now();
    let played = false, ms = NaN;
    try {
      await audio.speak([{ text: CHECK_DE, lang: 'de' }], { slow: false, fresh: true, onStart: () => { played = true; ms = performance.now() - t0; } });
    } catch { /* reported below as "no voice" */ }
    if (!alive) return;
    const caps = audio.caps();
    const tts = { provider: played ? audio.timings().sound?.provider ?? null : caps.ttsBuiltin ? 'builtin' : null, ms, played, failures: audio.failures().tts };

    /* 2. the microphone and the recogniser */
    let stt = {};
    checkNote('Teď řekni něco německy, třeba „Guten Tag“. Poslouchám…');
    checkLabel('Hotovo'); checkBtn.disabled = false; checkListening = true;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), CHECK_LISTEN_MS);
    checkStop = () => { clearTimeout(timer); ctl.abort(); };
    try {
      const heard = await audio.listen({ mode: 'de', signal: ctl.signal, onState: (state) => { if (alive && state === 'working') { checkLabel('Zkouším…'); checkBtn.disabled = true; } } });
      stt = { provider: heard.provider ?? null, ms: audio.timings().stt?.ms, heard: heard.de, reason: heard.reason, failures: audio.failures().stt };
    } catch (e) {
      stt = { mic: e?.code || 'no_mic', failures: audio.failures().stt };
    }
    clearTimeout(timer);
    checkStop = null;
    audio.closeMic();
    checkListening = false; checking = false;
    if (!alive) return;

    /* 3. what worked, in plain Czech (never a key, never a server's text) */
    const lines = audio.reportCs({ oaKey: Boolean(store.get('oaKey', '')), online: caps.online, tts, stt });
    checkOut.replaceChildren(h('ul', { class: 'check-list' }, lines.map((l) => h('li', { class: l.ok ? 'is-ok' : null }, l.ok ? icon('tick') : h('i', { class: 'check-dot', 'aria-hidden': 'true' }), h('span', { text: l.text })))));
    checkLabel('Vyzkoušet znovu'); checkBtn.disabled = false;
  }

  const qrBtn = h('button', { type: 'button', class: 'btn-quiet wrap', id: 'qr-button', text: 'Přenést klíče do telefonu (QR kód)', onclick: async () => {
    saveFields();
    if (!voice.hasKey()) { out.textContent = 'Nejdřív vlož klíč Anthropic.'; return; }
    out.textContent = 'Připravuji QR kód…';
    try {
      if (!window.qrcode) await loadScript(QR_LIB);
      const q = window.qrcode(0, 'L'); q.addData(keysLink(store, window.location)); q.make();
      const pic = h('div', { class: 'pic' }); pic.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
      qrBox.replaceChildren(pic,
        h('div', { text: 'Namiř na kód fotoaparát telefonu a otevři odkaz. Klíče se uloží do telefonu samy.' }),
        h('strong', { text: 'Kód nikomu neukazuj ani neposílej, obsahuje tvoje klíče.' }),
        h('button', { type: 'button', class: 'btn-quiet', text: 'Skrýt kód', onclick: () => { qrBox.hidden = true; qrBox.replaceChildren(); } }));
      qrBox.hidden = false; out.textContent = '';
    } catch (e) { out.textContent = 'QR kód se nepodařilo vytvořit. Zkontroluj připojení k internetu.'; }
  } });

  const keys = h('section', { class: 'sec', 'aria-labelledby': 'sec-keys' },
    h('h2', { class: 'h-sec', id: 'sec-keys', text: 'Klíče a hlas' }),
    h('p', { class: 'lead', text: 'Volný rozhovor s Josefinou běží na Claude API. Klíč se uloží jen v tomto telefonu a posílá se pouze na api.anthropic.com. Příběh, věty i opakování fungují bez klíče.' }),
    h('div', { class: 'card' },
      field('api-key', 'API klíč Anthropic', key.node),
      field('api-model', 'Kvalita odpovědí', model),
      field('oa-key', 'API klíč OpenAI pro přirozený hlas (nepovinné)', oa.node),
      field('oa-voice', 'Josefinin hlas', voiceSel),
      h('div', { class: 'row' }, save, sample),
      checkBtn, checkOut,
      qrBtn,
      out, qrBox),
    h('p', { class: 'lead' }, 'Bez klíče OpenAI mluví Josefina hlasem telefonu. S klíčem z ', extLink('https://platform.openai.com/api-keys', 'platform.openai.com'), ' mluví přirozeným hlasem a taky ti lépe rozumí; platí se podle délky řeči. Když se hlas nepodaří načíst, použije se hlas telefonu. Tlačítko „Vyzkoušet hlas a mikrofon“ ti řekne, co právě funguje.'),
    h('p', { class: 'lead' }, 'Klíč Anthropic vytvoříš na ', extLink('https://platform.claude.com/settings/keys', 'platform.claude.com'), '. Nejlepší je samostatný klíč jen pro tuhle aplikaci s měsíčním limitem útraty.'),
  );

  /* ----- the old app's toggles, and how long Josefina waits ----- */
  const savedPace = store.get('pace', 'klidne');
  const pace = select('talk-pace', PACES, PACES.some(([v]) => v === savedPace) ? savedPace : 'klidne');
  pace.addEventListener('change', () => store.set('pace', pace.value));
  const paceField = field('talk-pace', 'Tempo čekání', pace);
  paceField.append(h('p', { class: 'hint', text: 'Jak dlouhá odmlka znamená, že jsi domluvila. Než začneš mluvit, počká Josefina vždycky, jak dlouho budeš potřebovat.' }));
  const toggles = h('section', { class: 'sec', 'aria-labelledby': 'sec-talk' },
    h('h2', { class: 'h-sec', id: 'sec-talk', text: 'Rozhovor' }),
    h('div', { class: 'card' },
      h('div', { class: 'toggles' },
        TOGGLES.map(([label, name, dflt]) => toggle(label, store.get(name, dflt) === true, (on) => store.set(name, on), 'tg-' + name))),
      paceField),
  );

  /* ----- what Josefina remembers ----- */
  const memBody = h('div', { class: 'card', id: 'mem-box' });
  const drawMem = () => {
    if (!app.mem.length) {
      memBody.replaceChildren(h('p', { class: 'empty', text: 'Zatím nic. Až si spolu budete povídat, Josefina si zapamatuje pár drobností, třeba co ráda piješ.' }));
      return;
    }
    memBody.replaceChildren(
      h('ul', { class: 'mem-list' }, app.mem.map((entry) => {
        // what she chose in the story has a Czech label („Ráno piješ“ · „kávu“); what Josefina
        // noted in conversation is already a whole sentence
        const { label, value } = memoryCs(entry);
        const text = label ? `${label} ${value}` : value;
        return h('li', null,
          label
            ? h('span', { class: 'm-text' }, h('span', { class: 'm-label', text: label }), ' ', h('span', { class: 'm-value', text: value }))
            : h('span', { class: 'm-text', text: value }),
          h('button', { type: 'button', class: 'btn-quiet', text: 'Smazat', 'aria-label': `Smazat vzpomínku: ${text}`, onclick: () => {
            const at = app.mem.indexOf(entry);
            if (at >= 0) app.mem.splice(at, 1);
            store.set('lin.mem', app.mem);
            drawMem();
          } }));
      })),
      confirmButton({
        label: 'Smazat všechno',
        question: 'Opravdu smazat všechno, co si Josefina pamatuje?',
        yes: 'Ano, smazat všechno',
        onYes: () => { app.mem.length = 0; store.set('lin.mem', app.mem); drawMem(); },
      }));
  };
  drawMem();
  const memory = h('section', { class: 'sec', 'aria-labelledby': 'sec-mem' },
    h('h2', { class: 'h-sec', id: 'sec-mem', text: 'Co si Josefina pamatuje' }),
    h('p', { class: 'lead', text: 'Tyhle vzpomínky jsou uložené jen v tomhle telefonu. K umělé inteligenci se dostanou jen jako součást rozhovoru s Josefinou, nikam jinam.' }),
    memBody,
  );

  /* ----- look: a preview of another season or hour (memory only) ----- */
  const chosen = getPreview();
  const season = select('look-season', SEASONS, chosen.season ?? '');
  const part = select('look-part', PARTS, chosen.part ?? '');
  season.addEventListener('change', () => setPreview({ season: season.value }));
  part.addEventListener('change', () => setPreview({ part: part.value }));
  const look = h('section', { class: 'sec', 'aria-labelledby': 'sec-look' },
    h('h2', { class: 'h-sec', id: 'sec-look', text: 'Vzhled' }),
    h('p', { class: 'lead', text: 'Městečko se mění s ročním obdobím a denní dobou. Tady si můžeš na zkoušku prohlédnout i jiné; po novém otevření aplikace se zase řídí kalendářem a hodinami.' }),
    h('div', { class: 'card' },
      field('look-season', 'Roční období', season),
      field('look-part', 'Denní doba', part),
      h('a', { class: 'btn-quiet', href: '#mesto', text: 'Podívat se na městečko' })),
  );

  /* ----- start the story again ----- */
  const restartOut = h('p', { class: 'status', role: 'status' });
  const restart = h('section', { class: 'sec', 'aria-labelledby': 'sec-restart' },
    h('h2', { class: 'h-sec', id: 'sec-restart', text: 'Příběh' }),
    confirmButton({
      label: 'Začít příběh znovu',
      question: 'Opravdu začít znovu? Příběh se vrátí na první den, opakování začne od začátku a Josefina zapomene, co si o tobě pamatuje. Klíče, opravy a výsledky z frází zůstanou.',
      yes: 'Ano, začít znovu',
      onYes: () => {
        store.del('lin'); store.del('lin.srs'); store.del('lin.mem');
        const fresh = loadProgress(store, app.today()).progress;
        for (const k of Object.keys(app.progress)) delete app.progress[k];
        Object.assign(app.progress, fresh);
        for (const k of Object.keys(app.srs)) delete app.srs[k];
        app.mem.length = 0;
        drawMem();
        restartOut.textContent = 'Hotovo. Příběh začíná znovu prvním dnem.';
      },
    }),
    restartOut,
  );

  root.append(h('div', { class: 'page settings' },
    h('header', { class: 'page-head' },
      h('a', { class: 'page-back', href: '#mesto', 'aria-label': 'Zpět do Městečka' }, icon('back')),
      h('h1', { class: 'h-title', text: 'Nastavení' })),
    keys, toggles, memory, look, restart,
    // the safety net, at the very bottom and quiet: the previous version of the app
    h('footer', { class: 'old-app' },
      h('a', { class: 'old-link', href: './stara/', text: 'Původní verze aplikace' }),
      h('p', { class: 'hint', text: 'Kdyby tu něco nefungovalo, stará podoba je pořád tady.' })),
  ));

  return () => {
    alive = false;
    if (checkStop) checkStop();
    if (checking) { audio.stop(); audio.closeMic(); }
  };
}

/* ---------- small builders ---------- */

function field(id, label, control) {
  return h('div', { class: 'field' }, h('label', { for: id, text: label }), control);
}

function select(id, options, value) {
  const node = h('select', { class: 'select', id }, options.map(([v, text]) => h('option', { value: v, text })));
  node.value = value;
  if (node.selectedIndex < 0) node.selectedIndex = 0;
  return node;
}

/** A password field with „Ukázat“ / „Skrýt“. */
function secretInput(id, placeholder, value) {
  const input = h('input', { class: 'input', type: 'password', id, placeholder, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
  input.value = typeof value === 'string' ? value : '';
  const btn = h('button', { type: 'button', class: 'btn-quiet', 'aria-pressed': 'false', 'aria-controls': id, text: 'Ukázat', onclick: () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Skrýt' : 'Ukázat';
    btn.setAttribute('aria-pressed', String(show));
  } });
  return { input, node: h('div', { class: 'with-btn' }, input, btn) };
}

function toggle(label, value, onChange, id) {
  const box = h('input', { type: 'checkbox', id });
  box.checked = value;
  box.addEventListener('change', () => onChange(box.checked));
  return h('label', { class: 'toggle', for: id }, box, h('span', { class: 'track', 'aria-hidden': 'true' }), h('span', { class: 'tg-label', text: label }));
}

function extLink(href, text) {
  return h('a', { href, target: '_blank', rel: 'noopener noreferrer', text });
}

function loadScript(src) {
  return new Promise((ok, no) => {
    const sc = document.createElement('script');
    sc.src = src; sc.onload = ok; sc.onerror = no;
    document.head.append(sc);
  });
}
