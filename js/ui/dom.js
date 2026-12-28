// Small DOM helpers shared by every screen: h() builds elements, icon() draws the line icons
// of the design. Nothing here runs at import time, so the module also loads under Node.

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Builds an element.
 *   h('a', { class: 'btn', href: '#mesto', onclick: fn }, 'Zpět')
 * Attributes: `class` and `text` set className / textContent, `on…` adds an event listener,
 * `true` gives an empty attribute, `null` / `undefined` / `false` are skipped, anything else is
 * set as an attribute. Children: nodes, strings, numbers or (nested) arrays of them; `null`,
 * `undefined` and `false` are skipped.
 * @param {string} tag
 * @param {Record<string, any> | null} [attrs]
 * @param {...any} kids
 * @returns {HTMLElement}
 */
export function h(tag, attrs, ...kids) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const key of Object.keys(attrs)) {
      const value = attrs[key];
      if (value == null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : value);
    }
  }
  append(node, kids);
  return node;
}

function append(node, kids) {
  for (const kid of kids) {
    if (kid == null || kid === false) continue;
    if (Array.isArray(kid)) append(node, kid);
    else node.append(kid);
  }
}

/**
 * An inline SVG from markup we wrote ourselves (never from user or network text).
 * @param {string | null} viewBox e.g. "0 0 24 24"; null for an SVG that simply fills its box
 * @param {string} inner the SVG content
 * @param {Record<string, string>} [attrs] extra attributes (class, role, aria-label…)
 * @returns {SVGSVGElement}
 */
export function svg(viewBox, inner, attrs = {}) {
  const node = document.createElementNS(SVG_NS, 'svg');
  if (viewBox) node.setAttribute('viewBox', viewBox);
  if (!('aria-label' in attrs)) node.setAttribute('aria-hidden', 'true');
  for (const key of Object.keys(attrs)) node.setAttribute(key, attrs[key]);
  node.innerHTML = inner;
  return node;
}

/** The linden leaf of the wordmark (24 × 24, filled with currentColor). */
export const LEAF = '<g transform="rotate(24 12 12)"><path fill="currentColor" d="M12,1.9 C12.9,4.5 15,6.5 17.3,8.6 C19.7,10.8 21.2,13.1 20.7,15.8 C20.2,18.7 17.5,20.3 14.9,19.8 C13.8,19.6 12.8,19 12.15,18.1 C11.5,19 10.5,19.7 9.3,19.9 C6.5,20.4 3.8,18.7 3.3,15.8 C2.8,13.1 4.3,10.8 6.7,8.6 C9,6.5 11.1,4.5 12,1.9 Z"/><path fill="none" stroke="var(--leaf-vein, #2a1d46)" stroke-opacity=".6" stroke-width=".95" stroke-linecap="round" stroke-linejoin="round" d="M12,6.4 V17.6 M12,11.6 L9,9.4 M12,11.6 L15,9.4 M12,14.6 L7.2,12 M12,14.6 L16.8,12 M12,17 L6.6,16 M12,17 L17.4,16"/><path fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" d="M12.1,18 C12.1,20 12.5,21.4 13.5,22.7"/></g>';

