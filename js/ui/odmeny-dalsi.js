// The drawn rewards of chapters 2 (the café), 3 (the bakery) and 4 (the market): five postcards
// and twelve things for the flat, each thing in two variants. Drawn in the same manner as chapter 1's
// (js/ui/odmeny.js, which owns the shared pieces and hands them in): small SVG pictures in the
// design's colours, night blue and warm amber.
//
//   postcardsDalsi(tools) → { p_k2_2, p_k2_3, p_k3_1, p_k3_2, p_k3_3 }   (300 × 200 each)
//   itemsDalsi(tools)     → { i_polstar, i_vesacek, i_talirek, i_zidle,
//                             i_kosik, i_pokladnicka, i_stul, i_kalendar,
//                             i_misa, i_svicka, i_vaha, i_panev }           (120 × 120, variants a / b)
//
// „Kavárna na náměstí“ (p_k2_1) is not here: its front is the café painting (js/data/obrazy.js).
// Every function takes a prefix `u` for its gradient ids, which must be unique on the page.

/** The pretzel of the town map (60 × 72 box, centre about 30, 44). */
const PRETZEL = 'M20.5,52 C25.5,44 31.5,39.5 37.5,33.5 C43.5,27.5 51.6,33 50,43 C48.4,53 38,59 30,59 C22,59 11.6,53 10,43 C8.4,33 16.5,27.5 22.5,33.5 C28.5,39.5 34.5,44 39.5,52';

const n1 = (n) => Number(n.toFixed(1));

/** A wooden pretzel sign with its centre at (x, y); `k` scales the map's pretzel. */
const pretzel = (x, y, k, edge = '#5f2d22', wood = '#c0792e') => `<g transform="translate(${x} ${y}) scale(${k}) translate(-30 -44)" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${PRETZEL}" stroke="${edge}" stroke-width="7.4"/><path d="${PRETZEL}" stroke="${wood}" stroke-width="4.8"/></g>`;

/** A round loaf sitting on the line y, centre x, half-width r. */
const loaf = (x, y, r, fill) => `<path d="M${n1(x - r)},${y} C${n1(x - r)},${n1(y - r * 1.25)} ${n1(x + r)},${n1(y - r * 1.25)} ${n1(x + r)},${y} Z" fill="${fill}"/>`;

/** Cobbles: three staggered rows of flat stones. */
const cobbles = (y, fill, o = 0.5, step = 14) => `<g fill="${fill}" opacity="${o}">${[0, 1, 2].map((row) => Array.from({ length: 11 }, (_, k) => `<ellipse cx="${k * 30 + (row % 2 ? 15 : 0)}" cy="${y + row * step}" rx="12" ry="4.6"/>`).join('')).join('')}</g>`;

/** One floury paw print at (x, y), pointing along `deg` (0 = up), size `k`. */
const paw = (x, y, deg, k, fill = '#fffaf0') => `<g transform="translate(${n1(x)} ${n1(y)}) rotate(${Math.round(deg)}) scale(${k})" fill="${fill}"><ellipse cx="0" cy="1.2" rx="2.5" ry="2.1"/><circle cx="-2.7" cy="-1.6" r="1"/><circle cx="-1" cy="-3" r="1"/><circle cx="1" cy="-3" r="1"/><circle cx="2.7" cy="-1.6" r="1"/></g>`;

/** A paper bakery bag standing on the line y, left edge x, width w, height hgt. */
const bag = (x, y, w, hgt, fill = '#f3e6cf', fold = '#d9c6a4') => {
  const teeth = 4, t = w / (teeth * 2);
  let top = `M${x},${y} V${n1(y - hgt)}`;
  for (let i = 0; i < teeth; i++) top += ` l${n1(t)},${n1(-t * 0.9)} l${n1(t)},${n1(t * 0.9)}`;
  return `<path d="${top} V${y} Z" fill="${fill}"/><path d="M${n1(x + w * 0.68)},${n1(y - hgt + 1)} V${y}" stroke="${fold}" stroke-width="${n1(Math.max(0.8, w * 0.05))}" fill="none"/>`;
};

/** A candle flame whose foot stands at (x, y); `k` scales it. */
const flame = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0,-17 C6,-9 6.4,-3 0,0 C-6.4,-3 -6,-9 0,-17 Z" fill="#ffc94a"/><path d="M0,-10 C2.6,-6 2.6,-2.4 0,-1 C-2.6,-2.4 -2.6,-6 0,-10 Z" fill="#fff6d0"/></g>`;

