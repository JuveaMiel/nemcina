// The drawing of Lindenau: the hillside, the old linden, the eight places and the weather.
// A browser port of the design generator (navrhy/final/A/_src: build.mjs, art.mjs, linden.mjs).
// It only returns SVG markup as text; every colour in it is a CSS variable (see css/app.css,
// "ambience"), so a season or an hour is a different set of values, never a different drawing.
// Seeded: the same town every time.

/* ================= the old linden (linden.mjs) ================= */

const r1 = (n) => Math.round(n * 10) / 10;
const r2 = (n) => Math.round(n * 100) / 100;

function rng(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function linden(seed, opt = {}) {
  const rnd = rng(seed);
  const MAX = opt.max ?? 5;
  const trunkLen = opt.trunk ?? 21;
  // crown dome, relative to the foot of the trunk at (0, 0)
  const E = { cx: 0, cy: -(opt.lift ?? 71), rx: opt.rx ?? 55, ry: opt.ry ?? 48 };
  const inside = (x, y) => (x / E.rx) ** 2 + ((y - E.cy) / E.ry) ** 2 <= 1;
  const segs = [], tips = [], nodes = [];

  function grow(x, y, ang, len, w, d) {
    let x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
    let clipped = false;
    if (d > 0 && !inside(x2, y2)) {
      let lo = 0, hi = 1;
      for (let i = 0; i < 12; i++) {
        const m = (lo + hi) / 2;
        inside(x + Math.cos(ang) * len * m, y + Math.sin(ang) * len * m) ? (lo = m) : (hi = m);
      }
      if (lo < 0.15) return;
      x2 = x + Math.cos(ang) * len * lo; y2 = y + Math.sin(ang) * len * lo; len *= lo; clipped = true;
    }
    const bend = (rnd() - 0.5) * 0.3 * len;
    const mx = (x + x2) / 2 + Math.cos(ang + Math.PI / 2) * bend;
    const my = (y + y2) / 2 + Math.sin(ang + Math.PI / 2) * bend;
    segs.push({ x, y, mx, my, x2, y2, w, d });
    if (d >= MAX || clipped) { tips.push([x2, y2]); return; }
    if (d >= 2) nodes.push([x2, y2]);
    let n, spread;
    if (d === 0) { n = 5; spread = opt.fan ?? 1.2; }
    else if (d === 1) { n = 3; spread = 0.6; }
    else if (d === 2) { n = rnd() < 0.5 ? 3 : 2; spread = 0.52; }
    else { n = 2; spread = 0.46; }
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1) - 0.5) * 2;
      let a = ang + t * spread + (rnd() - 0.5) * 0.2;
      if (d < 3) a += (-Math.PI / 2 - a) * 0.1; // lindens reach up
      const l = len * (d === 0 ? 1.06 - Math.abs(t) * 0.1 : 0.74 + rnd() * 0.1);
      grow(x2, y2, a, l, w * (d === 0 ? 0.5 : 0.7), d + 1);
    }
  }
  grow(0, 0, -Math.PI / 2 + 0.02, trunkLen, opt.girth ?? 7.6, 0);

  const byDepth = {};
  for (const s of segs) (byDepth[s.d] ||= []).push(s);
  const curve = (list, dx = 0, dy = 0) =>
    list.map((s) => `M${r1(s.x + dx)},${r1(s.y + dy)}Q${r1(s.mx + dx)},${r1(s.my + dy)} ${r1(s.x2 + dx)},${r1(s.y2 + dy)}`).join("");

  let wood = "", frost = "", twigs = "";
  for (const d of Object.keys(byDepth).map(Number)) {
    if (d === 0) continue; // the trunk is a solid shape
    const w = byDepth[d][0].w;
    if (d <= 3) {
      wood += `<path d="${curve(byDepth[d])}" stroke-width="${r2(Math.max(0.9, w))}"/>`;
      frost += `<path d="${curve(byDepth[d], -w * 0.1, -w * 0.26)}" stroke-width="${r2(Math.max(0.6, w * 0.58))}"/>`;
    } else {
      twigs += `<path d="${curve(byDepth[d])}" stroke-width="${r2(Math.max(0.6, w * 1.05))}"/>`;
    }
  }
  const t0 = segs[0];
  const top = r1(t0.y2 - 2);
  const trunk = `M-7.4,1.2C-4.6,-2.4 -3.8,-9 ${r1(t0.x2 - 3.5)},${top}L${r1(t0.x2 + 3.5)},${top}C4.2,-9 5,-2.4 8,1.2Z`;
  const trunkFrost = `M-4.9,-2.6C-3.3,-7.4 -3,-12.6 ${r1(t0.x2 - 2.5)},${r1(t0.y2 - 1)}`;

  // fairy lights: an even scatter over forks and tips
  const cand = [...nodes, ...tips].sort(() => rnd() - 0.5);
  const lights = [];
  const gap = opt.gap ?? 11.5;
  for (const p of cand) {
    if (p[1] > -(trunkLen + 6)) continue;
    if (lights.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > gap)) lights.push(p);
    if (lights.length >= (opt.lights ?? 30)) break;
  }
  let glow = "", dots = "";
  lights.forEach((p, i) => {
    const big = i % 4 === 0;
    glow += `<circle cx="${r1(p[0])}" cy="${r1(p[1])}" r="${big ? 6.4 : 4.6}"/>`;
    dots += `<circle class="tw${i % 4}" cx="${r1(p[0])}" cy="${r1(p[1])}" r="${big ? 1.55 : 1.15}"/>`;
  });
  return { wood, frost, twigs, glow, dots, trunk, trunkFrost, E, lights: lights.length, segs: segs.length };
}

/* ================= the eight picture slots (art.mjs) ================= */


export const HOUSE = 'M30,3.4 L57,27.4 V68.5 Q57,72 53.5,72 H6.5 Q3,72 3,68.5 V27.4 Z';
export const ROOF = 'M-4.2,30.2 Q-4.8,27.4 -2.2,25.2 L27.2,-1 Q30,-3.4 32.8,-1 L62.2,25.2 Q64.8,27.4 64.2,30.2 Q63.2,33.2 60.2,31.4 L30,6.4 L-0.2,31.4 Q-3.2,33.2 -4.2,30.2 Z';
// snow banked against the foot of the house
export const MOUND = 'M-9,74.6 C-5,69.4 2,70.9 9,69.7 C18,68.1 26,70.5 34,69.3 C43,68 52,70.6 59,69.5 C64,68.8 67.4,71.2 69,74.6 C52,77.6 8,77.6 -9,74.6 Z';

