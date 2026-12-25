// Rewards, shared by the closing of a day and by the collection screens (Pohlednice, Byt):
//
//   postcardArt(id)                         → the picture on a postcard: a photograph when one
//                                             fits (js/data/obrazy.js, POHLEDY), else drawn in code
//   postcardFront(reward)                   → the front as a card: cream border, picture, title
//   postcardCard(reward, { voice, world })  → the whole postcard: front, flip, back text, play
//   itemArt(itemId, variantId)              → a small picture of one variant of a flat item
//   itemChoice(reward, { picked, onPick })  → the choice between an item's two variants
//
// `reward` is a day's `closing.reward` from kapitola-N.json. The pictures are small SVG
// drawings in the design's colours (night blue, warm amber); an id without a drawing gets a
// quiet generic one, so a new chapter never shows a hole. Styles: css/day.css, section „odměny“.
//
// The drawn postcards follow the season like the town map: their trees and the courtyard take
// their colours from CSS variables (--pc-…, css/day.css), so in winter no linden is green and
// the courtyard lies under snow in the evening light.

import { h, svg, LEAF, vazby } from './dom.js';
import { obrazPohlednice } from '../data/obrazy.js';
import { postcardsDalsi, itemsDalsi } from './odmeny-dalsi.js';

let serial = 0;
/** Gradient ids must be unique on the page: every drawing gets its own prefix. */
const uid = () => `o${++serial}`;

/* ---------- postcards (300 × 200) ---------- */

/** A sitting cat seen from behind or as a silhouette, about 14 × 26 around (0, 0). */
const cat = (fill, extra = '') => `<g fill="${fill}"${extra}><ellipse cx="0" cy="6" rx="6.6" ry="8.2"/><circle cx="0" cy="-5" r="4.8"/><path d="M-4.4,-7.4 L-3.6,-12.4 L-0.6,-8.8 Z M4.4,-7.4 L3.6,-12.4 L0.6,-8.8 Z"/><path d="M5.6,12.4 C11.6,12.6 12.6,6.4 9.4,3" fill="none" stroke="${fill}" stroke-width="2.4" stroke-linecap="round"/></g>`;