/** name → [viewBox, markup, filled?]. Line icons take their colour from currentColor. */
const ICONS = {
  leaf: ['0 0 24 24', LEAF, true],
  moon: ['0 0 14 14', '<path d="M9.4,1.6 A5.6,5.6 0 1 0 12.6,10.4 A4.6,4.6 0 0 1 9.4,1.6 Z" fill="currentColor"/>', true],
  sun: ['0 0 14 14', '<circle cx="7" cy="7" r="3.4" fill="currentColor"/>', true],
  gear: ['0 0 26 26', '<g fill="none" stroke="currentColor"><circle cx="13" cy="13" r="8.6" stroke-width="3.6" stroke-dasharray="3.38 3.38" stroke-dashoffset="1.69"/><circle cx="13" cy="13" r="6.6" stroke-width="1.8"/><circle cx="13" cy="13" r="2.6" stroke-width="1.7"/></g>', true],
  timer: ['0 0 20 20', '<circle cx="10" cy="10.6" r="6.6"/><path d="M10,7.2 V10.8 L12.4,12.2 M8,1.8 H12"/>'],
  headphones: ['0 0 20 20', '<path d="M3.6,12.4 V10 A6.4,6.4 0 0 1 16.4,10 V12.4"/><path d="M3.6,11.6 H5.6 A1,1 0 0 1 6.6,12.6 V15.6 A1,1 0 0 1 5.6,16.6 H4.6 A1,1 0 0 1 3.6,15.6 Z M16.4,11.6 H14.4 A1,1 0 0 0 13.4,12.6 V15.6 A1,1 0 0 0 14.4,16.6 H15.4 A1,1 0 0 0 16.4,15.6 Z"/>'],
  town: ['0 0 26 26', '<path d="M3.6,21.4 V12.6 L9.4,7.4 L15.2,12.6 V21.4 M7.6,21.4 V16.8 H11.2 V21.4 M2,21.4 H24.2 M20.2,21.4 V14.4"/><circle cx="20.2" cy="10.6" r="3.6"/>'],
  book: ['0 0 26 26', '<path d="M13,7.4 C10.8,5.6 7.6,5 4.2,5.6 V19.8 C7.6,19.2 10.8,19.8 13,21.4 C15.2,19.8 18.4,19.2 21.8,19.8 V5.6 C18.4,5 15.2,5.6 13,7.4 Z M13,7.4 V21.4"/>'],
  card: ['0 0 26 26', '<rect x="3" y="6.2" width="20" height="13.6" rx="2"/><rect x="16.4" y="9" width="3.8" height="4.4" rx=".6"/><path d="M6.2,11.4 H12 M6.2,14.6 H13.6"/>'],
  sofa: ['0 0 26 26', '<path d="M7,12 V8.6 A3,3 0 0 1 10,5.6 H16 A3,3 0 0 1 19,8.6 V12 M4.6,14 A2.1,2.1 0 0 1 8.8,14 V16 H17.2 V14 A2.1,2.1 0 0 1 21.4,14 V18.6 A1.2,1.2 0 0 1 20.2,19.8 H5.8 A1.2,1.2 0 0 1 4.6,18.6 Z M7.4,19.8 V21.8 M18.6,19.8 V21.8"/>'],
  tick: ['0 0 14 14', '<path d="M2.4,7.6 L5.6,10.6 L11.6,3.6"/>'],
  close: ['0 0 16 16', '<path d="M3,3 L13,13 M13,3 L3,13"/>'],
  back: ['0 0 20 20', '<path d="M12.4,4 L6.4,10 L12.4,16"/>'],
  play: ['0 0 20 20', '<path d="M6.2,3.6 L16.2,10 L6.2,16.4 Z" fill="currentColor" stroke-linejoin="round"/>'],
  slow: ['0 0 20 20', '<path d="M3.4,13.6 A6.8,6.8 0 1 1 16.6,13.6"/><path d="M10,12.2 L6.6,8.4"/><circle cx="10" cy="12.4" r="1.5"/>'],
  mic: ['0 0 24 24', '<path d="M12,3 a3,3 0 0 0 -3,3 v6 a3,3 0 0 0 6,0 V6 a3,3 0 0 0 -3,-3 Z M6,11 a6,6 0 0 0 12,0 M12,17 v4"/>'],
  phone: ['0 0 20 20', '<path d="M4.4,3.4 H7.2 L8.6,7 L6.8,8.3 C7.7,10.3 9.5,12.1 11.6,13.1 L13,11.3 L16.6,12.7 V15.5 C16.6,16.2 16,16.7 15.3,16.7 C9,16.4 3.6,11 3.2,4.7 C3.2,4 3.7,3.4 4.4,3.4 Z"/>'],
};

/**
 * One of the design's icons as an inline SVG (decorative: hidden from screen readers).
 * @param {keyof typeof ICONS} name
 * @param {string} [cls] extra class names
 * @returns {SVGSVGElement}
 */
export function icon(name, cls = '') {
  const [viewBox, inner, filled] = ICONS[name] ?? ICONS.leaf;
  return svg(viewBox, inner, { class: ((filled ? 'ico-f ' : 'ico ') + cls).trim() });
}