export const ART = {
  /* ——— lit: Kavárna Linde. Pendant lamp, a shelf at the back, the counter, a cup that still steams. ——— */
  kavarna: `
    <rect class="sc-wall" x="0" y="39" width="60" height="26"/>
    <path class="sc-rail" d="M0,39 H60"/>
    <g class="sc-back">
      <rect x="2" y="36.6" width="17" height="1.5" rx=".7"/>
      <path d="M6.2,36.6 V30.6 C6.2,29.5 7.3,29.3 7.3,28.1 V26.2 H9.3 V28.1 C9.3,29.3 10.4,29.5 10.4,30.6 V36.6 Z"/>
      <rect x="12.2" y="31" width="5" height="5.6" rx="1.2"/><rect x="12.9" y="29.5" width="3.6" height="1.7" rx=".6"/>
      <path d="M45.4,53.5 V44.6 A5.6,5.6 0 0 1 56.6,44.6 V53.5 Z" opacity=".55"/>
      <circle cx="51" cy="38.2" r="1.1"/><rect x="43.6" y="51.6" width="14.8" height="1.9" rx=".9"/>
    </g>
    <circle class="sc-glow" cx="30" cy="28" r="19"/>
    <path class="sc-cord" d="M30,2 V17.4"/>
    <path class="sc-dark" d="M22.4,24.6 C22.4,19.4 26,17 30,17 C34,17 37.6,19.4 37.6,24.6 Z"/>
    <ellipse class="sc-bulb" cx="30" cy="25" rx="3.1" ry="1.9"/>
    <rect class="sc-counter" x="0" y="53.5" width="60" height="10"/>
    <path class="sc-edge" d="M0,53.5 H60"/>
    <ellipse class="sc-cream" cx="33.4" cy="52.8" rx="9" ry="1.5"/>
    <path class="sc-cream" d="M27.2,42.8 H39.6 L38.5,49.6 C38.2,51.5 36.9,52.5 35,52.5 H31.8 C29.9,52.5 28.6,51.5 28.3,49.6 Z"/>
    <path class="sc-creamshade" d="M36.3,42.8 H39.6 L38.5,49.6 C38.2,51.5 36.9,52.5 35,52.5 H33.6 C35.3,50 36,46.4 36.3,42.8 Z"/>
    <path class="sc-creamline" d="M39.2,44.6 C43,44.2 43.6,49.2 38.7,49.7"/>
    <path class="sc-steam" d="M31,39.8 C29.2,37.2 32.8,35.6 31,32.8 C29.9,31 31.5,29.8 31.1,28.2"/>
    <path class="sc-steam" d="M35.9,39.8 C34.1,37.2 37.7,35.6 35.9,32.8 C34.8,31 36.4,29.8 36,28.2"/>`,

  /* ——— lit: Můj byt. Curtains drawn back, a plant and the cat on the sill. ——— */
  byt: `
    <circle class="sc-glow" cx="30" cy="40" r="22"/>
    <path class="sc-fabric" d="M0,0 H23 C22,15 18.4,28 12,36.6 C14.8,44 15.6,54 15.6,65 H0 Z"/>
    <path class="sc-fabric" d="M60,0 H37 C38,15 41.6,28 48,36.6 C45.2,44 44.4,54 44.4,65 H60 Z"/>
    <path class="sc-fold" d="M14.6,9 C13.6,20 11,29.4 7.4,36 M52.6,36 C49,29.4 46.4,20 45.4,9 M8.6,42 C9.6,48 10,55 10,62 M51.4,42 C50.4,48 50,55 50,62"/>
    <path class="sc-tie" d="M3,35.4 L12.6,37.6 M57,35.4 L47.4,37.6"/>
    <path class="sc-leaf" d="M23.6,54.4 C22.2,48.6 18,46 15.8,46.8 C16.2,50.8 19.6,54 23.6,54.4 Z"/>
    <path class="sc-leaf" d="M23.6,54.4 C25,48.2 29.2,45.6 31.6,46.6 C31,50.8 27.6,54.2 23.6,54.4 Z"/>
    <path class="sc-leaf" d="M23.6,54.4 C21,48.8 22,42.6 24,40.4 C26.2,43 26.4,49 23.6,54.4 Z"/>
    <path class="sc-dark" d="M19.8,54.2 H27.4 L26.5,63 H20.7 Z"/>
    <g class="sc-dark">
      <path d="M33.4,63 C31.8,55 34.2,48.8 38.4,48.8 C42.6,48.8 45,55 43.4,63 Z"/>
      <circle cx="38.4" cy="45.6" r="4.4"/>
      <path d="M34.3,44.6 L34.6,39 L38.2,42.2 Z M42.5,44.6 L42.2,39 L38.6,42.2 Z"/>
    </g>
    <path class="sc-tail" d="M43,61.4 C47.6,62.2 49.4,58.4 47.4,55.2"/>`,

  /* ——— Pekárna. Not yet reached: the quiet pretzel. Lit: the wooden pretzel in the gable,
         bread on two shelves, the counter (the same room as the backdrop img/sceny/pekarna.svg). ——— */
  pekarna: `
    <path class="q-line only-dim" style="stroke-width:3.7" d="M20.5,52 C25.5,44 31.5,39.5 37.5,33.5 C43.5,27.5 51.6,33 50,43 C48.4,53 38,59 30,59 C22,59 11.6,53 10,43 C8.4,33 16.5,27.5 22.5,33.5 C28.5,39.5 34.5,44 39.5,52"/>
    <g class="only-lit">
      <rect class="sc-wall" x="0" y="37" width="60" height="28"/>
      <path class="sc-rail" d="M0,37 H60"/>
      <circle class="sc-glow" cx="30" cy="27" r="21"/>
      <path class="sc-cord" d="M23.6,7.6 V14.4 M36.4,7.6 V14.4"/>
      <g transform="translate(30 22.4) scale(.5) translate(-30 -44)">
        <path class="sc-pretzel-edge" d="M20.5,52 C25.5,44 31.5,39.5 37.5,33.5 C43.5,27.5 51.6,33 50,43 C48.4,53 38,59 30,59 C22,59 11.6,53 10,43 C8.4,33 16.5,27.5 22.5,33.5 C28.5,39.5 34.5,44 39.5,52"/>
        <path class="sc-pretzel" d="M20.5,52 C25.5,44 31.5,39.5 37.5,33.5 C43.5,27.5 51.6,33 50,43 C48.4,53 38,59 30,59 C22,59 11.6,53 10,43 C8.4,33 16.5,27.5 22.5,33.5 C28.5,39.5 34.5,44 39.5,52"/>
      </g>
      <rect class="sc-shelf" x="5" y="45.2" width="50" height="1.6" rx=".8"/>
      <path class="sc-bread" d="M9.2,45.2 C9.2,39.2 18.8,39.2 18.8,45.2 Z"/><path class="sc-bread-dark" d="M20.6,45.2 C20.6,38.5 31.4,38.5 31.4,45.2 Z"/><path class="sc-bread" d="M33.4,45.2 C33.4,39.5 42.6,39.5 42.6,45.2 Z"/><path class="sc-bread-dark" d="M43.8,45.2 C43.8,39.5 53,39.5 53,45.2 Z"/>
      <rect class="sc-shelf" x="5" y="54" width="50" height="1.6" rx=".8"/>
      <rect class="sc-bread-dark" x="8" y="51.2" width="15" height="2.8" rx="1.4"/>
      <path class="sc-bread" d="M27.7,54 C27.7,49.9 34.3,49.9 34.3,54 Z"/><path class="sc-bread-dark" d="M35.1,54 C35.1,49.9 41.699999999999996,49.9 41.699999999999996,54 Z"/><path class="sc-bread" d="M42.5,54 C42.5,49.9 49.099999999999994,49.9 49.099999999999994,54 Z"/>
      <rect class="sc-counter" x="0" y="58.4" width="60" height="6"/>
      <path class="sc-edge" d="M0,58.4 H60"/>
    </g>`,
  /* ——— Trh. Not yet reached: the quiet stall. Lit: a striped awning, a lantern under it,
         apples, a head of lettuce and a wedge of cheese on the counter. ——— */
  trh: `
    <g class="only-dim">
      <path class="q" d="M14.5,26 H45.5 L53,38 q-4.6,5.6 -9.2,0 q-4.6,5.6 -9.2,0 q-4.6,5.6 -9.2,0 q-4.6,5.6 -9.2,0 q-4.6,5.6 -9.2,0 Z"/>
      <path class="q" d="M10.4,39 H12.8 V63 H10.4 Z M47.2,39 H49.6 V63 H47.2 Z M8,52 H52 V55 H8 Z"/>
      <g class="q"><circle cx="23.4" cy="48.6" r="3.5"/><circle cx="30.6" cy="48.6" r="3.5"/><circle cx="37.8" cy="48.6" r="3.5"/><circle cx="27" cy="42.6" r="3.5"/><circle cx="34.2" cy="42.6" r="3.5"/></g>
    </g>
    <g class="only-lit">
      <rect class="sc-wall" x="0" y="38" width="60" height="27"/>
      <circle class="sc-glow" cx="30" cy="40" r="22"/>
      <path class="sc-dark" d="M10.4,37 H12.8 V63 H10.4 Z M47.2,37 H49.6 V63 H47.2 Z"/>
      <path class="sc-cream" d="M14.5,24 H20.7 L16.2,36 q-4.6,5.6 -9.2,0 Z M26.9,24 H33.1 L34.6,36 q-4.6,5.6 -9.2,0 Z M39.3,24 H45.5 L53,36 q-4.6,5.6 -9.2,0 Z"/>
      <path class="sc-bread-dark" d="M20.7,24 H26.9 L25.4,36 q-4.6,5.6 -9.2,0 Z M33.1,24 H39.3 L43.8,36 q-4.6,5.6 -9.2,0 Z"/>
      <path class="sc-cord" d="M30,37.4 V40.6"/>
      <ellipse class="sc-bulb" cx="30" cy="41.8" rx="2.2" ry="1.7"/>
      <rect class="sc-counter" x="6" y="52" width="48" height="12"/>
      <path class="sc-edge" d="M6,52 H54"/>
      <g class="sc-bread"><circle cx="17.4" cy="48.9" r="3.1"/><circle cx="23.8" cy="48.9" r="3.1"/><circle cx="20.6" cy="44" r="3.1"/></g>
      <path class="sc-leaf" d="M27.4,52 C26.2,47.6 28.6,44.6 31.4,45.6 C32.6,43.6 36,44 36.4,46.6 C39,47.2 39.2,50.4 37.4,52 Z"/>
      <path class="sc-cream" d="M40.6,52 V46.6 L50.6,52 Z"/>
      <path class="sc-creamshade" d="M40.6,52 V46.6 L43.4,48.1 V52 Z"/>
    </g>`,
  butik: `
    <g class="q"><circle cx="30" cy="19.6" r="2.3"/><path d="M29,21 H31 V26 H29 Z"/><path d="M24.6,24.6 C26.4,27.6 33.6,27.6 35.4,24.6 L37.4,31 C35.4,34.6 34.8,37.4 35.8,40 L43,56.4 C35.6,59 24.4,59 17,56.4 L24.2,40 C25.2,37.4 24.6,34.6 22.6,31 Z"/><path d="M29.1,57 H30.9 V63 H29.1 Z"/></g>`,
  kvetinarstvi: `
    <path class="q-line" style="stroke-width:1.7" d="M30,48 V27 M27.6,48 C26.4,41 23.4,35 21,31 M32.4,48 C33.6,41 36.6,35 39,31"/>
    <g class="q"><path d="M24.4,63 C20.6,57 21.2,50.6 25,47.4 H35 C38.8,50.6 39.4,57 35.6,63 Z"/>
    <path d="M25.7,25 C25.3,20 26.3,16.8 27.4,15.2 L30,18.8 L32.6,15.2 C33.7,16.8 34.7,20 34.3,25 C33,28.5 27,28.5 25.7,25 Z"/>
    <path d="M25.7,25 C25.3,20 26.3,16.8 27.4,15.2 L30,18.8 L32.6,15.2 C33.7,16.8 34.7,20 34.3,25 C33,28.5 27,28.5 25.7,25 Z" transform="translate(-10.4 3.6) rotate(-20 30 25)"/>
    <path d="M25.7,25 C25.3,20 26.3,16.8 27.4,15.2 L30,18.8 L32.6,15.2 C33.7,16.8 34.7,20 34.3,25 C33,28.5 27,28.5 25.7,25 Z" transform="translate(10.4 3.6) rotate(20 30 25)"/>
    <path d="M27,47.4 C21.6,45 18.6,41 18,36.6 C22,38.4 25.6,42.4 28.4,46.6 Z M33,47.4 C38.4,45 41.4,41 42,36.6 C38,38.4 34.4,42.4 31.6,46.6 Z"/></g>`,
  /* the station: the platform clock on its bracket and a suitcase waiting under it */
  nadrazi: `
    <path class="q-line" style="stroke-width:2" d="M30,6 V17.6"/>
    <rect class="q" x="27.2" y="16.4" width="5.6" height="3" rx="1.2"/>
    <circle class="q-line" style="stroke-width:3" cx="30" cy="29.4" r="9.4"/>
    <path class="q-line" style="stroke-width:1.9" d="M30,29.4 V23.6 M30,29.4 L34.2,31.8"/>
    <path class="q" d="M18.6,50.4 Q18.6,47.8 21.2,47.8 H38.8 Q41.4,47.8 41.4,50.4 V61 Q41.4,63.6 38.8,63.6 H21.2 Q18.6,63.6 18.6,61 Z"/>
    <path class="q-line" style="stroke-width:1.9" d="M26,47.8 V45.8 Q26,43.8 28,43.8 H32 Q34,43.8 34,45.8 V47.8"/>
    <path class="q-cut" d="M23.6,47.8 V63.6 M36.4,47.8 V63.6"/>`,
  /* the doctor: a stethoscope left on the sill */
  lekar: `
    <path class="q-line" style="stroke-width:2.5" d="M22.4,23 V32 C22.4,39.4 25.8,43 30,43 C34.2,43 37.6,39.4 37.6,32 V23"/>
    <path class="q-line" style="stroke-width:2.5" d="M30,43 V49.4 C30,56.6 34.6,60 39.4,58.6 C43.8,57.2 45.4,53 45.2,49"/>
    <circle class="q" cx="22.4" cy="21.6" r="2.1"/><circle class="q" cx="37.6" cy="21.6" r="2.1"/>
    <circle class="q-line" style="stroke-width:2.6" cx="45.2" cy="44.6" r="3.9"/>`,
};

