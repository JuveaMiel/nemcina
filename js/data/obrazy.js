// Which still shows when: the film frame at the top of the daily session.
//
// Three kinds of pictures: a PORTRAIT of whoever speaks (per cast id), a BACKDROP for where the
// day happens, and the CAT for the moments that belong to the tomcat. A character without a
// portrait keeps the backdrop (the screen then shows a small monogram next to the name, see
// js/ui/day-shell.js `speakerLine`). Pure data and pure functions (no DOM), so it runs under Node.
// The same stills also serve as the fronts of postcards (POHLEDY).
//
// The bakery has no painting: its backdrop is a drawing in the app's own language (the bakery
// house of the town map, lit from inside; img/sceny/pekarna.svg).
//
// The tomcat's photograph shows the key on its red ribbon lying next to him. That is true only
// in chapter 1. From chapter 2 on the key is lost and then back on its hook, and the ribbon is
// a bow on his neck: there his moments use the close-up (`kocour_zblizka`: the same photograph,
// his face and chest only), and never the lines that talk about the bow itself.
//
// Adding a chapter: put the new stills into OBRAZY, the new faces into PORTRETY and one entry
// per day into DNY. A day that is missing here simply plays in front of the default backdrop.

/**
 * @typedef {{ src: string, alt: string, pos: string, zoom?: number, origin?: string }} Obraz
 *          pos: CSS object-position, so the important part survives a low frame;
 *          zoom + origin: a close-up of the same file (CSS scale and transform-origin)
 */

/** Every still by id. Paths are relative to index.html. @type {Record<string, Obraz>} */
export const OBRAZY = {
  josefina: { src: './img/josefina.jpg', alt: 'Josefina se na tebe usmívá', pos: '50% 24%' },
  hanna: { src: './img/sceny/hanna.jpg', alt: 'Hanna s cyklistickou helmou na schodišti', pos: '42% 26%' },
  herr_winkler: { src: './img/sceny/herr_winkler.jpg', alt: 'Pan Winkler u starých hodin na chodbě', pos: '50% 22%' },
  byt: { src: './img/sceny/byt.jpg', alt: 'Tvůj podkrovní byt: pohovka, lampa a krabice, které ještě čekají na vybalení', pos: '50% 58%' },
  schodiste: { src: './img/sceny/schodiste.jpg', alt: 'Schodiště starého domu s hodinami na zdi', pos: '50% 46%' },
  kocour: { src: './img/sceny/kocour.jpg', alt: 'Zrzavý kocour na parapetu, vedle něj klíč na červené stužce', pos: '48% 30%' },
  kocour_zblizka: { src: './img/sceny/kocour.jpg', alt: 'Zrzavý kocour zblízka: spokojeně přivírá oči', pos: '48% 10%', zoom: 1.45, origin: '56% 6%' },
  kavarna: { src: './img/sceny/kavarna.jpg', alt: 'Kavárna paní Sommerové: staré piano, kulaté stolky a vyšívaný polštář v okně', pos: '50% 32%' },
  pekarna: { src: './img/sceny/pekarna.svg', alt: 'Pekárna paní Vogelové: rozsvícený domek s dřevěným preclíkem ve štítě a chlebem na policích', pos: '50% 22%' },
};

/** Cast id → still id. Whoever is missing here has no portrait. @type {Record<string, string>} */
export const PORTRETY = { josefina: 'josefina', hanna: 'hanna', herr_winkler: 'herr_winkler' };

/** The backdrop of a day that DNY does not know. */
export const VYCHOZI_KULISA = 'byt';

/**
 * Per day: `kulisa` the backdrop it starts in; `zmeny` the narration that moves it elsewhere;
 * `kocour` the narration (or choice prompt) that belongs to the cat; `tvare` the narration that
 * happens where there is no picture of the place and is about somebody: their portrait for that
 * one beat (the backdrop itself does not change); `hook` the still under the
 * closing hook line (the current backdrop when missing); `kocourZblizka` the narration that
 * belongs to the cat from chapter 2 on (his close-up, see the top of this file). The texts are
 * the first words of the beat's Czech text (`cs` or `promptCs`): a beat that was reworded
 * simply keeps the backdrop.
 * @type {Record<string, { kulisa: string, zmeny?: { od: string, kulisa: string }[],
 *                         kocour?: string[], kocourZblizka?: string[],
 *                         tvare?: { od: string, obraz: string }[], hook?: string }>}
 */