/**
 * Czech typography: a one-letter preposition or conjunction (v, z, k, s, u, o, a, i) never
 * ends a line; the space after it becomes a no-break space. And an ending written with its
 * hyphen („končí na -en“) is never split after the hyphen (a word joiner follows it). Speech
 * that opens in the middle („… neunzehn“, „…neunzehn, zwanzig…“) keeps its first word next to
 * the dots. A word spelled out in parts („pět-a-dvacet“, „fünf-und-zwanzig“) and a span of
 * numbers („Sa 7–13“) stay in one piece as well.
 * @param {string} text Czech text
 * @returns {string}
 */
export function vazby(text) {
  const tie = (s) => s.replace(/(^|[\s(„])([KkSsVvZzOoUuAaIi])[ \t]+(?=\S)/g, '$1$2\u00a0');
  return tie(tie(String(text ?? '')))    // twice: two such words in a row („a k tomu“) share a space
    .replace(/(^|[\s(„])-(?=\p{L})/gu, '$1-\u2060')
    .replace(/„… (?=\S)/g, '„…\u00a0')
    .replace(/…(?=\p{L})/gu, '…\u2060')
    .replace(/\p{L}+(?:-\p{L}+){2,}/gu, (word) => word.replace(/-/g, '-\u2060'))
    .replace(/(\p{L})-(?=\p{Lu})/gu, '$1-\u2060')   // a German compound name („Käse-Keller“) stays whole
    .replace(/(\d)([–-])(?=\d)/g, '$1$2\u2060');
}

/**
 * A two-step confirmation in place: the first tap swaps the button for a question with
 * „yes“ and „no“; only „yes“ runs the action.
 * @param {{ label: string, question: string, yes: string, no?: string, cls?: string, onYes: () => void }} o
 * @returns {HTMLElement}
 */
export function confirmButton({ label, question, yes, no = 'Ne, nechat to tak', cls = 'btn-quiet danger', onYes }) {
  const box = h('div', { class: 'confirm' });
  const ask = () => {
    const yesBtn = h('button', { type: 'button', class: 'btn-quiet danger', text: yes, onclick: () => { rest(); onYes(); } });
    box.replaceChildren(
      h('p', { class: 'confirm-q', text: question }),
      h('div', { class: 'row' }, yesBtn, h('button', { type: 'button', class: 'btn-quiet', text: no, onclick: rest })),
    );
    box.classList.add('is-asking');
    yesBtn.focus();
  };
  const rest = () => {
    box.classList.remove('is-asking');
    box.replaceChildren(h('button', { type: 'button', class: cls, text: label, onclick: ask }));
  };
  rest();
  return box;
}

/**
 * A sheet that slides up from the bottom (the same component as a place's sheet on the map):
 * a title, a close button, any content. Closes on the button, on a tap outside and on Escape;
 * focus returns to whatever opened it.
 * @param {{ title: string, eyebrow?: string, onClose?: () => void }} o
 * @param {...any} content nodes for the body of the sheet
 * @returns {() => void} close (safe to call twice)
 */
export function sheet({ title, eyebrow = '', onClose = null }, ...content) {
  const opener = document.activeElement;
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    document.removeEventListener('keydown', onKey);
    wrap.remove();
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    if (onClose) onClose();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const closeBtn = h('button', { type: 'button', class: 'msheet-close', 'aria-label': 'Zavřít', onclick: close }, h('span', null, icon('close')));
  const panel = h('div', { class: 'msheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sheet-title' },
    h('div', { class: 'grab', 'aria-hidden': 'true' }),
    h('div', { class: 'msheet-head' },
      h('div', { class: 'titles' },
        eyebrow ? h('p', { class: 'eyebrow', text: eyebrow }) : null,
        h('h2', { class: 'h-title', id: 'sheet-title', text: title })),
      closeBtn),
    ...content);
  const wrap = h('div', { class: 'msheet-wrap', onclick: (e) => { if (e.target === wrap) close(); } }, panel);
  document.addEventListener('keydown', onKey);
  document.body.append(wrap);
  closeBtn.focus({ preventScroll: true });
  return close;
}