/* One place = one slot. `st` is done | now | dim. */
export function slot(p) {
  const st = p.state, lit = st !== 'dim';
  const x = +(p.cx - 30 * p.s).toFixed(1);
  return `
  <g class="place is-${st}" id="misto-${p.id}" transform="translate(${x} ${p.top}) scale(${p.s})">
    ${st === 'now' ? '<circle class="halo" cx="30" cy="42" r="72" fill="url(#halo)"/>' : ''}
    <ellipse class="ground-shadow" cx="33" cy="74.4" rx="37" ry="5.4" filter="url(#soft-s)"/>
    ${lit ? `<path d="${HOUSE}" class="bloom" filter="url(#bloom)"/>` : ''}
    <path class="chimney" d="M40.4,3 H46.6 V18 H40.4 Z"/>
    <path class="chimney-snow" d="M39.4,3.6 Q43.5,-1.6 47.6,3.6 Z"/>
    <path d="${HOUSE}" fill="url(#glass-${st})"/>
    <g clip-path="url(#slot-clip)">
      ${st === 'dim' ? '<circle cx="30" cy="59" r="18" fill="url(#ember)"/>' : ''}
      <g class="art">${ART[p.art]}</g>
      <path class="sill" d="M0,63 H60 V72 H0 Z"/>
      <path class="sill-snow" d="M0,64.4 C5,60 13,61.2 21,60.6 C31,59.9 39,61.6 47,60.7 C53,60 57.5,61 60,64.4 Z"/>
      ${st === 'dim' ? '<rect x="0" y="0" width="60" height="72" fill="url(#frost)"/>' : '<rect x="0" y="0" width="60" height="72" fill="url(#sheen)"/>'}
    </g>
    <path d="${HOUSE}" class="frame"/>
    <path d="${ROOF}" class="cap"/>
    <path d="${MOUND}" class="mound"/>
    ${lit ? `<path d="${MOUND}" class="mound-warm"/>` : ''}
  </g>`;
}