export const DNY = {
  k1d1: { kulisa: 'schodiste', zmeny: [{ od: 'Vynesete kufr', kulisa: 'byt' }], kocour: ['Vtom se mezi krabicemi'], hook: 'kocour' },
  k1d2: { kulisa: 'byt', zmeny: [{ od: 'Scházíte spolu po schodech', kulisa: 'schodiste' }], kocour: ['O nohy se vám otírá', 'Josefina povytáhne obočí', 'Kocour se na tebe podívá'], hook: 'kocour' },
  k1d3: { kulisa: 'schodiste', kocour: ['To neříká tobě'] },
  // the yard has no picture: Hanna at her bicycle is Hanna; the hook („jen kocour mlčí“) is the cat's
  k1d4: { kulisa: 'schodiste', tvare: [{ od: 'Odpoledne na dvorku', obraz: 'hanna' }], kocour: ['Kocour otevře jedno oko'], hook: 'kocour' },
  k1d5: { kulisa: 'schodiste', hook: 'kocour' },
  k1d6: { kulisa: 'byt', kocour: ['„Bitte!“ odpovíš'] },
  k1d7: { kulisa: 'byt', kocour: ['Nahrnete se k oknu'], hook: 'kocour' },

  /* Chapter 2, the café. The painting shows the piano, the tables and the cushion in the window;
     whoever has no portrait (Frau Sommer, Paula, Jonas, Frau Böhm) speaks in front of it. */
  k2d1: { kulisa: 'kavarna' },                                   // the hook is about the bow and the missing key: the café, not the cat
  k2d2: { kulisa: 'kavarna' },                                   // the hook is the old piano: it is in the painting
  k2d3: { kulisa: 'kavarna', hook: 'herr_winkler' },             // „Zítra večer dobře poslouchejte, paní sousedko.“
  k2d4: { kulisa: 'byt', hook: 'schodiste' },                    // late evening at home; Josefina yawns on the stairs
  k2d5: { kulisa: 'kavarna', hook: 'josefina' },                 // „Dneska platím já.“
  k2d6: { kulisa: 'kavarna', kocourZblizka: ['Kocour otevře jedno oko'] },
  k2d7: { kulisa: 'kavarna', hook: 'pekarna' },                  // the white paw prints lead across the square to the bakery

  /* Chapter 3, the bakery (the drawn backdrop). */
  k3d1: { kulisa: 'pekarna', kocourZblizka: ['Schneeball znamená'] },   // the flour settles: ginger as ever
  k3d2: { kulisa: 'pekarna' },
  k3d3: { kulisa: 'pekarna' },
  k3d4: { kulisa: 'pekarna' },
  k3d5: { kulisa: 'pekarna', hook: 'josefina' },                 // on the bench under the linden she promises a Sunday breakfast
  k3d6: { kulisa: 'pekarna', hook: 'josefina' },                 // „Půjdeš sama.“
  k3d7: { kulisa: 'pekarna' },
};

/**
 * Postcard id → the still on its front and how to crop it (CSS object-position). A postcard
 * that is missing here keeps its drawn front (js/ui/odmeny.js). A photograph goes on a postcard
 * only when it shows what the title says:
 *   p_k1_1 „Dům pod lípou“: her attic flat; the window shows the square with the lit linden.
 *   p_k1_2 „Dvorek s kolem“ and p_k1_3 „Kavárna v noci“ have no fitting still and stay drawn
 *   (the tomcat photograph belongs to the cat's moments in the scenes, not to the café).
 *   p_k2_1 „Kavárna na náměstí“ (POHLEDY_DALSI): the café painting, cropped to the tables by
 *   the window with the embroidered cushion and the square behind the glass.
 *   Every other postcard of chapters 2 and 3 is drawn.
 * @type {Record<string, { obraz: string, pos: string }>}
 */
export const POHLEDY = {
  p_k1_1: { obraz: 'byt', pos: '86% 30%' },
};