/** The fruit that looks out of the bowl: an apple, a second one and a pear. */
const FRUIT = `<circle cx="43" cy="52" r="12.5" fill="#c9503e"/><circle cx="38.8" cy="47.4" r="3" fill="#ffffff" opacity=".26"/>
        <path d="M43,40 C43,36.4 44.8,34.4 47,33.4" stroke="#5c3a22" stroke-width="1.8" fill="none" stroke-linecap="round"/>
        <circle cx="64" cy="47.4" r="13" fill="#e2a23a"/><circle cx="59.6" cy="42.6" r="3" fill="#ffffff" opacity=".26"/>
        <path d="M64,35 C64,31.4 65.8,29.4 68,28.4" stroke="#5c3a22" stroke-width="1.8" fill="none" stroke-linecap="round"/>
        <path d="M84,30 C88,30 89.6,35 89.4,40 C95,44 96,54 91,61 H76 C71,54 72.6,44 78.4,40 C78.2,35 80,30 84,30 Z" fill="#9db85a"/>
        <path d="M84,30 C84,27 85,25.4 86.8,24.6" stroke="#5c3a22" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
const BOWL = 'M20,60 H100 C100,82 84,94 60,94 C36,94 20,82 20,60 Z';

/** White dots round the rim of the enamel pan. */
const rimDots = Array.from({ length: 16 }, (_, i) => {
  const a = Math.PI * 2 * i / 16;
  return `<circle cx="${n1(52 + 33 * Math.cos(a))}" cy="${n1(60.4 + 25.2 * Math.sin(a))}" r="1.5"/>`;
}).join('');

/** The ticks round the dial of the kitchen scale. */
const dialTicks = Array.from({ length: 12 }, (_, i) => {
  const a = Math.PI * 2 * i / 12;
  return `M${n1(60 + 12 * Math.cos(a))},${n1(74 + 12 * Math.sin(a))} L${n1(60 + 14.4 * Math.cos(a))},${n1(74 + 14.4 * Math.sin(a))}`;
}).join(' ');

/**
 * @param {{ cat: (fill: string, extra?: string) => string, stars: (pts: number[][]) => string,
 *           blobs: (list: (number | string)[][]) => string, lights: (pts: number[][]) => string }} tools
 * @returns {Record<string, (u: string) => string>}
 */
export function postcardsDalsi({ cat, stars, blobs, lights }) {
  /** A warmly lit pane. */
  const lit = (u) => `<linearGradient id="${u}l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0bd"/><stop offset="1" stop-color="#f6a646"/></linearGradient>`;

  return {
    /* Piano a šest lžiček: the corner of the café, the lid open, six spoons in a row on the keys,
       the tomcat with his bow sitting on the stool as if he had nothing to do with it */
    p_k2_2: (u) => {
      const blacks = [0, 1, 3, 4, 5, 7, 8, 10, 11, 12, 14, 15, 17, 18, 19].map((k) => `<rect x="${n1(69.4 + k * 7.6)}" y="110" width="3.6" height="7.4" rx=".6"/>`).join('');
      const spoons = Array.from({ length: 6 }, (_, k) => {
        const x = 80 + k * 24;
        return `<path d="M${x},117.4 V128.6" stroke="#b9bfd9" stroke-width="1.7" stroke-linecap="round"/><ellipse cx="${x}" cy="114.2" rx="2.9" ry="3.9" fill="#eef1fb"/><ellipse cx="${x - 0.7}" cy="113.4" rx="1" ry="1.7" fill="#fff" opacity=".8"/>`;
      }).join('');
      return `
    <defs>
      <linearGradient id="${u}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1f55"/><stop offset="1" stop-color="#3a2c68"/></linearGradient>
      <linearGradient id="${u}p" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a5634"/><stop offset=".5" stop-color="#6b4226"/><stop offset="1" stop-color="#4a2c1a"/></linearGradient>
      <linearGradient id="${u}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3040"/><stop offset="1" stop-color="#1f1630"/></linearGradient>
      <radialGradient id="${u}g"><stop offset="0" stop-color="#ffc878" stop-opacity=".8"/><stop offset="1" stop-color="#ffc878" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="300" height="200" fill="url(#${u}w)"/>
    <circle cx="96" cy="46" r="112" fill="url(#${u}g)"/>
    <rect x="236" y="34" width="42" height="32" rx="2" fill="#6a4a2c"/><rect x="240" y="38" width="34" height="24" fill="#7f8fc0" opacity=".55"/>
    <path d="M240,62 L252,48 L260,56 L266,50 L274,62 Z" fill="#3d4f8a" opacity=".7"/>
    <rect y="156" width="300" height="44" fill="url(#${u}f)"/>
    <path d="M0,156 H300" stroke="#6a4a5c" stroke-width="1.4" opacity=".6"/>
    <path d="M96,0 V18" stroke="#33182e" stroke-width="1.6"/>
    <path d="M80,32 C80,21 87,18 96,18 C105,18 112,21 112,32 Z" fill="#e9b85a"/><ellipse cx="96" cy="33" rx="7" ry="2.6" fill="#fffbe6"/>
    <ellipse cx="140" cy="166" rx="92" ry="6" fill="#06071c" opacity=".45"/>
    <path d="M62,58 H218 L212,42 H68 Z" fill="#7a4c2e"/><path d="M68,42 H212" stroke="#a8703f" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M196,58 L204,44" stroke="#3a2216" stroke-width="1.6" stroke-linecap="round"/>
    <rect x="62" y="56" width="156" height="104" rx="3" fill="url(#${u}p)"/>
    <rect x="74" y="64" width="132" height="34" rx="2" fill="none" stroke="#3a2216" stroke-width="1.5" opacity=".8"/>
    <path d="M112,96 H168 L163,76 H117 Z" fill="#5a3620"/><path d="M122,82 H158 M124,88 H156" stroke="#f3e6cf" stroke-width="1.2" opacity=".55"/>
    <rect x="56" y="102" width="168" height="8" rx="2" fill="#44281a"/>
    <rect x="64" y="110" width="152" height="13" fill="#fbf4e6"/>
    <g stroke="#cdbfa6" stroke-width=".6">${Array.from({ length: 19 }, (_, k) => `<path d="M${n1(71.6 + k * 7.6)},110 V123"/>`).join('')}</g>
    <g fill="#1d1538">${blacks}</g>
    <rect x="56" y="123" width="168" height="7" rx="2" fill="#5a3620"/>
    <rect x="74" y="136" width="132" height="18" rx="2" fill="none" stroke="#3a2216" stroke-width="1.5" opacity=".8"/>
    <rect x="58" y="130" width="9" height="32" fill="#44281a"/><rect x="213" y="130" width="9" height="32" fill="#44281a"/>
    <rect x="130" y="157" width="7" height="3.4" rx="1.4" fill="#e2b356"/><rect x="143" y="157" width="7" height="3.4" rx="1.4" fill="#e2b356"/>
    ${spoons}
    <ellipse cx="258" cy="180" rx="24" ry="3.4" fill="#06071c" opacity=".45"/>
    <path d="M247,150 L242.6,180 M269,150 L273.4,180 M258,152 V180" stroke="#44281a" stroke-width="3.6" stroke-linecap="round"/>
    <path d="M238,144 v5 a20,5.4 0 0 0 40,0 v-5 Z" fill="#6a2c24"/><ellipse cx="258" cy="144" rx="20" ry="5.4" fill="#9c4436"/>
    <g transform="translate(258 126) scale(1.28)">${cat('#e58a3c')}</g>
    <path d="M258,121.4 l-8,-4.6 v9.2 Z M258,121.4 l8,-4.6 v9.2 Z" fill="#e0463c"/><circle cx="258" cy="121.4" r="2.1" fill="#c93a34"/>`;
    },

    /* Bílé stopy: early morning on the square; floury paw prints lead from the café door across
       the cobbles to the bakery under its wooden pretzel */
    p_k2_3: (u) => {
      let prints = '';
      const P = [[76, 162], [150, 196], [262, 162]];   // from the café door, down towards us, up to the bakery door
      const at = (t) => [0, 1].map((i) => (1 - t) * (1 - t) * P[0][i] + 2 * (1 - t) * t * P[1][i] + t * t * P[2][i]);
      for (let k = 0; k < 11; k++) {
        const t = 0.04 + k * 0.092, [x, y] = at(t), [x2, y2] = at(t + 0.01);
        const dir = Math.atan2(y2 - y, x2 - x), side = k % 2 ? 1 : -1;
        const size = 0.78 + 0.62 * Math.sin(Math.PI * t);
        prints += paw(x - Math.sin(dir) * 3.4 * side * size, y + Math.cos(dir) * 3.4 * side * size, (dir * 180) / Math.PI + 90, size);
      }
      return `
    <defs>
      <linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2158"/><stop offset=".42" stop-color="#5a3f7a"/><stop offset=".78" stop-color="#d98a78"/><stop offset="1" stop-color="#f7c48a"/></linearGradient>
      <linearGradient id="${u}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a5a94"/><stop offset="1" stop-color="#2f2862"/></linearGradient>
      <radialGradient id="${u}g"><stop offset="0" stop-color="#ffc878" stop-opacity=".7"/><stop offset="1" stop-color="#ffc878" stop-opacity="0"/></radialGradient>
      ${lit(u)}
    </defs>
    <rect width="300" height="200" fill="url(#${u}s)"/>
    ${stars([[30, 14], [112, 10, 0.7], [150, 24, 0.6], [188, 12, 0.8], [276, 20, 0.6]])}
    <path d="M96,112 L112,98 L128,112 V96 L150,80 L172,96 V112 L184,102 L196,112 V160 H96 Z" fill="#3a2f66"/>
    <g fill="#ffd487" opacity=".6"><rect x="108" y="118" width="6" height="8"/><rect x="146" y="100" width="6" height="8"/><rect x="160" y="122" width="6" height="8"/></g>
    <path d="M0,50 H98 V160 H0 Z" fill="#2f2862"/>
    <path d="M0,46 H102 V54 H0 Z" fill="#4a3566"/>
    <g fill="#ffd487" opacity=".65"><rect x="16" y="66" width="12" height="15" rx="1.5"/><rect x="62" y="66" width="12" height="15" rx="1.5"/></g>
    <rect x="12" y="112" width="34" height="38" rx="3" fill="url(#${u}l)"/><path d="M29,112 V150 M12,130 H46" stroke="#7a4a3a" stroke-width="1.5"/>
    <path d="M60,160 V122 A11,11 0 0 1 82,122 V160 Z" fill="#6a3327"/><path d="M63.4,160 V123 A7.6,7.6 0 0 1 78.6,123 V160 Z" fill="url(#${u}l)" opacity=".85"/>
    <path d="M0,108 H100 L106,97 H0 Z" fill="#b3473f"/>
    <g fill="#f8e6c8">${[0, 1, 2, 3].map((k) => `<path d="M${6 + k * 26},108 H${19 + k * 26} L${21 + k * 26},97 H${8 + k * 26} Z"/>`).join('')}</g>
    <path d="M200,86 L248,46 L296,86 V160 H200 Z" fill="#3f3470"/>
    <path d="M194,90 L248,45 L302,90" fill="none" stroke="#5e4c86" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="210" y="108" width="36" height="40" rx="3" fill="url(#${u}l)"/>
    <path d="M210,126 H246 M210,140 H246" stroke="#8d4b2c" stroke-width="1.6"/>
    ${loaf(219, 126, 4.6, '#b35e2a')}${loaf(231, 126, 5, '#a04f27')}${loaf(240.4, 126, 3.8, '#b35e2a')}${loaf(218, 140, 3.6, '#c0672c')}${loaf(227, 140, 3.6, '#a9552a')}${loaf(236, 140, 3.6, '#c0672c')}
    <path d="M256,160 V116 H282 V160 Z" fill="#5c2f2c"/><rect x="260" y="120" width="18" height="16" rx="1.5" fill="url(#${u}l)" opacity=".9"/>
    <path d="M254,96 H286 M262,96 V100 M278,96 V100" stroke="#231a3f" stroke-width="1.6" stroke-linecap="round" fill="none"/>
    ${pretzel(270, 106, 0.36, '#5f2d22', '#e2a54a')}
    <rect y="158" width="300" height="42" fill="url(#${u}f)"/>
    ${cobbles(166, '#9a8bbf', 0.42, 12)}
    <ellipse cx="58" cy="166" rx="56" ry="13" fill="url(#${u}g)"/><ellipse cx="250" cy="166" rx="60" ry="13" fill="url(#${u}g)"/>
    ${prints}`;
    },

    /* Pekárna pod preclíkem: the shop at dawn; in the open door a cat asleep on a flour sack,
       white all over except for one ginger ear */
    p_k3_1: (u) => `
    <defs>
      <linearGradient id="${u}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3070"/><stop offset="1" stop-color="#4b3d7c"/></linearGradient>
      <linearGradient id="${u}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a5a94"/><stop offset="1" stop-color="#2f2862"/></linearGradient>
      <radialGradient id="${u}g"><stop offset="0" stop-color="#ffc878" stop-opacity=".75"/><stop offset="1" stop-color="#ffc878" stop-opacity="0"/></radialGradient>
      ${lit(u)}
    </defs>
    <rect width="300" height="200" fill="url(#${u}w)"/>
    <g stroke="#5e4f92" stroke-width="1.3" stroke-linecap="round" opacity=".55"><path d="M16,30 H44 M30,44 H66 M236,34 H270 M252,48 H286 M150,22 H176 M262,112 H288 M270,126 H292"/></g>
    <path d="M0,0 H300 V10 H0 Z" fill="#231a3f" opacity=".55"/>
    <ellipse cx="88" cy="110" rx="100" ry="76" fill="url(#${u}g)"/><ellipse cx="214" cy="120" rx="64" ry="80" fill="url(#${u}g)"/>
    <rect x="22" y="60" width="132" height="94" rx="4" fill="#231a3f"/>
    <rect x="28" y="66" width="120" height="82" rx="2" fill="url(#${u}l)"/>
    <path d="M88,66 V148" stroke="#231a3f" stroke-width="3"/>
    <rect x="28" y="102" width="120" height="3" fill="#8d4b2c"/><rect x="28" y="134" width="120" height="3" fill="#8d4b2c"/>
    ${loaf(44, 102, 9, '#b35e2a')}${loaf(68, 102, 10, '#a04f27')}${loaf(108, 102, 9.4, '#a9552a')}${loaf(132, 102, 8.6, '#c0672c')}
    ${pretzel(44, 124, 0.42, '#6a3320', '#b9652a')}${pretzel(68, 124, 0.42, '#6a3320', '#c9742e')}
    ${loaf(104, 134, 6, '#d48a44')}${loaf(118, 134, 6, '#c9742e')}${loaf(132, 134, 6, '#d48a44')}
    <path d="M16,154 H160 V160 H16 Z" fill="#5e4c86"/>
    <path d="M182,166 V52 H248 V166 Z" fill="#231a3f"/>
    <path d="M187,166 V57 H243 V166 Z" fill="url(#${u}l)"/>
    <path d="M243,57 L262,66 V166 H243 Z" fill="#6a3327"/><path d="M247,74 L258,79 V110 L247,108 Z" fill="#8a4a36"/><circle cx="248.6" cy="120" r="1.6" fill="#e2b356"/>
    <path d="M190,24 H240" stroke="#231a3f" stroke-width="2.4" stroke-linecap="round"/><path d="M203,24 V31 M227,24 V31" stroke="#231a3f" stroke-width="1.4"/>
    ${pretzel(215, 39, 0.6, '#5f2d22', '#e2a54a')}
    <path d="M196,166 C191,146 198,134 215,134 C232,134 239,146 234,166 Z" fill="#efe6d2"/>
    <path d="M207,136 C209,130 221,130 223,136" fill="none" stroke="#c9b48c" stroke-width="1.6" stroke-linecap="round"/><path d="M204,150 H226" stroke="#c9b48c" stroke-width="1.2" opacity=".7"/>
    <ellipse cx="213" cy="128" rx="16" ry="7.4" fill="#fbf8f2"/>
    <path d="M198,130 C200,137 214,137 224,134" fill="none" stroke="#fbf8f2" stroke-width="4" stroke-linecap="round"/>
    <circle cx="226.4" cy="124.6" r="6.2" fill="#fffdf8"/>
    <path d="M221.6,121.6 L221.4,114.6 L226,119 Z" fill="#fffdf8"/><path d="M231.2,121.6 L232,114.6 L227,119 Z" fill="#e58a3c"/>
    <path d="M223.4,125.4 q1.4,1.3 2.8,0 M227.6,125.4 q1.4,1.3 2.8,0" stroke="#8a7a6a" stroke-width=".9" fill="none" stroke-linecap="round"/>
    <rect y="164" width="300" height="36" fill="url(#${u}f)"/>
    ${cobbles(172, '#9a8bbf', 0.42, 11)}
    <ellipse cx="214" cy="172" rx="62" ry="12" fill="url(#${u}g)"/><ellipse cx="88" cy="170" rx="80" ry="10" fill="url(#${u}g)" opacity=".7"/>
    ${paw(152, 181, 62, 1.05)}${paw(167, 175.4, 58, 0.95)}${paw(183, 171, 66, 0.85)}`,

    /* Snídaně na dvorku: the long table with its checked cloth, mugs, jam and an enormous bag of
       rolls; under the table a cat white with flour. The linden branch follows the season. */
    p_k3_2: (u) => `
    <defs>
      <linearGradient id="${u}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7d49a"/><stop offset="1" stop-color="#e8a56a"/></linearGradient>
      <linearGradient id="${u}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8d6a66"/><stop offset="1" stop-color="#5a4160"/></linearGradient>
      <radialGradient id="${u}g"><stop offset="0" stop-color="#fff3c9" stop-opacity=".9"/><stop offset="1" stop-color="#fff3c9" stop-opacity="0"/></radialGradient>
      <clipPath id="${u}c"><path d="M66,118 H240 L246,128 V142 H60 V128 Z"/></clipPath>
    </defs>
    <rect width="300" height="200" fill="url(#${u}w)"/>
    <circle cx="246" cy="36" r="74" fill="url(#${u}g)"/>
    <g opacity=".5" stroke="#c98652" stroke-width="1.4" stroke-linecap="round"><path d="M150,34 H186 M170,48 H212 M18,84 H52 M36,98 H76"/></g>
    <rect x="228" y="50" width="44" height="54" rx="3" fill="#7a4a3c"/><rect x="233" y="55" width="15" height="44" fill="#f9e2b0"/><rect x="252" y="55" width="15" height="44" fill="#f3d39a"/><rect x="224" y="102" width="52" height="6" rx="2" fill="#93604a"/>
    <rect y="146" width="300" height="54" fill="url(#${u}f)"/>
    ${cobbles(158, '#b48e84', 0.55, 15)}
    <ellipse cx="154" cy="179" rx="108" ry="5" fill="#2a1d3c" opacity=".4"/>
    <path d="M70,142 L60,179 M92,142 L102,179 M214,142 L204,179 M236,142 L246,179 M65,163 H97 M209,163 H241" stroke="#8a5f2c" stroke-width="4.2" stroke-linecap="round"/>
    <g transform="translate(154 162) scale(.96)">${cat('#f4f1ea')}</g>
    <path d="M158.2,155 L159,150.2 L156,153.6 Z" fill="#e58a3c"/>
    <path d="M52,119 H254 L262,128 H44 Z" fill="#d9b27a"/>
    <path d="M66,118 H240 L246,128 V142 H60 V128 Z" fill="#fffaf0"/>
    <g clip-path="url(#${u}c)" stroke="#c9503e" opacity=".5"><path d="M72,112 V146 M88,112 V146 M104,112 V146 M120,112 V146 M136,112 V146 M152,112 V146 M168,112 V146 M184,112 V146 M200,112 V146 M216,112 V146 M232,112 V146" stroke-width="6"/><path d="M56,123 H250 M56,135 H250" stroke-width="5"/></g>
    <path d="M60,142 H246" stroke="#e6d8c0" stroke-width="1.4"/>
    <circle cx="150" cy="80" r="8" fill="#d48a44"/><circle cx="164" cy="74" r="9" fill="#e2a25a"/><circle cx="179" cy="79" r="8.4" fill="#d48a44"/><circle cx="171" cy="84" r="7" fill="#c9742e"/>
    <path d="M160,70.6 l5,-2.4 M175,75 l5,-2" stroke="#fff1cf" stroke-width="1.2" stroke-linecap="round" opacity=".8"/>
    ${bag(140, 119, 48, 34)}
    <circle cx="200" cy="113" r="6" fill="#e2a25a"/><circle cx="212" cy="114" r="5.4" fill="#d48a44"/>
    <path d="M102,108 C108,107 108,116 102,115" fill="none" stroke="#2c4696" stroke-width="2.4"/><rect x="88" y="105" width="14" height="14" rx="2.4" fill="#3f63c4"/>
    <path d="M124,109 C129,108 129,116 124,115" fill="none" stroke="#cdb292" stroke-width="2.2"/><rect x="111" y="106" width="13" height="13" rx="2.4" fill="#fbf0dc"/>
    <path d="M238,108 C244,107 244,116 238,115" fill="none" stroke="#9c3a2c" stroke-width="2.4"/><rect x="224" y="105" width="14" height="14" rx="2.4" fill="#c9503e"/>
    <rect x="72" y="105" width="11" height="14" rx="2" fill="#b3372c"/><rect x="71" y="102" width="13" height="4" rx="1.4" fill="#e2b356"/>
    <path d="M-6,22 C36,6 76,28 118,12" stroke-width="5" fill="none" stroke-linecap="round" style="stroke:var(--pc-wood)"/>
    <g style="opacity:var(--pc-lights)" stroke-width="2.2" fill="none" stroke-linecap="round"><path d="M18,18 C22,34 30,44 34,52 M58,20 C62,32 68,38 74,44 M92,20 C94,28 100,32 106,34" style="stroke:var(--pc-wood)"/></g>
    ${blobs([[10, 26, 17, '--pc-sun-1'], [38, 16, 15, '--pc-sun-2'], [62, 30, 16, '--pc-sun-1'], [88, 18, 14, '--pc-sun-3'], [110, 22, 11, '--pc-sun-2'], [26, 42, 11, '--pc-sun-3'], [74, 40, 9, '--pc-sun-4']])}
    ${lights([[14, 24], [34, 50], [52, 20], [74, 42], [92, 22], [108, 32]])}`,

    /* Sobotní ráno na náměstí: two stalls under striped awnings, apples, honey and cheese, the
       bakery in the background, a paper bag on the bench under the linden, and a cat white with
       flour trotting towards the cheese */
    p_k3_3: (u) => {
      const awning = (x0, x1, y, c, id) => {
        const w = x1 - x0, n = 6, s = w / n;
        let stripes = '', teeth = '';
        for (let k = 0; k < n; k++) {
          if (k % 2) stripes += `<path d="M${n1(x0 + k * s)},${y} H${n1(x0 + (k + 1) * s)} L${n1(x0 - 10 + (k + 1) * (s + 20 / n))},${y + 16} H${n1(x0 - 10 + k * (s + 20 / n))} Z" fill="#f8e6c8"/>`;
          const a = x0 - 10 + k * (s + 20 / n), b = x0 - 10 + (k + 1) * (s + 20 / n);
          teeth += `<path d="M${n1(a)},${y + 16} H${n1(b)} A${n1((b - a) / 2)},5 0 0 1 ${n1(a)},${y + 16} Z" fill="${k % 2 ? '#f8e6c8' : c}"/>`;
        }
        return `<path d="M${x0},${y} H${x1} L${x1 + 10},${y + 16} H${x0 - 10} Z" fill="${c}" id="${id}"/>${stripes}${teeth}`;
      };
      const apples = [[46, 113], [55, 113], [64, 113], [50.5, 108], [59.5, 108]].map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="4.7" fill="${k % 2 ? '#e86a4a' : '#d9483e'}"/>`).join('');
      return `
    <defs>
      <linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2f6e"/><stop offset=".45" stop-color="#7a5a8e"/><stop offset=".8" stop-color="#f0a878"/><stop offset="1" stop-color="#ffd9a0"/></linearGradient>
      <linearGradient id="${u}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a6aa0"/><stop offset="1" stop-color="#352c66"/></linearGradient>
      <radialGradient id="${u}g"><stop offset="0" stop-color="#ffd9a0" stop-opacity=".8"/><stop offset="1" stop-color="#ffd9a0" stop-opacity="0"/></radialGradient>
      ${lit(u)}
    </defs>
    <rect width="300" height="200" fill="url(#${u}s)"/>
    <circle cx="150" cy="120" r="110" fill="url(#${u}g)"/>
    <path d="M40,118 L56,104 L72,118 V98 L96,80 L120,98 V112 L136,100 L152,112 V140 H40 Z" fill="#4a3d7a"/>
    <path d="M250,118 V94 L272,78 L294,94 V118 L300,112 V140 H250 Z" fill="#4a3d7a"/>
    <g fill="#ffd487" opacity=".55"><rect x="52" y="120" width="6" height="8"/><rect x="92" y="100" width="6" height="8"/><rect x="134" y="116" width="5" height="7"/><rect x="268" y="98" width="6" height="8"/></g>
    <path d="M168,96 L212,58 L256,96 V140 H168 Z" fill="#3a2f66"/>
    <path d="M163,100 L212,57 L261,100" fill="none" stroke="#5e4c86" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="198" y="104" width="28" height="22" rx="2.4" fill="url(#${u}l)"/>
    ${pretzel(212, 88, 0.3, '#5f2d22', '#e2a54a')}
    <rect y="134" width="300" height="66" fill="url(#${u}f)"/>
    ${cobbles(146, '#a99bc8', 0.4, 17)}
    <path d="M36,96 V168 M136,96 V168" stroke="#5c4635" stroke-width="3.4" stroke-linecap="round"/>
    ${awning(40, 132, 80, '#c9503e', `${u}a1`)}
    <rect x="30" y="126" width="112" height="7" rx="1.6" fill="#8a5f2c"/><path d="M34,133 H138 V160 H34 Z" fill="#e9dcc0"/><path d="M34,133 H138" stroke="#c9b48c" stroke-width="1.2"/>
    ${apples}
    <path d="M38,113 H72 V126 H38 Z" fill="#b98848"/><path d="M38,117.4 H72 M38,121.8 H72" stroke="#8a5f2c" stroke-width="1"/>
    ${[84, 98, 112].map((x, k) => `<rect x="${x}" y="111" width="10" height="15" rx="2.4" fill="${k === 1 ? '#f7cf62' : '#f2b445'}"/><rect x="${x - 0.6}" y="108.4" width="11.2" height="3.6" rx="1.2" fill="#8a5f2c"/><rect x="${x + 2}" y="114" width="2" height="8" rx="1" fill="#fff" opacity=".45"/>`).join('')}
    <path d="M170,104 V168 M266,104 V168" stroke="#5c4635" stroke-width="3.4" stroke-linecap="round"/>
    ${awning(176, 262, 90, '#3f63c4', `${u}a2`)}
    <rect x="166" y="130" width="104" height="7" rx="1.6" fill="#8a5f2c"/><path d="M170,137 H266 V162 H170 Z" fill="#e9dcc0"/><path d="M170,137 H266" stroke="#c9b48c" stroke-width="1.2"/>
    <path d="M184,124 v6 a13,4.4 0 0 0 26,0 v-6 Z" fill="#d9a436"/><ellipse cx="197" cy="124" rx="13" ry="4.4" fill="#f7cf62"/>
    <path d="M190,115 v6 a11,3.8 0 0 0 22,0 v-6 Z" fill="#d9a436"/><ellipse cx="201" cy="115" rx="11" ry="3.8" fill="#fbe08a"/>
    <path d="M226,130 L252,130 L252,118 Z" fill="#f7cf62"/><path d="M226,130 L252,118" stroke="#d9a436" stroke-width="1.2"/><circle cx="246" cy="126" r="1.4" fill="#d9a436"/><circle cx="240" cy="127.6" r="1" fill="#d9a436"/>
    <path d="M10,176 C11,140 9,112 13,84 L23,84 C25,112 24,140 26,176 Z" fill="#3a2440"/>
    <rect x="0" y="160" width="58" height="5.4" rx="2" fill="#6b4a36"/><path d="M6,165 V177 M50,165 V177" stroke="#5c4635" stroke-width="3.4" stroke-linecap="round"/>
    ${bag(30, 160, 17, 20)}
    ${blobs([[-2, 66, 22, '--pc-leaf-1'], [28, 62, 22, '--pc-leaf-2'], [12, 40, 24, '--pc-leaf-3'], [-6, 34, 16, '--pc-leaf-2'], [40, 38, 15, '--pc-leaf-3'], [16, 18, 16, '--pc-leaf-4'], [4, 56, 9, '--pc-leaf-5'], [34, 26, 7, '--pc-leaf-6']])}
    ${lights([[-2, 58], [12, 34], [30, 50], [40, 66], [20, 16], [6, 74]])}
    <g transform="translate(128 164)">
      <ellipse cx="2" cy="14" rx="20" ry="3" fill="#06071c" opacity=".4"/>
      <path d="M-16,2 C-24,-2 -26,-14 -20,-20" stroke="#f4f1ea" stroke-width="4.2" fill="none" stroke-linecap="round"/>
      <ellipse cx="0" cy="2" rx="15" ry="7.4" fill="#f4f1ea"/>
      <path d="M-9,8 L-11,14 M-3,9 L-2,14 M7,9 L6,14 M12,7 L15,13" stroke="#e6e0d2" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="16" cy="-5" r="6.6" fill="#fffdf8"/>
      <path d="M11.4,-9 L11.6,-15 L15.6,-11 Z" fill="#fffdf8"/><path d="M20.4,-9.4 L21.4,-15 L17,-11.4 Z" fill="#e58a3c"/>
      <circle cx="18.6" cy="-6" r="1" fill="#2a1420"/>
    </g>`;
    },
  };
}