/* ================= the hillside (home.src.html) ================= */

const LAND = `<defs>
  <linearGradient id="h1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--hill-1a)"/><stop offset=".28" style="stop-color:var(--hill-1b)"/></linearGradient>
  <linearGradient id="h2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--hill-2a)"/><stop offset=".3" style="stop-color:var(--hill-2b)"/></linearGradient>
  <linearGradient id="h3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--hill-3a)"/><stop offset=".34" style="stop-color:var(--hill-3b)"/></linearGradient>
  <linearGradient id="h4" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--hill-4a)"/><stop offset=".4" style="stop-color:var(--hill-4b)"/></linearGradient>
  <linearGradient id="h5" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--hill-5a)"/><stop offset=".5" style="stop-color:var(--hill-5b)"/></linearGradient>

  <!-- sklo slotů a světlo: všechno z proměnných atmosféry -->
  <linearGradient id="glass-done" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--glass-done-0)"/><stop offset=".5" style="stop-color:var(--glass-done-1)"/><stop offset="1" style="stop-color:var(--glass-done-2)"/></linearGradient>
  <linearGradient id="glass-now" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--glass-now-0)"/><stop offset=".5" style="stop-color:var(--glass-now-1)"/><stop offset="1" style="stop-color:var(--glass-now-2)"/></linearGradient>
  <linearGradient id="glass-dim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--glass-dim-0)"/><stop offset=".55" style="stop-color:var(--glass-dim-1)"/><stop offset="1" style="stop-color:var(--glass-dim-2)"/></linearGradient>
  <linearGradient id="frost" x1="0" y1="0" x2="0" y2="1"><stop offset=".35" style="stop-color:var(--frost-glass)" stop-opacity="0"/><stop offset="1" style="stop-color:var(--frost-glass)" stop-opacity=".26"/></linearGradient>
  <radialGradient id="sheen" cx=".5" cy=".6" r=".62"><stop offset=".3" stop-color="#b24a1a" stop-opacity="0"/><stop offset="1" stop-color="#b24a1a" stop-opacity=".22"/></radialGradient>
  <radialGradient id="ember"><stop offset="0" style="stop-color:var(--ember)" stop-opacity=".46"/><stop offset="1" style="stop-color:var(--ember)" stop-opacity="0"/></radialGradient>
  <linearGradient id="sc-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sc-wall-0)"/><stop offset="1" style="stop-color:var(--sc-wall-1)"/></linearGradient>
  <linearGradient id="sc-counter" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sc-counter-0)"/><stop offset="1" style="stop-color:var(--sc-counter-1)"/></linearGradient>
  <radialGradient id="sc-glow"><stop offset="0" stop-color="#fffbe6" stop-opacity=".95"/><stop offset=".4" stop-color="#fff3c8" stop-opacity=".5"/><stop offset="1" stop-color="#fff3c8" stop-opacity="0"/></radialGradient>
  <linearGradient id="mound-warm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--drift-warm)" stop-opacity=".9"/><stop offset="1" style="stop-color:var(--drift-warm)" stop-opacity=".25"/></linearGradient>
  <radialGradient id="halo"><stop offset="0" style="stop-color:var(--bloom)" stop-opacity=".6"/><stop offset=".45" style="stop-color:var(--bloom)" stop-opacity=".22"/><stop offset="1" style="stop-color:var(--bloom)" stop-opacity="0"/></radialGradient>
  <radialGradient id="pool"><stop offset="0" style="stop-color:var(--drift-warm)" stop-opacity=".58"/><stop offset=".55" style="stop-color:var(--bloom)" stop-opacity=".18"/><stop offset="1" style="stop-color:var(--bloom)" stop-opacity="0"/></radialGradient>
  <radialGradient id="haze"><stop offset="0" style="stop-color:var(--haze)" stop-opacity=".24"/><stop offset=".7" style="stop-color:var(--haze)" stop-opacity=".1"/><stop offset="1" style="stop-color:var(--haze)" stop-opacity="0"/></radialGradient>
  <radialGradient id="fairy"><stop offset="0" style="stop-color:var(--fairy)" stop-opacity=".8"/><stop offset=".4" style="stop-color:var(--fairy-glow)" stop-opacity=".28"/><stop offset="1" style="stop-color:var(--fairy-glow)" stop-opacity="0"/></radialGradient>
  <radialGradient id="lamp"><stop offset="0" style="stop-color:var(--lamp)" stop-opacity=".78"/><stop offset=".45" style="stop-color:var(--fairy-glow)" stop-opacity=".26"/><stop offset="1" style="stop-color:var(--fairy-glow)" stop-opacity="0"/></radialGradient>
  <radialGradient id="moonhalo"><stop offset="0" stop-color="#fff3d6" stop-opacity=".22"/><stop offset="1" stop-color="#fff3d6" stop-opacity="0"/></radialGradient>
  <filter id="bloom" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="5.5"/></filter>
  <filter id="soft" x="-30%" y="-200%" width="160%" height="500%"><feGaussianBlur stdDeviation="9"/></filter>
  <filter id="soft-s" x="-20%" y="-100%" width="140%" height="300%"><feGaussianBlur stdDeviation="2.6"/></filter>
  <filter id="lift" x="-5%" y="-12%" width="110%" height="124%"><feDropShadow dx="0" dy="-2.2" stdDeviation="3.2" flood-color="#0b0d2c" flood-opacity=".42"/></filter>
  <clipPath id="slot-clip"><path d="M30,3.4 L57,27.4 V68.5 Q57,72 53.5,72 H6.5 Q3,72 3,68.5 V27.4 Z"/></clipPath>

  <!-- domky a stromy v pozadí (papírové výstřižky) -->
  <symbol id="hs-a" overflow="visible"><path d="M-8,0 V-11 H8 V0 Z" fill="currentColor"/><path d="M-10,-10.4 L0,-20 L10,-10.4 Z" fill="currentColor"/><path class="roofsnow" d="M-11,-10 L0,-21 L11,-10 L9.2,-9.2 L0,-17.6 L-9.2,-9.2 Z"/><rect class="w" x="-2" y="-8.4" width="4" height="4.8" rx=".7"/></symbol>
  <symbol id="hs-b" overflow="visible"><path d="M-13,0 V-9 H13 V0 Z" fill="currentColor"/><rect x="5" y="-19.6" width="3.2" height="5" fill="currentColor"/><path class="roofsnow" d="M-15.4,-8.4 L-10,-16.4 H10 L15.4,-8.4 Z"/><rect class="w" x="-9" y="-6.6" width="3.5" height="3.9" rx=".6"/><rect class="w" x="-1.75" y="-6.6" width="3.5" height="3.9" rx=".6"/><rect class="w off" x="5.5" y="-6.6" width="3.5" height="3.9" rx=".6"/></symbol>
  <symbol id="hs-c" overflow="visible"><path d="M-5.5,0 V-17 H5.5 V0 Z" fill="currentColor"/><path d="M-7,-16.4 L0,-27 L7,-16.4 Z" fill="currentColor"/><path class="roofsnow" d="M-7.9,-16 L0,-28.2 L7.9,-16 L6.2,-15.4 L0,-24.4 L-6.2,-15.4 Z"/><rect class="w" x="-1.8" y="-13.6" width="3.6" height="4.2" rx=".6"/><rect class="w off" x="-1.8" y="-7.2" width="3.6" height="4.2" rx=".6"/></symbol>
  <symbol id="church" overflow="visible"><path d="M-3.4,0 V-22 H3.4 V0 Z M3,0 V-11 H13 V0 Z" fill="currentColor"/><path d="M-4.4,-21.6 L0,-40 L4.4,-21.6 Z" fill="currentColor"/><path class="roofsnow" d="M-4.9,-21.4 L0,-41.5 L0,-36 L-3.2,-21 Z"/><path class="roofsnow" d="M2.4,-10.6 L4.6,-14.6 H11.6 L13.8,-10.6 Z"/><path class="w" d="M-1.2,-13 V-16.4 A1.2,1.2 0 0 1 1.2,-16.4 V-13 Z"/></symbol>
  <symbol id="fir" overflow="visible"><path d="M0,-60 L9,-38 H4.6 L13,-20 H6.6 L17,-2 H1.7 V3 H-1.7 V-2 H-17 L-6.6,-20 H-13 L-4.6,-38 H-9 Z" fill="currentColor"/><path class="firsnow" d="M0,-60 L-9,-38 L-2.4,-41.5 Z M-4.6,-38 L-13,-20 L-4.4,-24.6 Z M-6.6,-20 L-17,-2 L-6.4,-8 Z"/></symbol>
</defs>

<!-- srpek měsíce -->
<g class="moon">
  <circle cx="334" cy="30" r="30" fill="url(#moonhalo)"/>
  <path d="M338.6,19.4 A11.4,11.4 0 1 0 344.9,37.9 A9.2,9.2 0 0 1 338.6,19.4 Z" fill="#fff1cf"/>
</g>

<!-- vzdálené hřebeny -->
<path d="M-90,122 C-34,98 28,90 80,107 C112,117 132,112 152,100 V210 H-90 Z" style="fill:var(--hill-0)" opacity=".8"/>
<path d="M286,96 C328,74 384,64 480,86 V210 H286 Z" style="fill:var(--hill-0)" opacity=".8"/>

<!-- vrstvy svahu (každá vrhá měkký stín na tu za sebou, jako vrstvený papír) -->
<g filter="url(#lift)"><path d="M-90,152 C10,128 150,76 250,72 C320,70 372,96 480,130 V470 H-90 Z" fill="url(#h1)"/></g>
<path class="rim" d="M-90,152 C10,128 150,76 250,72 C320,70 372,96 480,130" opacity=".4"/>

<g class="far" style="color:var(--house-far)">
  <use href="#hs-a" transform="translate(140 93) scale(.62)"/>
  <use href="#hs-c" transform="translate(153 89) scale(.62)"/>
  <use href="#church" transform="translate(174 83) scale(.72)"/>
  <use href="#hs-b" transform="translate(197 79) scale(.6)"/>
  <use href="#fir" transform="translate(116 106) scale(.3)" style="color:var(--fir-far)"/>
  <use href="#fir" transform="translate(124 103) scale(.38)" style="color:var(--fir-far)"/>
</g>

<!-- cesta nahoře: ještě potemnělá -->
<path class="road" d="M70,126 C100,110 170,96 230,90" stroke-width="4.2"/>
<path class="road" d="M338,147 C296,152 150,148 88,153 C62,155 50,142 70,126" stroke-width="5.4"/>

<ellipse class="mistband" cx="120" cy="132" rx="170" ry="10" opacity=".2" filter="url(#soft)"/>

<g filter="url(#lift)"><path d="M-90,188 C40,150 140,156 220,160 C300,164 384,150 480,126 V470 H-90 Z" fill="url(#h2)"/></g>
<path class="rim" d="M-90,188 C40,150 140,156 220,160 C300,164 384,150 480,126" opacity=".32"/>

<path class="road" d="M104,244 C150,238 230,236 284,232 C334,228 382,218 370,198 C361,184 352,164 340,148" stroke-width="7"/>

<ellipse class="mistband" cx="300" cy="202" rx="150" ry="10" opacity=".16" filter="url(#soft)"/>

<g filter="url(#lift)"><path d="M-90,272 C20,244 120,240 200,242 C290,244 384,232 480,212 V470 H-90 Z" fill="url(#h3)"/></g>
<path class="rim" d="M-90,272 C20,244 120,240 200,242 C290,244 384,232 480,212" opacity=".32"/>

<path class="road" d="M164,322 C116,318 60,300 41,276 C29,260 70,254 104,254" stroke-width="8.6"/>
<g style="color:var(--house)">
  <use href="#hs-a" transform="translate(16 264) scale(.92)"/>
  <use href="#hs-c" transform="translate(34 261) scale(.9)"/>
  <use href="#hs-b" transform="translate(360 240) scale(.9)"/>
</g>

<ellipse class="mistband" cx="90" cy="298" rx="150" ry="9" opacity=".12" filter="url(#soft)"/>

<g filter="url(#lift)"><path d="M-90,332 C40,300 110,316 190,328 C270,340 352,336 480,316 V470 H-90 Z" fill="url(#h4)"/></g>
<path class="rim" d="M-90,332 C40,300 110,316 190,328 C270,340 352,336 480,316" opacity=".32"/>

<path class="road" d="M312,372 C360,362 428,350 410,334 C396,322 250,329 164,322" stroke-width="10.4"/>
<!--@road-onward-->
<g style="color:var(--house)">
  <use href="#hs-b" transform="translate(22 324) scale(1.1)"/>
</g>

<g filter="url(#lift)"><path d="M-90,424 C10,398 56,394 90,396 C170,402 250,384 300,374 C350,364 420,354 480,348 V470 H-90 Z" fill="url(#h5)"/></g>
<path class="rim" d="M-90,424 C10,398 56,394 90,396 C170,402 250,384 300,374 C350,364 420,354 480,348" stroke-width="1.2" opacity=".36"/>

<!-- světlo na sněhu -->
<!--@pools-->

<!-- cesta dole: už prošlá, z bytu do kavárny svítí lucerny -->
<path class="road-lit" d="M108,392 C152,404 214,398 272,376" stroke-width="22" opacity=".16" filter="url(#soft-s)"/>
<path class="road-lit" d="M108,392 C152,404 214,398 272,376" stroke-width="9.6" opacity=".42"/>
<g class="lamps"><!--@lamps--></g>

<!-- stará lípa na náměstí -->
<g class="linden" transform="translate(198 244)">
  <!--@tree-->
</g>

<!-- jedle -->
<g style="color:var(--fir)">
  <use href="#fir" transform="translate(384 270) scale(.62)"/>
  <use href="#fir" transform="translate(373 276) scale(.46)"/>
  <use href="#fir" transform="translate(6 198) scale(.5)" style="color:var(--fir-far)"/>
  <use href="#fir" transform="translate(18 202) scale(.38)" style="color:var(--fir-far)"/>
</g>

<!-- osm míst -->
<!--@places-->

<!-- popředí -->
<g style="color:var(--fir-near)">
  <use href="#fir" transform="translate(4 452) scale(1.25)"/>
  <use href="#fir" transform="translate(388 436) scale(1.05)"/>
</g>`;