/**
 * The same for the chapters after the first (kept apart: POHLEDY is chapter 1 as it was agreed).
 * @type {Record<string, { obraz: string, pos: string }>}
 */
export const POHLEDY_DALSI = {
  p_k2_1: { obraz: 'kavarna', pos: '78% 34%' },
};

/** MEMORY key → still shown while Josefina asks (her portrait when missing). */
export const PAMET = { kocour: 'kocour' };

/**
 * @param {string} id still id
 * @returns {Obraz} the default backdrop for an unknown id
 */
export function obraz(id) {
  return OBRAZY[id] ?? OBRAZY[VYCHOZI_KULISA];
}

/**
 * @param {string | null | undefined} castId
 * @returns {string | null} the still id of that character's portrait, null when there is none
 */
export function portret(castId) {
  const id = PORTRETY[castId];
  return id && OBRAZY[id] ? id : null;
}

/**
 * @param {string} dayId
 * @returns {string} the still id of the backdrop the day starts in
 */
export function kulisaDne(dayId) {
  const id = DNY[dayId]?.kulisa;
  return id && OBRAZY[id] ? id : VYCHOZI_KULISA;
}

const textOf = (beat) => String(beat?.cs ?? beat?.promptCs ?? '');
const starts = (beat, marks) => (marks ?? []).some((mark) => textOf(beat).startsWith(mark));

/** Walks the beats shown so far. @returns {{ kulisa: string, ted: string }} */
function projdi(dayId, beats) {
  const day = DNY[dayId] ?? {};
  let kulisa = kulisaDne(dayId);
  let ted = kulisa;
  for (const beat of Array.isArray(beats) ? beats : []) {
    if (!beat) continue;
    const zmena = (day.zmeny ?? []).find((z) => OBRAZY[z.kulisa] && textOf(beat).startsWith(z.od));
    if (zmena) { kulisa = zmena.kulisa; ted = kulisa; }
    const tvar = (day.tvare ?? []).find((x) => OBRAZY[x.obraz] && textOf(beat).startsWith(x.od));
    if (starts(beat, day.kocour)) ted = 'kocour';
    else if (starts(beat, day.kocourZblizka)) ted = 'kocour_zblizka';
    else if (tvar) ted = tvar.obraz;
    else if (beat.t === 'n') ted = kulisa;                    // narration looks around the room
    else if (beat.t === 'l') ted = portret(beat.who) ?? kulisa; // whoever speaks; nobody's face → the room
    // "w" (Josefina whispers from the side), "say" and "c" (her own turn) keep what is on screen
  }
  return { kulisa, ted };
}

/**
 * The still for the scene as far as it has been shown.
 * @param {string} dayId
 * @param {{ t: string, who?: string, cs?: string, promptCs?: string }[]} beats the beats shown so
 *        far in reading order; the last one is the beat on screen
 * @returns {string} still id
 */
export function obrazSceny(dayId, beats) {
  return projdi(dayId, beats).ted;
}

/**
 * The still under the hook line that closes the scene.
 * @param {string} dayId
 * @param {object[]} beats all beats of the scene as she lived it
 * @returns {string} still id
 */
export function obrazHooku(dayId, beats) {
  const id = DNY[dayId]?.hook;
  return id && OBRAZY[id] ? id : projdi(dayId, beats).kulisa;
}

/**
 * The photograph on the front of a postcard.
 * @param {string} postcardId reward id ("p_k1_1")
 * @returns {(Obraz & { id: string }) | null} null: the postcard is drawn
 */
export function obrazPohlednice(postcardId) {
  const entry = Object.hasOwn(POHLEDY, postcardId) ? POHLEDY[postcardId]
    : Object.hasOwn(POHLEDY_DALSI, postcardId) ? POHLEDY_DALSI[postcardId] : null;
  const pic = entry ? OBRAZY[entry.obraz] : null;
  return pic ? { id: entry.obraz, src: pic.src, alt: pic.alt, pos: entry.pos } : null;
}

/**
 * The still for a MEMORY question.
 * @param {string} key memory key ("napoj", "kocour")
 * @returns {string} still id
 */
export function obrazPameti(key) {
  const id = PAMET[key];
  return id && OBRAZY[id] ? id : 'josefina';
}
