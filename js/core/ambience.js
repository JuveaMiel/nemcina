// Season and part of day for the look of the app. The UI puts the result on <html> as
// data-season / data-part; CSS does the rest.

/** Hour at which the evening starts: dusk comes early in winter and late in summer. */
const EVENING_FROM = { zima: 16, jaro: 18, podzim: 18, leto: 20 };

/**
 * @param {Date} date the moment to describe; its local month and hour are used
 * @returns {{ season: "jaro" | "leto" | "podzim" | "zima", part: "rano" | "den" | "vecer" | "noc" }}
 *
 * Seasons: March–May jaro, June–August leto, September–November podzim, December–February zima.
 * Parts: noc 22:00–4:59 (to 5:59 in winter), rano to 8:59, den until the evening starts
 * (16:00 zima, 18:00 jaro and podzim, 20:00 leto), vecer to 21:59.
 */
export function ambience(date) {
  const month = date.getMonth() + 1;
  const hour = date.getHours();

  const season = month >= 3 && month <= 5 ? 'jaro'
    : month >= 6 && month <= 8 ? 'leto'
    : month >= 9 && month <= 11 ? 'podzim'
    : 'zima';

  const morningFrom = season === 'zima' ? 6 : 5;
  const part = hour >= 22 || hour < morningFrom ? 'noc'
    : hour < 9 ? 'rano'
    : hour < EVENING_FROM[season] ? 'den'
    : 'vecer';

  return { season, part };
}