/* ================= the town, put together (build.mjs) ================= */

/** The generator's seeded random: the same stars and snow as in the approved design. */
function lcg(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
}
const f = (n) => Number(n.toFixed(1));

/**
 * The eight stops along the road, in the order the road visits them (= chapter order):
 * centre x, the y of the house's foot, the scale at rest and the scale when the story is here.
 * Town units: the drawing is 390 × 452.
 */
const ROAD = [
  { cx: 78, base: 387.5, s: 1.06, sNow: 1.2 },    // bottom left, where the lit road starts
  { cx: 312, base: 371.9, s: 1.12, sNow: 1.36 },  // bottom right, where the lit road ends
  { cx: 164, base: 330.2, s: 0.92, sNow: 1.1 },
  { cx: 104, base: 255.4, s: 0.88, sNow: 1.06 },
  { cx: 284, base: 243.4, s: 0.88, sNow: 1.06 },
  { cx: 340, base: 149.9, s: 0.86, sNow: 1.02 },
  { cx: 66, base: 151.9, s: 0.86, sNow: 1.02 },
  { cx: 250, base: 83.9, s: 0.86, sNow: 1.02 },
];

/**
 * Where each place stands.
 * @param {{ id: string, name: string, state: "done" | "now" | "dim" }[]} places in road order (at most eight)
 * @returns {{ id: string, name: string, state: string, art: string, cx: number, top: number, s: number, base: number }[]}
 */