/**
 * @param {{ halo: (u: string, c?: string) => string, cat: (fill: string, extra?: string) => string, LEAF: string }} tools
 * @returns {Record<string, { a: (u: string) => string, b: (u: string) => string }>}
 */
export function itemsDalsi({ halo, cat, LEAF }) {
  const shadow = (cx, cy, rx, ry = 5, o = 0.45) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#06071c" opacity="${o}"/>`;
  const leaf = (x, y, k, color, vein, rot = 0) => `<g transform="translate(${x} ${y}) scale(${k})${rot ? ` rotate(${rot} 12 12)` : ''}" color="${color}" style="--leaf-vein:${vein}">${LEAF}</g>`;

  /* ——— Polštář ——— */
  const CUSHION = 'M25,30 C40,35 80,35 95,30 C90,46 90,76 95,92 C80,87 40,87 25,92 C30,76 30,46 25,30 Z';
  const cushion = (u, c0, c1, deco) => `${halo(u)}
    ${shadow(60, 98, 40, 5)}
    <defs><linearGradient id="${u}c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient>
    <clipPath id="${u}k"><path d="${CUSHION}"/></clipPath></defs>
    <path d="${CUSHION}" fill="url(#${u}c)"/>
    ${deco}`;

  /* ——— Věšáček na klíče: three hooks, one key ——— */
  const hook = (x, y, c) => `<path d="M${x},${y} V${y + 9} a4.4,4.4 0 0 0 8.8,0" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="3.3" fill="${c}"/>`;
  const key = (x, y, c = '#e2b356') => `<g fill="none" stroke="${c}" stroke-linecap="round" stroke-linejoin="round"><circle cx="${x}" cy="${y}" r="5.2" stroke-width="2.6"/><path d="M${x},${y + 5.2} V${y + 25} M${x},${y + 19} h5.4 M${x},${y + 24} h4" stroke-width="2.6"/></g>`;

  /* ——— Dezertní talířek: the plate from above, the cake fork beside it ——— */
  const plate = (u, deco) => `${halo(u)}
    ${shadow(52, 88, 40, 7, 0.4)}
    <defs><radialGradient id="${u}p" cx=".4" cy=".34" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e6ddcc"/></radialGradient></defs>
    <ellipse cx="52" cy="62" rx="40" ry="32" fill="url(#${u}p)"/>
    <ellipse cx="52" cy="63.4" rx="24" ry="18.6" fill="#efe8da"/><ellipse cx="52" cy="62.4" rx="24" ry="18.6" fill="#fbf8f2"/>
    ${deco}
    <g fill="none" stroke="#dfe3f2" stroke-linecap="round" stroke-linejoin="round"><path d="M98.6,28 V42 M102.6,28 V42 M106.6,28 V42" stroke-width="1.8"/><path d="M97.8,42 H107.4 C107.4,49 105,51 102.6,52 C100.2,51 97.8,49 97.8,42 Z" fill="#dfe3f2" stroke-width="1"/><path d="M102.6,52 V98" stroke-width="3"/></g>`;

  /* ——— Košík na pečivo ——— */
  const BASKET = 'M21,56 H99 L91,92 Q90,96 85,96 H35 Q30,96 29,92 Z';
  const rolls = '<ellipse cx="41" cy="47" rx="13" ry="10.5" fill="#e2a25a"/><ellipse cx="62" cy="42" rx="14.5" ry="11.5" fill="#d48a44"/><ellipse cx="81" cy="48" rx="12.5" ry="10" fill="#e2a25a"/><path d="M36,42 l7,-2.6 M56,36.6 l8,-2.8 M77,43.6 l6.4,-2.4" stroke="#fff1cf" stroke-width="1.5" stroke-linecap="round" opacity=".8"/>';
  const scallops = 'M22,52 H98 V57 q-6.3,9 -12.6,1 q-6.4,9 -12.7,1 q-6.4,9 -12.7,1 q-6.4,9 -12.7,1 q-6.3,9 -12.6,1 q-6.4,9 -12.7,-5 Z';

  /* ——— Pokladnička ——— */
  const coins = '<ellipse cx="96" cy="98" rx="8.6" ry="3.2" fill="#a8762a"/><ellipse cx="96" cy="96.4" rx="8.6" ry="3.2" fill="#e2b356"/><ellipse cx="96" cy="96.4" rx="5.4" ry="1.8" fill="none" stroke="#fff1c9" stroke-width=".8" opacity=".7"/><ellipse cx="84" cy="102.4" rx="6.6" ry="2.4" fill="#a8762a"/><ellipse cx="84" cy="101.2" rx="6.6" ry="2.4" fill="#f0c468"/>';

  return {
    i_polstar: {
      a: (u) => cushion(u, '#f6ecd6', '#d6c19c', `
        <path d="${CUSHION}" transform="translate(60 61) scale(.84) translate(-60 -61)" fill="none" stroke="#b9a37a" stroke-width="1.3" stroke-dasharray="2.6 2.6"/>
        <ellipse cx="62" cy="68" rx="20" ry="9" fill="#a8905e" opacity=".16"/>
        ${leaf(44, 42, 1.3, '#4f8f5c', '#2c5a3a')}${leaf(34, 62, 0.82, '#6aa86f', '#2c5a3a', -34)}${leaf(68, 60, 0.9, '#3d7a52', '#1f4a30', 38)}`),
      b: (u) => cushion(u, '#f2c355', '#bf841c', `
        <g clip-path="url(#${u}k)" fill="none" stroke="#a06a12" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" opacity=".6">${Array.from({ length: 7 }, (_, c) => Array.from({ length: 9 }, (_, r) => `<path d="M${28 + c * 10.6},${32 + r * 7.4} l4.2,3.6 l4.2,-3.6"/>`).join('')).join('')}</g>
        <ellipse cx="62" cy="68" rx="20" ry="9" fill="#8a5a10" opacity=".14"/>
        <path d="M32,37 C44,40 60,40 72,39" fill="none" stroke="#ffe7a6" stroke-width="2" stroke-linecap="round" opacity=".5"/>`),
    },

    i_vesacek: {
      a: (u) => `${halo(u)}
        <defs><linearGradient id="${u}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7ad6c"/><stop offset="1" stop-color="#a8773a"/></linearGradient></defs>
        <rect x="17" y="33" width="90" height="24" rx="6" fill="#06071c" opacity=".35"/>
        <rect x="15" y="30" width="90" height="24" rx="6" fill="url(#${u}w)"/>
        <path d="M22,37 C40,34 62,40 98,36 M24,46 C48,49 70,44 96,47" fill="none" stroke="#8a5f2c" stroke-width="1" opacity=".5" stroke-linecap="round"/>
        <circle cx="23" cy="42" r="1.7" fill="#7a4f22"/><circle cx="97" cy="42" r="1.7" fill="#7a4f22"/>
        ${hook(34, 52, '#e2b356')}${hook(56, 52, '#e2b356')}${hook(78, 52, '#e2b356')}
        ${key(60.4, 70.6)}`,
      b: (u) => `${halo(u)}
        <rect x="17" y="25" width="90" height="34" rx="9" fill="#06071c" opacity=".35"/>
        <rect x="15" y="22" width="90" height="34" rx="9" fill="#fbf7ee"/>
        <rect x="19" y="26" width="82" height="26" rx="6" fill="none" stroke="#3f63c4" stroke-width="1.6"/>
        <g transform="translate(60 38) scale(.86)">${cat('#e58a3c')}</g>
        <g fill="#3f63c4"><circle cx="32" cy="39" r="1.7"/><circle cx="40" cy="39" r="1.1"/><circle cx="88" cy="39" r="1.7"/><circle cx="80" cy="39" r="1.1"/></g>
        ${hook(34, 56, '#5a6aa8')}${hook(56, 56, '#5a6aa8')}${hook(78, 56, '#5a6aa8')}
        ${key(60.4, 74.6)}`,
    },

    i_talirek: {
      a: (u) => plate(u, '<ellipse cx="52" cy="62" rx="36.4" ry="28.8" fill="none" stroke="#d9a13e" stroke-width="1.7"/><ellipse cx="52" cy="62.4" rx="24" ry="18.6" fill="none" stroke="#e9c98a" stroke-width=".9"/>'),
      b: (u) => plate(u, `<ellipse cx="52" cy="62" rx="37.4" ry="29.6" fill="none" stroke="#3f63c4" stroke-width="3.4"/>
        ${Array.from({ length: 10 }, (_, k) => { const a = (k * Math.PI) / 5 + 0.3; const x = n1(52 + 30.6 * Math.cos(a)), y = n1(62 + 23.8 * Math.sin(a)); return `<g fill="#5a7fd6"><circle cx="${x - 1.9}" cy="${y}" r="1.5"/><circle cx="${x + 1.9}" cy="${y}" r="1.5"/><circle cx="${x}" cy="${y - 1.9}" r="1.5"/><circle cx="${x}" cy="${y + 1.9}" r="1.5"/></g><circle cx="${x}" cy="${y}" r="1" fill="#f2be58"/>`; }).join('')}`),
    },

    i_zidle: {
      /* the café chair of bent wood, round cane seat */
      a: (u) => `${halo(u)}
        ${shadow(60, 106, 28, 4)}
        <g fill="none" stroke-linecap="round" stroke-linejoin="round">
          <path d="M50,80 L47,101 M70,80 L73,101" stroke="#4a2a1c" stroke-width="3.2"/>
          <path d="M40,72 V42 C40,12 80,12 80,42 V72" stroke="#6b4226" stroke-width="4.4"/>
          <path d="M49,70 V46 C49,27 71,27 71,46 V70" stroke="#6b4226" stroke-width="3.2"/>
          <path d="M42.6,40 C43,19 77,19 77.4,40" stroke="#a8703f" stroke-width="1.2" opacity=".7"/>
        </g>
        <ellipse cx="60" cy="74" rx="26" ry="9" fill="#6b4226"/><ellipse cx="60" cy="72.6" rx="22.6" ry="7" fill="#e0bd84"/>
        <g stroke="#b98848" stroke-width=".8" opacity=".8"><path d="M44,69 L62,79 M52,66.6 L72,77.6 M62,66 L80,74.4 M76,69 L58,79 M68,66.6 L48,77.6 M58,66 L40,74.4"/></g>
        <g fill="none" stroke-linecap="round"><path d="M41,79 L36,106 M79,79 L84,106" stroke="#6b4226" stroke-width="4.4"/><ellipse cx="60" cy="93" rx="19.6" ry="4.4" stroke="#6b4226" stroke-width="2.6"/></g>`,
      /* the farmhouse chair, painted a soft blue, with a small linen cushion */
      b: (u) => `${halo(u)}
        ${shadow(60, 107, 34, 4)}
        <rect x="42" y="84" width="5" height="18" fill="#5f86b5"/><rect x="73" y="84" width="5" height="18" fill="#5f86b5"/>
        <rect x="37" y="18" width="6.6" height="58" rx="2" fill="#7fa4cf"/><rect x="76.4" y="18" width="6.6" height="58" rx="2" fill="#7fa4cf"/>
        <rect x="35" y="15" width="50" height="10" rx="3.4" fill="#93b6dd"/>
        <rect x="43" y="34" width="34" height="6.4" rx="1.6" fill="#7fa4cf"/><rect x="43" y="49" width="34" height="6.4" rx="1.6" fill="#7fa4cf"/>
        <path d="M37,64 H83 Q88,64 87.4,70.4 H32.6 Q32,64 37,64 Z" fill="#f3e7d2"/><path d="M40,66.4 H80" stroke="#d6c19c" stroke-width="1" stroke-linecap="round"/>
        <path d="M31,70 H89 L94,80 H26 Z" fill="#93b6dd"/><rect x="26" y="80" width="68" height="5.4" rx="1.4" fill="#6f95c4"/>
        <rect x="28" y="85" width="7" height="22" rx="1.6" fill="#7fa4cf"/><rect x="85" y="85" width="7" height="22" rx="1.6" fill="#7fa4cf"/>
        <rect x="35" y="95" width="50" height="3.6" rx="1.4" fill="#6f95c4"/>`,
    },

    i_kosik: {
      /* woven wicker, a white linen cloth over the rim */
      a: (u) => `${halo(u)}
        ${shadow(60, 98, 38, 5)}
        <defs><linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d7ad6c"/><stop offset="1" stop-color="#a8773a"/></linearGradient><clipPath id="${u}k"><path d="${BASKET}"/></clipPath></defs>
        ${rolls}
        <path d="${BASKET}" fill="url(#${u}b)"/>
        <g clip-path="url(#${u}k)" fill="none" stroke="#7a4f22" stroke-linecap="round" opacity=".7">
          ${[64, 72, 80, 88].map((y, r) => `<path d="M${18 + (r % 2) * 5},${y} q5,-4.4 10,0 t10,0 t10,0 t10,0 t10,0 t10,0 t10,0 t10,0" stroke-width="1.5"/>`).join('')}
          <path d="M33,56 L37,96 M46,56 L48,96 M60,56 V96 M74,56 L72,96 M87,56 L83,96" stroke-width="1" opacity=".55"/>
        </g>
        <path d="${scallops}" fill="#fffaf0"/><path d="M22,52 H98" stroke="#e6d8c0" stroke-width="1.2"/>`,
      /* wire, with a blue-and-white checked tea towel */
      b: (u) => `${halo(u)}
        ${shadow(60, 98, 38, 5)}
        <defs><clipPath id="${u}k"><path d="M24,57 H96 L89,93 H31 Z"/></clipPath><clipPath id="${u}s"><path d="${scallops}"/></clipPath></defs>
        ${rolls}
        <path d="M24,57 H96 L89,93 H31 Z" fill="#f4f6ff"/>
        <g clip-path="url(#${u}k)" stroke="#4a6fc8" opacity=".42"><path d="M20,70 H100 M20,84 H100" stroke-width="5"/></g>
        <path d="${scallops}" fill="#f4f6ff"/>
        <g clip-path="url(#${u}s)" stroke="#4a6fc8" opacity=".55"><path d="M20,57.4 H100" stroke-width="3.4"/></g>
        <g fill="none" stroke="#dfe3f2" stroke-linecap="round" stroke-linejoin="round">
          <path d="${BASKET}" stroke-width="2.4"/>
          <path d="M38,66 L41,96 M60,66 V96 M82,66 L79,96" stroke-width="1.5"/>
          <path d="M25.4,76 H94.6" stroke-width="1.5"/>
        </g>`,
    },

    i_pokladnicka: {
      /* the ceramic piglet, cream with tiny blue dots */
      a: (u) => `${halo(u)}
        ${shadow(56, 98, 34, 5)}
        <defs><linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#e3d3b8"/></linearGradient></defs>
        <path d="M22,62 c-7,-3 -8,6 -3,6.6 c4.6,.4 4,-5 .6,-4.4" fill="none" stroke="#e6bfae" stroke-width="2.2" stroke-linecap="round"/>
        <rect x="34" y="84" width="10" height="13" rx="3.4" fill="#e3d3b8"/><rect x="66" y="84" width="10" height="13" rx="3.4" fill="#e3d3b8"/>
        <path d="M42,48 L36,31 L54,42 Z" fill="#f3e7d2"/>
        <ellipse cx="56" cy="66" rx="33" ry="25" fill="url(#${u}b)"/>
        <path d="M62,46 L60,30 L76,44 Z" fill="#fffaf0"/><path d="M64,43 L63,35 L71,42.6 Z" fill="#f6cdbf"/>
        <ellipse cx="89.4" cy="67" rx="8.2" ry="9.8" fill="#f6cdbf"/><ellipse cx="87.4" cy="65" rx="1.3" ry="2" fill="#b9806e"/><ellipse cx="92" cy="65" rx="1.3" ry="2" fill="#b9806e"/>
        <circle cx="75.4" cy="57" r="2.1" fill="#2a2440"/><circle cx="76" cy="56.4" r=".7" fill="#fff"/>
        <rect x="42" y="42.6" width="17" height="3.2" rx="1.6" fill="#2a2440"/>
        <g fill="#4a6fc8">${[[34, 58], [44, 70], [32, 74], [56, 60], [58, 78], [68, 70], [46, 82], [70, 84], [26, 66]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.9"/>`).join('')}</g>
        ${coins}`,
      /* the round tin, dark green with a golden linden */
      b: (u) => `${halo(u)}
        ${shadow(56, 100, 34, 5)}
        <defs><linearGradient id="${u}b" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3d7a58"/><stop offset=".55" stop-color="#2a5c42"/><stop offset="1" stop-color="#1b4230"/></linearGradient></defs>
        <path d="M28,40 V92 a28,8 0 0 0 56,0 V40 Z" fill="url(#${u}b)"/>
        <path d="M28,48 a28,8 0 0 0 56,0" fill="none" stroke="#e2b356" stroke-width="1.2" opacity=".8"/><path d="M28,86 a28,8 0 0 0 56,0" fill="none" stroke="#e2b356" stroke-width="1.2" opacity=".8"/>
        <ellipse cx="56" cy="40" rx="28" ry="8" fill="#4a8a66"/><ellipse cx="56" cy="40" rx="28" ry="8" fill="none" stroke="#1b4230" stroke-width="1.2"/>
        <rect x="46" y="38.6" width="20" height="3" rx="1.5" fill="#0d2418"/>
        <path d="M56,88 V72" stroke="#e2b356" stroke-width="2.4" stroke-linecap="round"/>
        ${leaf(37, 51, 1.58, '#e2b356', '#2a5c42')}
        <rect x="32.4" y="50" width="4" height="40" rx="2" fill="#fff" opacity=".13"/>
        ${coins}`,
    },

    i_stul: {
      /* the round café table: a marble top on one cast-iron leg */
      a: (u) => `${halo(u)}
        ${shadow(60, 105, 32, 4.4)}
        <defs><linearGradient id="${u}i" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6a6aa0"/><stop offset="1" stop-color="#3a3566"/></linearGradient><clipPath id="${u}k"><ellipse cx="60" cy="50" rx="41" ry="11.6"/></clipPath></defs>
        <path d="M34,105 C44,97 53,95.4 60,95.4 C67,95.4 76,97 86,105 Z" fill="url(#${u}i)"/>
        <path d="M56.6,58 H63.4 L64.6,96 H55.4 Z" fill="url(#${u}i)"/>
        <ellipse cx="60" cy="74" rx="6.4" ry="2.8" fill="#6a6aa0"/><ellipse cx="60" cy="68" rx="5" ry="2.2" fill="#55548c"/>
        <path d="M19,50 v4.6 a41,11.6 0 0 0 82,0 V50 Z" fill="#cfc8ba"/>
        <ellipse cx="60" cy="50" rx="41" ry="11.6" fill="#fbf8f2"/>
        <g clip-path="url(#${u}k)" fill="none" stroke="#b9b3c6" stroke-width=".9" stroke-linecap="round" opacity=".75"><path d="M22,48 C36,44 44,54 58,50 C70,46.6 80,56 98,51 M40,58 C50,54 56,58 66,56 M62,42 C72,44 78,41 88,44"/></g>
        ${bag(50, 48, 15, 22)}
        <ellipse cx="78" cy="47.6" rx="8.4" ry="2.5" fill="#efe8da"/><path d="M72.6,39.4 H83.4 L82.4,45 Q82,47.2 79.8,47.2 H76.2 Q74,47.2 73.6,45 Z" fill="#fffaf0"/><ellipse cx="78" cy="39.6" rx="5.4" ry="1.5" fill="#4a2a1c"/>`,
      /* the farmhouse table of scrubbed wood, one drawer */
      b: (u) => `${halo(u)}
        ${shadow(60, 106, 44, 4.4)}
        <defs><linearGradient id="${u}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0d9ac"/><stop offset="1" stop-color="#d2ac72"/></linearGradient></defs>
        <rect x="32" y="66" width="5.6" height="32" fill="#9a6f38"/><rect x="82.4" y="66" width="5.6" height="32" fill="#9a6f38"/>
        <rect x="19" y="60" width="8.6" height="46" rx="1.6" fill="#b98848"/><rect x="92.4" y="60" width="8.6" height="46" rx="1.6" fill="#b98848"/>
        <rect x="19" y="54" width="82" height="15" fill="#c69a5b"/>
        <rect x="42" y="56.6" width="36" height="10" rx="1.6" fill="#dcb980" stroke="#a8773a" stroke-width="1"/><circle cx="60" cy="61.6" r="2.3" fill="#8a5f2c"/>
        <rect x="12" y="46" width="96" height="8.6" rx="2.6" fill="url(#${u}w)"/><path d="M16,49 H104" stroke="#fff6dc" stroke-width="1" opacity=".6" stroke-linecap="round"/>
        ${bag(32, 46, 16, 23)}
        <ellipse cx="74" cy="45.4" rx="8.4" ry="2.4" fill="#efe8da"/><path d="M68.6,37.2 H79.4 L78.4,42.8 Q78,45 75.8,45 H72.2 Q70,45 69.6,42.8 Z" fill="#fffaf0"/><ellipse cx="74" cy="37.4" rx="5.4" ry="1.5" fill="#4a2a1c"/>`,
    },

    i_kalendar: {
      /* the tear-off block: the weekday above one big number */
      a: (u) => `${halo(u)}
        <rect x="31" y="19" width="62" height="88" rx="5" fill="#06071c" opacity=".35"/>
        <rect x="29" y="16" width="62" height="88" rx="5" fill="#8f3f3a"/>
        <circle cx="60" cy="22.6" r="2.5" fill="#e2b356"/>
        <path d="M36,96.4 H84 M36,98.6 H84" stroke="#d9d0bd" stroke-width="1.6"/>
        <rect x="35" y="30" width="50" height="66" rx="1.6" fill="#fffaf0"/>
        <rect x="35" y="30" width="50" height="14" rx="1.6" fill="#c9503e"/>
        <text x="60" y="40.4" text-anchor="middle" font-family="Figtree, system-ui, sans-serif" font-size="8.4" font-weight="700" letter-spacing="1.1" fill="#fffaf0">SAMSTAG</text>
        <text x="60" y="82" text-anchor="middle" font-family="Fraunces, Georgia, serif" font-size="35" font-weight="600" fill="#1d1538">25</text>
        <path d="M44,89 H76" stroke="#d9d0bd" stroke-width="1" stroke-linecap="round"/>`,
      /* the wall calendar: a watercolour linden above the days, one of them circled in red */
      b: (u) => `${halo(u)}
        <defs><linearGradient id="${u}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe3f4"/><stop offset="1" stop-color="#f8ecd2"/></linearGradient></defs>
        <rect x="27" y="15" width="70" height="96" rx="4" fill="#06071c" opacity=".35"/>
        <rect x="25" y="12" width="70" height="96" rx="4" fill="#fffaf0"/>
        <circle cx="60" cy="17.6" r="2" fill="#1d1538" opacity=".45"/>
        <rect x="30" y="23" width="60" height="38" rx="2" fill="url(#${u}s)"/>
        <path d="M30,54 C44,49 56,53 68,51 C78,49.4 84,52 90,50 V61 H30 Z" fill="#b9d6a0"/>
        <path d="M58.6,57 C59,50 58.4,46 59.4,41 L62,41 C62.8,46 62.2,50 63,57 Z" fill="#6b4226"/>
        <g opacity=".92"><circle cx="52" cy="40" r="8" fill="#5fa468"/><circle cx="67" cy="39" r="8.6" fill="#4f8f5c"/><circle cx="60" cy="32" r="8.6" fill="#6cb272"/><circle cx="56" cy="44" r="4" fill="#7cc07c"/><circle cx="66" cy="31" r="3.4" fill="#7cc07c"/></g>
        <g fill="#e6dfd0">${Array.from({ length: 4 }, (_, r) => Array.from({ length: 7 }, (_, c) => `<rect x="${n1(31.4 + c * 8.4)}" y="${n1(67 + r * 9.4)}" width="6.2" height="6.2" rx="1"/>`).join('')).join('')}</g>
        <g fill="#c9a08e">${Array.from({ length: 4 }, (_, r) => `<rect x="${n1(31.4 + 6 * 8.4)}" y="${n1(67 + r * 9.4)}" width="6.2" height="6.2" rx="1"/>`).join('')}</g>
        <circle cx="76.5" cy="88.9" r="5.6" fill="none" stroke="#c9503e" stroke-width="1.6"/>`,
    },

    /* ——— chapter 4, the market ——— */

    i_misa: {
      /* cream ceramic with a blue rim */
      a: (u) => `${halo(u)}
        ${shadow(60, 98, 36, 5)}
        <defs><linearGradient id="${u}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#dccfb6"/></linearGradient></defs>
        ${FRUIT}
        <path d="${BOWL}" fill="url(#${u}m)"/>
        <path d="M20,60 H100" stroke="#4a6fc8" stroke-width="4.6" stroke-linecap="round"/>
        <path d="M24,68 C27,76 32,82 39,86" stroke="#4a6fc8" stroke-width="1.4" fill="none" opacity=".5" stroke-linecap="round"/>
        <path d="M31,70 C35,81 44,87 55,88.6" stroke="#ffffff" stroke-width="2.2" fill="none" opacity=".7" stroke-linecap="round"/>
        <rect x="45" y="93" width="30" height="4.4" rx="2.2" fill="#d6c9b0"/>`,
      /* turned wood, honey brown */
      b: (u) => `${halo(u)}
        ${shadow(60, 98, 36, 5)}
        <defs><linearGradient id="${u}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dba55c"/><stop offset="1" stop-color="#9c5f28"/></linearGradient><clipPath id="${u}k"><path d="${BOWL}"/></clipPath></defs>
        ${FRUIT}
        <path d="${BOWL}" fill="url(#${u}m)"/>
        <g clip-path="url(#${u}k)" fill="none" stroke="#7a4722" stroke-width="1.1" opacity=".5" stroke-linecap="round">
          <path d="M18,68 C40,74 80,74 102,68 M22,77 C42,84 78,84 98,77 M32,86 C46,91 74,91 88,86"/>
        </g>
        <path d="M20,60 H100" stroke="#f0c98a" stroke-width="3.4" stroke-linecap="round"/>
        <rect x="45" y="93" width="30" height="4.4" rx="2.2" fill="#7a4722"/>`,
    },

    i_svicka: {
      /* rolled from a sheet of beeswax: the honeycomb shows */
      a: (u) => `${halo(u)}
        ${shadow(60, 101, 28, 4.4)}
        <defs><linearGradient id="${u}w" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e3aa3c"/><stop offset=".5" stop-color="#f7d272"/><stop offset="1" stop-color="#c98f2c"/></linearGradient>
        <clipPath id="${u}k"><rect x="46" y="42" width="28" height="56" rx="3"/></clipPath>
        <radialGradient id="${u}f"><stop offset="0" stop-color="#fff6c8" stop-opacity=".85"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient></defs>
        <circle cx="60" cy="28" r="24" fill="url(#${u}f)"/>
        <ellipse cx="60" cy="98" rx="27" ry="5.2" fill="#e6ddcc"/><ellipse cx="60" cy="97" rx="20" ry="3.4" fill="#f6f0e2"/>
        <rect x="46" y="42" width="28" height="56" rx="3" fill="url(#${u}w)"/>
        <g clip-path="url(#${u}k)" stroke="#a8721c" stroke-width="1" opacity=".5">
          ${Array.from({ length: 13 }, (_, i) => `<path d="M${46 + i * 7 - 56},98 L${46 + i * 7},42 M${46 + i * 7 - 56},42 L${46 + i * 7},98"/>`).join('')}
        </g>
        <path d="M60,42 V36" stroke="#3a2a1c" stroke-width="1.7" stroke-linecap="round"/>
        ${flame(60, 36)}`,
      /* poured into an empty honey jar, twine round the neck */
      b: (u) => `${halo(u)}
        ${shadow(60, 101, 30, 4.6)}
        <defs><linearGradient id="${u}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset="1" stop-color="#e7a738"/></linearGradient>
        <radialGradient id="${u}f"><stop offset="0" stop-color="#fff6c8" stop-opacity=".9"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient></defs>
        <circle cx="60" cy="54" r="34" fill="url(#${u}f)"/>
        <path d="M38,46 Q38,40 44,40 H76 Q82,40 82,46 V92 Q82,99 75,99 H45 Q38,99 38,92 Z" fill="#dfeaf2" opacity=".3"/>
        <path d="M40.4,70 H79.6 V92 Q79.6,96.6 75,96.6 H45 Q40.4,96.6 40.4,92 Z" fill="url(#${u}w)"/>
        <path d="M60,70 V64" stroke="#3a2a1c" stroke-width="1.6" stroke-linecap="round"/>
        ${flame(60, 64, 0.8)}
        <path d="M38,46 Q38,40 44,40 H76 Q82,40 82,46 V92 Q82,99 75,99 H45 Q38,99 38,92 Z" fill="none" stroke="#eef4f8" stroke-width="2" opacity=".85"/>
        <rect x="41" y="33" width="38" height="7.4" rx="2.6" fill="none" stroke="#eef4f8" stroke-width="2" opacity=".85"/>
        <path d="M44.6,48 V88" stroke="#ffffff" stroke-width="2.6" opacity=".5" stroke-linecap="round"/>
        <g fill="none" stroke="#c9a06a" stroke-linecap="round"><path d="M39,42.6 H81" stroke-width="2.2"/><path d="M60,43 c-7,-6 -12,2 -5,4 M60,43 c7,-6 12,2 5,4 M60,43 l-3.4,9 M60,43 l3.4,9" stroke-width="1.7"/></g>`,
    },

    i_vaha: {
      /* cream enamel, a dial with a red pointer, a brass pan on top */
      a: (u) => `${halo(u)}
        ${shadow(60, 101, 36, 5)}
        <defs><linearGradient id="${u}e" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#d6cbb2"/></linearGradient></defs>
        <circle cx="52" cy="26" r="8" fill="#c9503e"/><circle cx="67" cy="27" r="7.4" fill="#9db85a"/>
        <path d="M34,98 L40,55 Q41,50 46,50 H74 Q79,50 80,55 L86,98 Z" fill="url(#${u}e)"/>
        <rect x="30" y="95" width="60" height="5.4" rx="2.7" fill="#8f3f3a"/>
        <rect x="56" y="42" width="8" height="9" fill="#b9ae96"/>
        <path d="M26,32 H94 C92,40 82,43.4 60,43.4 C38,43.4 28,40 26,32 Z" fill="#e2b356"/>
        <path d="M26,32 H94" stroke="#f6dc9a" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="60" cy="74" r="16.6" fill="#fffdf8" stroke="#8f3f3a" stroke-width="2.4"/>
        <path d="${dialTicks}" stroke="#1d1538" stroke-width="1.1" stroke-linecap="round" opacity=".7"/>
        <path d="M60,74 L68.4,63.6" stroke="#c9503e" stroke-width="2.2" stroke-linecap="round"/><circle cx="60" cy="74" r="2.4" fill="#1d1538"/>`,
      /* the old balance: two brass pans, an apple against two weights */
      b: (u) => `${halo(u)}
        ${shadow(60, 102, 38, 4.6)}
        <rect x="30" y="94" width="60" height="7.4" rx="2.6" fill="#7a4c2e"/><path d="M33,94 H87" stroke="#a8703f" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M56.6,94 L58.4,36 H61.6 L63.4,94 Z" fill="#c9973f"/>
        <path d="M24,42 L96,36" stroke="#e2b356" stroke-width="3.6" stroke-linecap="round"/>
        <circle cx="60" cy="39" r="4.6" fill="#f0c766"/>
        <path d="M24,42 L12,68 M24,42 L36,68 M96,36 L84,60 M96,36 L108,60" stroke="#c9973f" stroke-width="1.2" fill="none"/>
        <circle cx="24" cy="61.4" r="7.4" fill="#c9503e"/><path d="M24,54 C24,51.6 25.2,50.4 26.6,49.8" stroke="#5c3a22" stroke-width="1.5" fill="none" stroke-linecap="round"/>
        <path d="M9,68 H39 C37,76.4 31,79.6 24,79.6 C17,79.6 11,76.4 9,68 Z" fill="#e2b356"/><path d="M9,68 H39" stroke="#f6dc9a" stroke-width="1.8" stroke-linecap="round"/>
        <rect x="89.6" y="51" width="6.4" height="9" rx="1.2" fill="#6b5a4a"/><rect x="91.4" y="48.6" width="2.8" height="3" rx=".8" fill="#6b5a4a"/><rect x="97.6" y="54.4" width="5" height="5.6" rx="1" fill="#6b5a4a"/>
        <path d="M81,60 H111 C109,68.4 103,71.6 96,71.6 C89,71.6 83,68.4 81,60 Z" fill="#e2b356"/><path d="M81,60 H111" stroke="#f6dc9a" stroke-width="1.8" stroke-linecap="round"/>`,
    },

    i_panev: {
      /* cast iron with a wooden handle; the first potato pancake is in */
      a: (u) => `${halo(u)}
        ${shadow(56, 93, 42, 6, 0.4)}
        <path d="M80,74 L106,97" stroke="#8a5a34" stroke-width="9" stroke-linecap="round"/><circle cx="103.4" cy="94.6" r="1.7" fill="#5c3a22"/>
        <path d="M74,69 L85,78.4" stroke="#2b2733" stroke-width="9.4" stroke-linecap="round"/>
        <ellipse cx="52" cy="60" rx="36" ry="28" fill="#2b2733"/>
        <ellipse cx="52" cy="61.4" rx="29.6" ry="22" fill="#3c3746"/>
        <ellipse cx="52" cy="62.4" rx="17" ry="12" fill="#d9942f"/><ellipse cx="50.4" cy="60.6" rx="12" ry="7.6" fill="#f1c25e" opacity=".85"/>
        <path d="M43,58 l3,2 M52,64 l3.4,1 M56,57 l2.4,2.2" stroke="#b57420" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M22,48 C26,39 36,34.6 47,33.6" stroke="#77718a" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/>`,
      /* red enamel with white dots; a fried egg from Greta's hens */
      b: (u) => `${halo(u)}
        ${shadow(56, 93, 42, 6, 0.4)}
        <path d="M76,71 L106,97" stroke="#c9503e" stroke-width="9" stroke-linecap="round"/><circle cx="103" cy="94.4" r="2.2" fill="#fffaf0"/>
        <ellipse cx="52" cy="60" rx="36" ry="28" fill="#c9503e"/>
        <g fill="#fffaf0">${rimDots}</g>
        <ellipse cx="52" cy="61.4" rx="29.6" ry="22" fill="#fffaf0"/><ellipse cx="52" cy="62.6" rx="27" ry="19.6" fill="#f3ecdc"/>
        <path d="M38,60 C36,52 46,48 53,51 C60,47 70,53 67,61 C71,68 62,74 54,71 C46,75 36,69 38,60 Z" fill="#ffffff"/>
        <circle cx="53" cy="61" r="6.6" fill="#f2b632"/><circle cx="50.8" cy="58.8" r="1.8" fill="#ffffff" opacity=".6"/>`,
    },
  };
}