const stars = (pts) => pts.map(([x, y, r = 0.9]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff6dc" opacity=".85"/>`).join('');

/** A cluster of soft leaf blobs: [x, y, r, colour]; a colour starting with "--" is a CSS variable. */
const blobs = (list) => list.map(([x, y, r, c]) => `<circle cx="${x}" cy="${y}" r="${r}" ${c.startsWith('--') ? `style="fill:var(${c})"` : `fill="${c}"`}/>`).join('');

/** Fairy lights in a winter crown: shown only when --pc-lights is 1. */
const lights = (pts) => `<g style="opacity:var(--pc-lights)">${pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" fill="#ffc673" opacity=".35"/><circle cx="${x}" cy="${y}" r="1.3" fill="#fff1c9"/>`).join('')}</g>`;

const POSTCARDS = {
  /* Dům pod lípou: the house at dusk, the attic window lit, the tomcat on the sill */
  p_k1_1: (u) => `
    <defs>
      <linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#131a4b"/><stop offset=".52" stop-color="#4b2f6e"/><stop offset=".86" stop-color="#b9606a"/><stop offset="1" stop-color="#f0a068"/></linearGradient>
      <radialGradient id="${u}g"><stop offset="0" stop-color="#ffd98f" stop-opacity=".85"/><stop offset="1" stop-color="#ffd98f" stop-opacity="0"/></radialGradient>
      <linearGradient id="${u}w" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e9d6c6"/><stop offset="1" stop-color="#b79aa2"/></linearGradient>
      <linearGradient id="${u}l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset="1" stop-color="#f6a94c"/></linearGradient>
    </defs>
    <rect width="300" height="200" fill="url(#${u}s)"/>
    ${stars([[24, 22], [58, 40, 0.7], [96, 16, 1.1], [236, 26], [204, 12, 0.7], [282, 18, 1.1], [40, 70, 0.6], [228, 70, 0.6]])}
    <path d="M262,30 A13,13 0 1 0 276,52 A10.5,10.5 0 0 1 262,30 Z" fill="#ffe9b8" opacity=".92"/>
    <path d="M0,150 C50,136 96,146 150,140 C210,133 262,144 300,134 V200 H0 Z" fill="#2c2764"/>
    <path d="M0,170 C70,160 230,160 300,170 V200 H0 Z" fill="#191b4a"/>
    <path d="M150,200 C152,186 156,178 160,172 H176 C180,180 186,188 196,200 Z" fill="#f3c58a" opacity=".55"/>
    <rect x="186" y="34" width="11" height="24" fill="#6d3340"/>
    <path d="M104,84 L160,34 L216,84 Z" fill="#8f3f3a"/>
    <path d="M104,84 L160,34 L166,39 L116,84 Z" fill="#b3564a"/>
    <rect x="112" y="84" width="96" height="90" fill="url(#${u}w)"/>
    <rect x="112" y="84" width="96" height="5" fill="#8d7486" opacity=".55"/>
    <circle cx="160" cy="62" r="30" fill="url(#${u}g)"/>
    <path d="M151,74 V60 A9,9 0 0 1 169,60 V74 Z" fill="url(#${u}l)"/>
    <path d="M151,74 H169" stroke="#5b2f3a" stroke-width="2.4" stroke-linecap="round"/>
    <g transform="translate(160 66.4) scale(.52)">${cat('#3a1d2c')}</g>
    ${[[122, 98, 1], [182, 98, 0], [122, 130, 0], [182, 130, 1]].map(([x, y, lit]) => `<rect x="${x}" y="${y}" width="16" height="20" rx="2" fill="${lit ? `url(#${u}l)` : '#5b5a93'}"/><path d="M${x + 8},${y} V${y + 20} M${x},${y + 10} H${x + 16}" stroke="#6a4a5c" stroke-width="1.2"/>`).join('')}
    <path d="M152,174 V152 A8,8 0 0 1 168,152 V174 Z" fill="#5c2f2c"/>
    <circle cx="164.4" cy="163" r="1.2" fill="#ffd98f"/>
    <rect x="147" y="173" width="26" height="4" rx="1.5" fill="#9c8494"/>
    <path d="M77,176 C78,150 76,132 80,112 L88,112 C90,134 89,152 91,176 Z" fill="#3a2440"/>
    ${blobs([[66, 100, 20, '--pc-leaf-1'], [98, 96, 22, '--pc-leaf-2'], [82, 76, 24, '--pc-leaf-3'], [62, 78, 15, '--pc-leaf-2'], [104, 76, 15, '--pc-leaf-3'], [84, 58, 15, '--pc-leaf-4'], [72, 92, 9, '--pc-leaf-5'], [96, 66, 7, '--pc-leaf-6']])}
    ${lights([[60, 92], [76, 70], [92, 84], [104, 100], [86, 54], [68, 108]])}
    <path d="M0,190 C90,182 210,182 300,190 V200 H0 Z" fill="#12143c"/>`,

  /* Dvorek s kolem: the wall, the bicycle, the tomcat asleep in the basket. Afternoon sun in
     the green months; in winter the yard lies under snow in the evening light (css/day.css). */
  p_k1_2: (u) => `
    <defs>
      <linearGradient id="${u}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--pc-wall-0)"/><stop offset="1" style="stop-color:var(--pc-wall-1)"/></linearGradient>
      <linearGradient id="${u}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--pc-floor-0)"/><stop offset="1" style="stop-color:var(--pc-floor-1)"/></linearGradient>
      <radialGradient id="${u}g"><stop offset="0" stop-opacity=".9" style="stop-color:var(--pc-sun)"/><stop offset="1" stop-opacity="0" style="stop-color:var(--pc-sun)"/></radialGradient>
    </defs>
    <rect width="300" height="200" fill="url(#${u}w)"/>
    <circle cx="236" cy="44" r="70" fill="url(#${u}g)" style="opacity:var(--pc-sun-o)"/>
    <circle cx="241" cy="100" r="64" fill="url(#${u}g)" style="opacity:var(--pc-lamp-o)"/>
    <g opacity=".5" stroke-width="1.4" stroke-linecap="round" style="stroke:var(--pc-brick)"><path d="M22,96 H58 M40,110 H84 M214,84 H262 M236,98 H284 M150,62 H186"/></g>
    <rect x="218" y="70" width="46" height="60" rx="3" style="fill:var(--pc-frame)"/>
    <rect x="223" y="75" width="16" height="50" style="fill:var(--pc-pane-0)"/><rect x="243" y="75" width="16" height="50" style="fill:var(--pc-pane-1)"/>
    <rect x="214" y="128" width="54" height="6" rx="2" style="fill:var(--pc-sill)"/>
    <rect y="146" width="300" height="54" fill="url(#${u}f)"/>
    <g opacity=".55" style="fill:var(--pc-cobble)">${[0, 1, 2].map((row) => Array.from({ length: 11 }, (_, k) => `<ellipse cx="${k * 30 + (row % 2 ? 15 : 0)}" cy="${158 + row * 15}" rx="12" ry="5"/>`).join('')).join('')}</g>
    <path d="M214,128 C222,123 258,123 268,128 Z M0,150 C40,142 92,148 140,144 C196,140 250,148 300,142 V152 H0 Z" style="fill:var(--pc-snow);opacity:var(--pc-lights)"/>
    <ellipse cx="150" cy="178" rx="78" ry="6" fill="#2a1d3c" opacity=".4"/>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--pc-bike)">
      <circle cx="108" cy="150" r="27" stroke-width="3.4"/><circle cx="192" cy="150" r="27" stroke-width="3.4"/>
      <g stroke-width="1" opacity=".6"><path d="M108,123 V177 M81,150 H135 M89,131 L127,169 M127,131 L89,169 M192,123 V177 M165,150 H219 M173,131 L211,169 M211,131 L173,169"/></g>
      <path d="M108,150 L130,108 H172 L148,150 Z M130,108 L148,150 M172,108 L192,150 M168,98 L174,112" stroke="#c9503e" stroke-width="3.6" style="stroke:#c9503e"/>
      <path d="M124,104 H138" stroke-width="4.4"/><path d="M160,96 H178 C183,96 184,90 180,88" stroke-width="3"/>
      <circle cx="148" cy="150" r="5" stroke-width="2.6"/>
    </g>
    <path d="M172,78 H214 L208,106 H178 Z" fill="#b98448"/>
    <g stroke="#8a5a2c" stroke-width="1.1" opacity=".8"><path d="M176,86 H210 M177,94 H209 M180,78 L184,106 M190,78 L191,106 M200,78 L199,106 M208,78 L204,106"/></g>
    <path d="M170,78 H216" stroke="#8a5a2c" stroke-width="3" stroke-linecap="round"/>
    <path d="M176,78 C178,64 196,60 206,70 C210,73 211,76 211,78 Z" fill="#e58a3c"/>
    <path d="M182,72 C186,67 192,66 197,69" stroke="#c96a26" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <circle cx="203" cy="70" r="6.4" fill="#ee9a4a"/>
    <path d="M198.4,66.4 L199,60.6 L202.6,64.6 Z M207.6,66.4 L207.2,60.6 L203.6,64.6 Z" fill="#e58a3c"/>
    <path d="M200.6,70.6 q1.4,1.4 2.8,0 M204.6,70.6 q1.4,1.4 2.8,0" stroke="#5a2f1c" stroke-width="1" fill="none" stroke-linecap="round"/>
    <path d="M177,79 C170,82 168,90 172,95" stroke="#e58a3c" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M-6,22 C40,6 84,28 128,12" stroke-width="5" fill="none" stroke-linecap="round" style="stroke:var(--pc-wood)"/>
    <g style="opacity:var(--pc-lights)" stroke-width="2.2" fill="none" stroke-linecap="round"><path d="M18,18 C22,34 30,44 34,52 M58,20 C62,34 70,40 78,48 M96,20 C98,30 104,34 112,36" style="stroke:var(--pc-wood)"/><path d="M-6,20 C40,4 84,26 128,10" stroke="#f3f5ff" stroke-width="2"/></g>
    ${blobs([[10, 26, 17, '--pc-sun-1'], [38, 16, 15, '--pc-sun-2'], [62, 30, 16, '--pc-sun-1'], [88, 18, 14, '--pc-sun-3'], [112, 22, 12, '--pc-sun-2'], [26, 42, 11, '--pc-sun-3'], [76, 42, 9, '--pc-sun-4'], [130, 10, 9, '--pc-sun-3']])}
    ${lights([[14, 24], [34, 50], [52, 20], [78, 46], [92, 22], [112, 34], [128, 12]])}`,

  /* Kavárna v noci: the square through linden branches, the tomcat trotting off with the ribbon */
  p_k1_3: (u) => `
    <defs>
      <linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070b26"/><stop offset=".6" stop-color="#1b1f55"/><stop offset="1" stop-color="#3a2c68"/></linearGradient>
      <linearGradient id="${u}l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0bd"/><stop offset="1" stop-color="#f6a646"/></linearGradient>
      <radialGradient id="${u}g"><stop offset="0" stop-color="#ffc878" stop-opacity=".75"/><stop offset="1" stop-color="#ffc878" stop-opacity="0"/></radialGradient>
      <linearGradient id="${u}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2f66"/><stop offset="1" stop-color="#15173f"/></linearGradient>
    </defs>
    <rect width="300" height="200" fill="url(#${u}s)"/>
    ${stars([[70, 30], [104, 14, 1.1], [150, 36, 0.7], [186, 18], [226, 34, 0.7], [128, 52, 0.6], [206, 54, 0.6], [164, 10, 0.8]])}
    <path d="M0,112 L18,98 L36,112 V92 L62,74 L88,92 V104 L104,94 L120,104 V150 H0 Z" fill="#1c1d50"/>
    <g fill="#ffd487" opacity=".55"><rect x="14" y="118" width="6" height="8"/><rect x="56" y="98" width="6" height="8"/><rect x="72" y="118" width="6" height="8"/><rect x="100" y="112" width="5" height="7"/></g>
    <path d="M150,62 L214,34 L288,62 V150 H150 Z" fill="#2a2459"/>
    <path d="M144,64 L214,32 L294,64 L288,70 L214,40 L150,70 Z" fill="#4a3566"/>
    <g fill="#ffd487" opacity=".7"><rect x="176" y="74" width="12" height="15" rx="1.5"/><rect x="246" y="74" width="12" height="15" rx="1.5"/></g>
    <rect x="211" y="74" width="12" height="15" rx="1.5" fill="#4b4a86"/>
    <ellipse cx="220" cy="140" rx="96" ry="40" fill="url(#${u}g)"/>
    <rect x="162" y="110" width="40" height="40" rx="3" fill="url(#${u}l)"/><rect x="238" y="110" width="40" height="40" rx="3" fill="url(#${u}l)"/>
    <path d="M182,110 V150 M162,128 H202 M258,110 V150 M238,128 H278" stroke="#7a4a3a" stroke-width="1.6"/>
    <path d="M210,150 V118 A10,10 0 0 1 230,118 V150 Z" fill="#6a3327"/><path d="M213,150 V119 A7,7 0 0 1 227,119 V150 Z" fill="url(#${u}l)" opacity=".8"/>
    <path d="M154,108 H286 L292,98 H148 Z" fill="#b3473f"/>
    <g fill="#f8e6c8">${[0, 1, 2, 3, 4, 5].map((k) => `<path d="M${160 + k * 24},108 H${172 + k * 24} L${170 + k * 24},98 H${158 + k * 24} Z"/>`).join('')}</g>
    <rect y="150" width="300" height="50" fill="url(#${u}f)"/>
    <g fill="#6a5a94" opacity=".5">${[0, 1, 2].map((row) => Array.from({ length: 11 }, (_, k) => `<ellipse cx="${k * 30 + (row % 2 ? 15 : 0)}" cy="${160 + row * 14}" rx="12" ry="4.6"/>`).join('')).join('')}</g>
    <path d="M160,152 H280 L296,200 H140 Z" fill="#ffc878" opacity=".16"/>
    <g transform="translate(118 158)">
      <ellipse cx="2" cy="14" rx="20" ry="3" fill="#06071c" opacity=".5"/>
      <path d="M-16,2 C-24,-2 -26,-14 -20,-20" stroke="#e58a3c" stroke-width="4.2" fill="none" stroke-linecap="round"/>
      <ellipse cx="0" cy="2" rx="15" ry="7.4" fill="#e58a3c"/>
      <path d="M-9,8 L-11,14 M-3,9 L-2,14 M7,9 L6,14 M12,7 L15,13" stroke="#d97a30" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="16" cy="-5" r="6.6" fill="#ee9a4a"/>
      <path d="M11.4,-9 L11.6,-15 L15.6,-11 Z M20.4,-9.4 L21.4,-15 L17,-11.4 Z" fill="#e58a3c"/>
      <circle cx="18.6" cy="-6" r="1" fill="#2a1420"/>
      <path d="M21,-2 C27,-1 30,4 27,9 C25.6,11.6 27,14 30,14.6" stroke="#e0463c" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path d="M21,-2 C24,2 22,7 18,10" stroke="#c93a34" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <circle cx="18" cy="11.4" r="2" fill="none" stroke="#ffd487" stroke-width="1.3"/>
    </g>
    ${blobs([[-4, 8, 24, '#121b45'], [24, 4, 20, '#172253'], [50, 10, 17, '#121b45'], [74, 2, 15, '#172253'], [10, 34, 14, '#172253'], [38, 30, 12, '#121b45'], [94, 8, 10, '#121b45'], [304, 10, 24, '#121b45'], [276, 4, 19, '#172253'], [252, 12, 15, '#121b45'], [290, 36, 13, '#172253'], [232, 4, 11, '#172253']])}`,
};

/* chapters 2 and 3 (js/ui/odmeny-dalsi.js) */
Object.assign(POSTCARDS, postcardsDalsi({ cat, stars, blobs, lights }));

/** A postcard nobody has drawn yet: dusk over the hill and the linden leaf. */
const POSTCARD_FALLBACK = (u) => `
    <defs><linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#131a4b"/><stop offset=".6" stop-color="#4b2f6e"/><stop offset="1" stop-color="#c9725f"/></linearGradient></defs>
    <rect width="300" height="200" fill="url(#${u}s)"/>
    ${stars([[40, 30], [96, 18, 1.1], [220, 28], [264, 50, 0.7], [160, 44, 0.7]])}
    <path d="M0,150 C60,128 130,142 190,132 C240,124 274,138 300,130 V200 H0 Z" fill="#2c2764"/>
    <path d="M0,174 C80,162 220,162 300,174 V200 H0 Z" fill="#191b4a"/>
    <g transform="translate(126 62) scale(2)" color="#f9ba62" style="--leaf-vein:#3a2440">${LEAF}</g>`;

/** The drawn front of a postcard. */
function drawnArt(id, label) {
  const draw = POSTCARDS[id] ?? POSTCARD_FALLBACK;
  return svg('0 0 300 200', draw(uid()), { class: 'pc-art', preserveAspectRatio: 'xMidYMid slice', role: 'img', 'aria-label': label });
}

/**
 * The picture on the front of a postcard: a photograph when one fits (js/data/obrazy.js),
 * otherwise the drawing. A photograph that cannot load gives way to the drawing.
 * @param {string} id reward id ("p_k1_1")
 * @param {string} [titleCs] read to screen readers
 * @returns {SVGSVGElement | HTMLImageElement}
 */
export function postcardArt(id, titleCs = '') {
  const label = titleCs ? `Pohlednice: ${titleCs}` : 'Pohlednice';
  const photo = obrazPohlednice(id);
  if (!photo) return drawnArt(id, label);
  const img = h('img', { class: 'pc-art pc-photo', src: photo.src, alt: label, style: `object-position:${photo.pos}`, decoding: 'async', draggable: 'false' });
  img.addEventListener('error', () => {
    img.closest('.pc-front')?.classList.remove('is-photo');
    img.replaceWith(drawnArt(id, label));
  }, { once: true });
  return img;
}

/**
 * The front of a postcard as a card, framed like a printed one: the cream border, the picture
 * (photograph or drawing) and the title on the cream strip under it.
 * @param {{ id: string, titleCs?: string }} reward a "postcard" reward
 * @returns {HTMLElement}
 */
export function postcardFront(reward) {
  const art = postcardArt(reward.id, reward.titleCs);
  return h('div', { class: 'pc-face pc-front' + (art.tagName === 'IMG' ? ' is-photo' : '') },
    art,
    reward.titleCs ? h('span', { class: 'pc-title', text: reward.titleCs }) : null);
}

const STAMP = '<rect x="1.5" y="1.5" width="33" height="41" rx="2.5" fill="#f8efdd" stroke="#c9a77a" stroke-dasharray="2.2 2.2"/><rect x="5" y="5" width="26" height="34" rx="1.5" fill="#1b1f55"/><g transform="translate(6 9) scale(1)" color="#f9ba62" style="--leaf-vein:#1b1f55">' + LEAF + '</g>';

const canSpeak = (voice) => {
  try { const c = voice?.caps?.(); return Boolean(c && (c.ttsNatural || c.ttsBuiltin)); } catch { return false; }
};

/**
 * A postcard that can be turned over: the drawing in front, the German greeting with its Czech
 * translation and a play button on the back.
 * @param {{ id: string, titleCs?: string, backDe?: string, backCs?: string, backPron?: string,
 *           fromWho?: string }} reward a "postcard" reward
 * @param {{ voice?: any, world?: { cast?: { id: string, name: string }[] }, flipped?: boolean }} [opts]
 *        voice: js/core/voice.js (the play button appears only when the phone can speak);
 *        world: svet.json, for the sender's name; flipped: start with the text side up
 * @returns {HTMLElement}
 */
export function postcardCard(reward, { voice = null, world = null, flipped = false } = {}) {
  const from = world?.cast?.find((c) => c.id === reward.fromWho)?.name ?? '';
  const play = canSpeak(voice) && reward.backDe
    ? h('button', { type: 'button', class: 'pill pc-play', onclick: (e) => { e.stopPropagation(); try { voice.say(reward.backDe); } catch { /* speech is optional */ } } },
      svg('0 0 20 20', '<path d="M6.2,3.6 L16.2,10 L6.2,16.4 Z" fill="currentColor"/>', { class: 'ico-f amber' }), 'Přehrát')
    : null;
  const front = postcardFront(reward);
  const back = h('div', { class: 'pc-face pc-back' },
    h('div', { class: 'pc-head' },
      h('span', { class: 'pc-from', text: from ? `Píše ti ${from}` : 'Pohled z Lindenau' }),
      svg('0 0 36 44', STAMP, { class: 'pc-stamp' })),
    h('p', { class: 'pc-de', lang: 'de', text: reward.backDe ?? '' }),
    reward.backPron ? h('p', { class: 'pc-pron' }, h('span', { text: 'čti: ' }), reward.backPron) : null,
    h('p', { class: 'pc-cs', text: reward.backCs ?? '' }),
    play);
  const inner = h('div', { class: 'pc-inner' }, front, back);
  const card = h('div', { class: 'pc' }, inner);
  const label = h('span');
  const flip = h('button', { type: 'button', class: 'btn-quiet pc-flip' },
    svg('0 0 24 24', '<path d="M4.6,9.4 C6.4,5.6 10.2,4 13.8,5 C17,5.9 19.2,8.6 19.4,11.8 M19.6,7.4 V11.9 H15.2 M19.4,14.6 C17.6,18.4 13.8,20 10.2,19 C7,18.1 4.8,15.4 4.6,12.2 M4.4,16.6 V12.1 H8.8"/>', { class: 'ico' }),
    label);

  let turned = false;
  const set = (on) => {
    turned = on;
    card.classList.toggle('is-flipped', on);
    front.setAttribute('aria-hidden', String(on));
    back.setAttribute('aria-hidden', String(!on));
    if (play) play.tabIndex = on ? 0 : -1;
    label.textContent = on ? 'Otočit na obrázek' : 'Otočit a přečíst';
  };
  set(Boolean(flipped));
  flip.addEventListener('click', () => set(!turned));
  card.addEventListener('click', () => set(!turned));
  return h('div', { class: 'pc-wrap' }, card, flip);
}

/* ---------- flat items (120 × 120) ---------- */

const halo = (u, c = '#ffd487') => `<defs><radialGradient id="${u}h"><stop offset="0" stop-color="${c}" stop-opacity=".34"/><stop offset=".7" stop-color="${c}" stop-opacity=".06"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs><circle cx="60" cy="60" r="58" fill="url(#${u}h)"/>`;

const steam = '<g fill="none" stroke="#fff" stroke-linecap="round" opacity=".5"><path d="M50,36 C45,29 55,25 50,17" stroke-width="2.6"/><path d="M63,35 C59,29 67,26 63,20" stroke-width="2"/></g>';

const mug = (u, body, shade, rim, inside, deco) => `${halo(u)}
  <ellipse cx="57" cy="97" rx="31" ry="5" fill="#06071c" opacity=".45"/>
  <defs><linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${body}"/><stop offset="1" stop-color="${shade}"/></linearGradient></defs>
  <path d="M80,54 C95,52 97,74 80,78" fill="none" stroke="${shade}" stroke-width="6.5" stroke-linecap="round"/>
  <path d="M30,46 H84 V78 C84,90 76,96 64,96 H50 C38,96 30,90 30,78 Z" fill="url(#${u}b)"/>
  <ellipse cx="57" cy="46" rx="27" ry="6.4" fill="${rim}"/>
  <ellipse cx="57" cy="46.8" rx="23.4" ry="4.8" fill="${inside}"/>
  ${deco}${steam}`;

const clockFace = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fffaf0"/>
  ${Array.from({ length: 12 }, (_, k) => { const a = (k * Math.PI) / 6; const r1 = r - (k % 3 ? 3 : 5.5); const r2 = r - 1.6; return `<path d="M${(cx + r1 * Math.sin(a)).toFixed(1)},${(cy - r1 * Math.cos(a)).toFixed(1)} L${(cx + r2 * Math.sin(a)).toFixed(1)},${(cy - r2 * Math.cos(a)).toFixed(1)}" stroke="#3a2f52" stroke-width="${k % 3 ? 1 : 1.8}" stroke-linecap="round"/>`; }).join('')}
  <path d="M${cx},${cy} L${cx - r * 0.34},${cy - r * 0.36} M${cx},${cy} L${cx + r * 0.52},${cy - r * 0.44}" stroke="#1d1538" stroke-width="2.4" stroke-linecap="round"/>
  <circle cx="${cx}" cy="${cy}" r="2" fill="#c98a2c"/>`;

const mat = (u, deco) => `${halo(u)}
  <ellipse cx="60" cy="92" rx="48" ry="6" fill="#06071c" opacity=".4"/>
  <defs><linearGradient id="${u}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7ad6c"/><stop offset="1" stop-color="#b98848"/></linearGradient></defs>
  <path d="M24,44 H96 L110,86 H10 Z" fill="url(#${u}m)"/>
  <path d="M28.6,49 H91.4 L102.6,81 H17.4 Z" fill="none" stroke="#8a5f2c" stroke-width="1.6" stroke-dasharray="3 2.6" opacity=".8"/>
  <g stroke="#e9c88c" stroke-width="1" opacity=".45"><path d="M30,56 H90 M26,66 H94 M21,76 H99"/></g>
  ${deco}`;

const ITEMS = {
  i_hrnek: {
    a: (u) => mug(u, '#3f63c4', '#22357e', '#dfe6ff', '#4a2a1c',
      [[40, 60], [55, 58], [70, 61], [47, 72], [63, 73], [76, 74], [38, 84], [55, 86], [70, 86]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.7" fill="#fff" opacity=".92"/>`).join('')),
    b: (u) => mug(u, '#fbf0dc', '#cdb292', '#fffaf0', '#4a2a1c',
      `<g transform="translate(43 56) scale(1.18)" color="#4f8f5c" style="--leaf-vein:#2c5a3a">${LEAF}</g>`),
  },
  i_hodiny: {
    a: (u) => `${halo(u)}
      <defs><linearGradient id="${u}r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe09a"/><stop offset=".5" stop-color="#d9a13e"/><stop offset="1" stop-color="#9c6a1c"/></linearGradient></defs>
      <circle cx="62" cy="64" r="38" fill="#06071c" opacity=".35"/>
      <circle cx="60" cy="60" r="38" fill="url(#${u}r)"/>
      <circle cx="60" cy="60" r="32.4" fill="#8a5a16"/>
      ${clockFace(60, 60, 31)}`,
    b: (u) => `${halo(u)}
      <defs><linearGradient id="${u}w" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a5a34"/><stop offset=".5" stop-color="#6b4226"/><stop offset="1" stop-color="#4a2c1a"/></linearGradient></defs>
      <path d="M38,34 L60,14 L82,34 Z" fill="#5a3620"/>
      <rect x="36" y="32" width="48" height="76" rx="6" fill="url(#${u}w)"/>
      <rect x="44" y="72" width="32" height="30" rx="3" fill="#2a1a16"/>
      <path d="M60,72 V90" stroke="#e2b356" stroke-width="2" stroke-linecap="round"/>
      <circle cx="60" cy="92" r="6.4" fill="#e2b356"/><circle cx="58.4" cy="90.4" r="2" fill="#fff3c4" opacity=".8"/>
      <circle cx="60" cy="52" r="17.4" fill="#e2b356"/>
      ${clockFace(60, 52, 15)}`,
  },
  i_rohozka: {
    a: (u) => mat(u, '<text x="60" y="73" text-anchor="middle" font-family="Fraunces, Georgia, serif" font-size="19" font-weight="600" fill="#3a2414" transform="translate(60 73) scale(1 .82) translate(-60 -73)">Hallo</text>'),
    b: (u) => mat(u, `<g transform="translate(58 64) scale(1.15 .96)">${cat('#3a2414')}</g>`),
  },
  i_lampa: {
    a: (u) => `${halo(u, '#ffe2a0')}
      <defs><linearGradient id="${u}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fae7a"/><stop offset="1" stop-color="#2c6a48"/></linearGradient>
      <radialGradient id="${u}l"><stop offset="0" stop-color="#fff0bd" stop-opacity=".95"/><stop offset="1" stop-color="#ffd487" stop-opacity="0"/></radialGradient>
      <linearGradient id="${u}m" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffe09a"/><stop offset="1" stop-color="#a8762a"/></linearGradient></defs>
      <ellipse cx="60" cy="102" rx="30" ry="4.6" fill="#06071c" opacity=".45"/>
      <ellipse cx="60" cy="66" rx="34" ry="20" fill="url(#${u}l)"/>
      <path d="M57,52 H63 V92 H57 Z" fill="url(#${u}m)"/>
      <path d="M40,100 C40,92 50,90 60,90 C70,90 80,92 80,100 Z" fill="url(#${u}m)"/>
      <path d="M24,52 C24,36 40,26 60,26 C80,26 96,36 96,52 Z" fill="url(#${u}g)"/>
      <path d="M24,52 H96" stroke="#ffe9b0" stroke-width="3" stroke-linecap="round"/>
      <path d="M36,40 C42,32 52,29 60,29" stroke="#b9ecc8" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/>
      <path d="M72,56 V66" stroke="#a8762a" stroke-width="1.4"/><circle cx="72" cy="68" r="2" fill="#e2b356"/>`,
    b: (u) => `${halo(u, '#ffe2a0')}
      <defs><radialGradient id="${u}l"><stop offset="0" stop-color="#fff0bd" stop-opacity=".9"/><stop offset="1" stop-color="#ffd487" stop-opacity="0"/></radialGradient>
      <linearGradient id="${u}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9c48a"/><stop offset="1" stop-color="#b98848"/></linearGradient>
      <clipPath id="${u}c"><path d="M36,50 C36,28 46,14 60,14 C74,14 84,28 84,50 Z"/></clipPath></defs>
      <ellipse cx="60" cy="108" rx="24" ry="3.8" fill="#06071c" opacity=".45"/>
      <ellipse cx="60" cy="48" rx="40" ry="30" fill="url(#${u}l)"/>
      <path d="M60,50 V104" stroke="#3a2a2a" stroke-width="3" stroke-linecap="round"/>
      <path d="M42,108 C42,103 52,102 60,102 C68,102 78,103 78,108 Z" fill="#3a2a2a"/>
      <path d="M36,50 C36,28 46,14 60,14 C74,14 84,28 84,50 Z" fill="url(#${u}r)"/>
      <g clip-path="url(#${u}c)" stroke="#8a5f2c" stroke-width="1.2" opacity=".75" fill="none">
        <path d="M30,22 H90 M30,30 H90 M30,38 H90 M30,46 H90"/>
        <path d="M44,10 C40,24 38,38 38,52 M52,10 C50,24 49,38 49,52 M60,10 V52 M68,10 C70,24 71,38 71,52 M76,10 C80,24 82,38 82,52"/>
      </g>
      <path d="M36,50 H84" stroke="#fff0bd" stroke-width="2.6" stroke-linecap="round"/>`,
  },
};

/* chapters 2 and 3 (js/ui/odmeny-dalsi.js) */
Object.assign(ITEMS, itemsDalsi({ halo, cat, LEAF }));

/** An item nobody has drawn yet: a small parcel. */
const ITEM_FALLBACK = (u) => `${halo(u)}
  <ellipse cx="60" cy="96" rx="32" ry="5" fill="#06071c" opacity=".45"/>
  <rect x="32" y="46" width="56" height="46" rx="5" fill="#c69a5b"/><path d="M32,60 H88 M60,46 V92" stroke="#8a5f2c" stroke-width="3"/>
  <path d="M60,46 C50,34 40,40 48,46 M60,46 C70,34 80,40 72,46" fill="none" stroke="#e0463c" stroke-width="3" stroke-linecap="round"/>`;

/**
 * A small picture of one variant of a flat item.
 * @param {string} itemId reward id ("i_hrnek")
 * @param {string} variantId "a" | "b"
 * @param {string} [label] read to screen readers; decorative when omitted
 * @returns {SVGSVGElement}
 */
export function itemArt(itemId, variantId, label = '') {
  const draw = ITEMS[itemId]?.[variantId] ?? ITEM_FALLBACK;
  return svg('9 8 102 104', draw(uid()), label ? { class: 'it-art', role: 'img', 'aria-label': label } : { class: 'it-art' });
}

/**
 * The choice between the variants of an item: two picture cards, one tap picks.
 * @param {{ id: string, titleCs?: string, de?: string, pron?: string,
 *           variants?: { id: string, nameCs: string }[] }} reward an "item" reward
 * @param {{ picked?: string | null, onPick?: (variantId: string) => void }} [opts]
 *        picked: the variant she already has; onPick: called on every tap (store it with
 *        session.chooseItem)
 * @returns {HTMLElement}
 */
export function itemChoice(reward, { picked = null, onPick = () => {} } = {}) {
  const cards = (reward.variants ?? []).map((v) => {
    const card = h('button', { type: 'button', class: 'it-card', 'aria-pressed': String(v.id === picked) },
      itemArt(reward.id, v.id),
      h('span', { class: 'it-name', text: vazby(v.nameCs) }));
    card.addEventListener('click', () => {
      for (const other of cards) other.setAttribute('aria-pressed', String(other === card));
      onPick(v.id);
    });
    return card;
  });
  return h('div', { class: 'it' },
    h('p', { class: 'it-title' },
      h('span', { class: 'it-cs', text: reward.titleCs ?? '' }),
      reward.de ? h('span', { class: 'it-de', lang: 'de', text: reward.de }) : null,
      reward.pron ? h('span', { class: 'it-pron', text: `čti: ${reward.pron}` }) : null),
    h('div', { class: 'it-grid' }, cards));
}