export function placeGeometry(places) {
  return places.slice(0, ROAD.length).map((p, i) => {
    const stop = ROAD[i];
    const s = p.state === 'now' ? stop.sNow : stop.s;
    return { ...p, art: p.id, cx: stop.cx, s, base: stop.base, top: f(stop.base - 72 * s) };
  });
}

function treeSvg() {
  const T = linden(5150);
  const { cy, rx, ry } = T.E, n = 13, pts = [];
  for (let i = 0; i < n; i++) { const a = Math.PI * 2 * i / n - Math.PI / 2; pts.push([Math.cos(a) * (rx + 3), cy + Math.sin(a) * (ry + 3)]); }
  let crown = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    const ox = mx * 0.16, oy = (my - cy) * 0.16; // bulge outwards
    crown += `Q${f(mx + ox)},${f(my + oy)} ${f(q[0])},${f(q[1])}`;
  }
  crown += 'Z';
  return `
    <ellipse class="hazeglow" cx="0" cy="${T.E.cy}" rx="${T.E.rx + 15}" ry="${T.E.ry + 13}" fill="url(#haze)"/>
    <g class="fairy"><ellipse cx="0" cy="${T.E.cy + 6}" rx="${T.E.rx + 22}" ry="${T.E.ry + 20}" fill="url(#halo)" opacity=".5"/></g>
    <path class="crown" d="${crown}"/>
    <path class="crown hi" d="${crown}" transform="translate(-7 ${f(T.E.cy * 0.3 - 7)}) scale(.7)" opacity=".42"/>
    <g class="fairy"><ellipse cx="0" cy="4" rx="74" ry="17" fill="url(#pool)"/><ellipse cx="0" cy="3" rx="40" ry="9" fill="url(#pool)"/></g>
    <ellipse cx="6" cy="3.6" rx="24" ry="4.2" style="fill:var(--shade)" opacity=".3" filter="url(#soft-s)"/>
    <g class="twigs">${T.twigs}</g>
    <path class="trunk" d="${T.trunk}"/>
    <g class="wood">${T.wood}</g>
    <path class="trunkfrost" d="${T.trunkFrost}"/>
    <g class="frost">${T.frost}</g>
    <path class="foot" d="M-14,3.2 q6.5,-5.4 14,-4.6 q7.6,-0.8 14.4,4.6 q-14.2,2.8 -28.4,0 Z"/>
    <g class="fairy"><g fill="url(#fairy)">${T.glow}</g><g class="dots">${T.dots}</g></g>`;
}

/* lanterns: seven lit ones along the first stretch of the road, three unlit ones leading on */
const cubic = (p, t) => { const u = 1 - t; return [0, 1].map((i) => u * u * u * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t * t * t * p[3][i]); };
function along(curve, count, t0, t1) {
  const N = 400, pts = [];
  let len = 0, prev = cubic(curve, t0);
  for (let i = 0; i <= N; i++) { const t = t0 + (t1 - t0) * i / N, q = cubic(curve, t); len += Math.hypot(q[0] - prev[0], q[1] - prev[1]); pts.push([t, len]); prev = q; }
  const out = [];
  for (let k = 0; k < count; k++) {
    const target = len * k / (count - 1);
    out.push((pts.find(([, l]) => l >= target) || pts[pts.length - 1])[0]);
  }
  return out;
}
function lantern(curve, t, off, k, lit) {
  const [x, y] = cubic(curve, t), [x2, y2] = cubic(curve, Math.min(1, t + 0.01));
  const len = Math.hypot(x2 - x, y2 - y) || 1, nx = (y2 - y) / len, ny = -(x2 - x) / len; // normal pointing up the slope
  const px = f(x + nx * off), py = f(y + ny * off), h = 7.4 * k;
  return lit
    ? `<circle class="glow" cx="${px}" cy="${f(py - h)}" r="${f(9.5 * k)}" fill="url(#lamp)"/><path class="post" d="M${px},${py} V${f(py - h + 1)}"/><circle class="head" cx="${px}" cy="${f(py - h)}" r="${(1.75 * k).toFixed(2)}"/>`
    : `<g class="unlit"><path class="post" d="M${px},${py} V${f(py - h + 1)}"/><circle class="head" cx="${px}" cy="${f(py - h)}" r="${(1.6 * k).toFixed(2)}"/></g>`;
}
/** The stretch of road from the café up to the bakery, in two curves. */
const BEND = [[312, 372], [360, 362], [428, 350], [410, 334]];
const ONWARD = [[410, 334], [396, 322], [250, 329], [164, 322]];

/** The stretch of road from the bakery round the bend to the market, in two curves. */
const TO_MARKET = [[164, 322], [116, 318], [60, 300], [41, 276]];
const TO_MARKET_2 = [[41, 276], [29, 260], [70, 254], [104, 254]];

/**
 * @param {boolean} toBakery the story has reached the bakery: the lanterns on the way there are lit too
 * @param {boolean} [toMarket] the story has reached the market: so are the ones round the next bend
 */
function lampsSvg(toBakery, toMarket = false) {
  const walked = [[108, 392], [152, 404], [214, 398], [272, 376]];
  let lamps = '';
  along(walked, 7, 0.1, 0.94).forEach((t, i) => { lamps += lantern(walked, t, 6.4, 1 - i * 0.035, true); });
  if (toBakery) {
    along(BEND, 2, 0.34, 0.8).forEach((t, i) => { lamps += lantern(BEND, t, 6.6, 0.76 - i * 0.02, true); });
    along(ONWARD, 5, 0.2, 0.86).forEach((t, i) => { lamps += lantern(ONWARD, t, 6.6, 0.72 - i * 0.015, true); });
  } else {
    along(ONWARD, 3, 0.69, 0.85).forEach((t, i) => { lamps += lantern(ONWARD, t, 6.6, 0.72 - i * 0.03, false); });
  }
  if (toMarket) {
    along(TO_MARKET, 3, 0.3, 0.92).forEach((t, i) => { lamps += lantern(TO_MARKET, t, 6, 0.64 - i * 0.012, true); });
    along(TO_MARKET_2, 2, 0.36, 0.8).forEach((t, i) => { lamps += lantern(TO_MARKET_2, t, 6, 0.6 - i * 0.012, true); });
  }
  return lamps;
}

/** The same stretch as a lit path (drawn only once the bakery is open). */
function litRoadSvg(toBakery, toMarket = false) {
  if (!toBakery) return '';
  const d = 'M312,372 C360,362 428,350 410,334 C396,322 250,329 164,322';
  let out = `<path class="road-lit" d="${d}" stroke-width="18" opacity=".13" filter="url(#soft-s)"/><path class="road-lit" d="${d}" stroke-width="7.6" opacity=".36"/>`;
  if (toMarket) {
    const m = 'M164,322 C116,318 60,300 41,276 C29,260 70,254 104,254';
    out += `<path class="road-lit" d="${m}" stroke-width="15" opacity=".12" filter="url(#soft-s)"/><path class="road-lit" d="${m}" stroke-width="6.2" opacity=".34"/>`;
  }
  return out;
}

/**
 * Soft holes in the falling snow and leaves: no flake may cross a label, a lit window or the
 * header. Boxes in town units, sized generously because labels are set in CSS px.
 */
function maskUri(places) {
  const quiet = [];
  for (const p of places) {
    const w = p.name.length * 10 + (p.state === 'now' ? 58 : 48);
    quiet.push([p.cx - w / 2, p.base - 1, w, p.state === 'now' ? 46 : 38]);
    if (p.state !== 'dim') quiet.push([p.cx - 37 * p.s, p.top - 6, 74 * p.s, 72 * p.s + 10]);
  }
  quiet.push([-20, -20, 430, 36]);   // under the header
  quiet.push([-20, -20, 250, 52]);   // the progress line on short phones
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 452" preserveAspectRatio="none"><defs><filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="390" height="452"><rect width="390" height="452" fill="#fff"/><g filter="url(#b)">${quiet.map(([x, y, w, h]) => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="12"/>`).join('')}</g></mask></defs><rect width="390" height="452" mask="url(#m)"/></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg).replace(/'/g, '%27');
}

/**
 * Everything the home screen needs to draw the town.
 * @param {{ id: string, name: string, state: "done" | "now" | "dim" }[]} placesIn the eight places in road order
 * @returns {{ land: string, stars: string, snowFar: string, snowNear: string, leaves: string, mask: string,
 *             places: ReturnType<typeof placeGeometry> }}
 *          land: the inside of <svg viewBox="0 0 390 452">; stars: of <svg viewBox="0 0 390 300">;
 *          snowFar / snowNear / leaves: one 390 × 620 tile each; mask: a data URI for CSS mask
 */
export function buildTown(placesIn) {
  const places = placeGeometry(placesIn);
  const rnd = lcg(20261225);
  const R = (a, b) => a + (b - a) * rnd();

  const flakes = (n, rMin, rMax, oMin, oMax, w = 390, h = 620) => {
    let s = '';
    for (let i = 0; i < n; i++) s += `<circle cx="${f(R(0, w))}" cy="${f(R(0, h))}" r="${R(rMin, rMax).toFixed(2)}" opacity="${R(oMin, oMax).toFixed(2)}"/>`;
    return s;
  };
  const snowFar = flakes(64, 0.45, 0.9, 0.3, 0.7);
  const snowNear = flakes(14, 1.1, 1.8, 0.45, 0.8);

  // the star layer is anchored to the top like the header, so the header boxes hold at every width
  const headerBox = (x, y) => (y < 100 && x < 226) || (y < 76 && x > 176);
  let stars = '';
  for (let i = 0; i < 46;) {
    const y = R(30, 230), x = R(4, 386);
    if (headerBox(x, y)) continue;
    const o = R(0.25, 0.9) * (1 - y / 330);
    stars += `<circle${i % 6 === 0 ? ' class="tw"' : ''} cx="${f(x)}" cy="${f(y)}" r="${R(0.4, 1.05).toFixed(2)}" opacity="${o.toFixed(2)}"/>`;
    i++;
  }

  // autumn: a few leaves on the wind (shown only when --leaffall is 1)
  let leaves = '';
  for (let i = 0; i < 18; i++) {
    leaves += `<path class="lf${i % 3}" d="M0,-3.2 C2.3,-2 2.6,1.2 0,3.2 C-2.6,1.2 -2.3,-2 0,-3.2 Z" transform="translate(${f(R(0, 390))} ${f(R(0, 620))}) rotate(${Math.round(R(0, 360))}) scale(${R(0.8, 1.5).toFixed(2)})" opacity="${R(0.55, 0.95).toFixed(2)}"/>`;
  }

  const toBakery = places.some((p) => p.id === 'pekarna' && p.state !== 'dim');
  const toMarket = toBakery && places.some((p) => p.id === 'trh' && p.state !== 'dim');
  const pools = '<g class="pool">' + places.filter((p) => p.state !== 'dim')
    .map((p) => `<ellipse cx="${p.cx}" cy="${f(p.base + 9 * p.s)}" rx="${f(72 * p.s)}" ry="${f(17.6 * p.s)}" fill="url(#pool)"${p.state === 'done' ? ' opacity=".9"' : ''}/>`).join('') + '</g>';

  const land = LAND
    .replace('<!--@lamps-->', lampsSvg(toBakery, toMarket))
    .replace('<!--@road-onward-->', litRoadSvg(toBakery, toMarket))
    .replace('<!--@tree-->', treeSvg())
    .replace('<!--@pools-->', pools)
    .replace('<!--@places-->', places.map(slot).join(''));

  return { land, stars, snowFar, snowNear, leaves, mask: maskUri(places), places };
}
