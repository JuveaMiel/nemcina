// The look of the town follows the calendar and the clock: data-season / data-part on <html>,
// CSS does the rest. Settings can preview another season or part of day; the preview lives in
// memory only and is gone with the next reload.

import { ambience } from '../core/ambience.js';

/** @typedef {{ season: "jaro" | "leto" | "podzim" | "zima", part: "rano" | "den" | "vecer" | "noc" }} Ambience */

const SEASONS = ['jaro', 'leto', 'podzim', 'zima'];
const PARTS = ['rano', 'den', 'vecer', 'noc'];

/** @type {{ season: string | null, part: string | null }} */
const preview = { season: null, part: null };

/** @returns {{ season: string | null, part: string | null }} what Settings chose; null = by the clock */
export function getPreview() {
  return { ...preview };
}

/**
 * @param {{ season?: string | null, part?: string | null }} choice a value that is not a
 *        known season / part (e.g. "" or null) means „by the clock“
 * @returns {Ambience} what is shown now
 */
export function setPreview(choice) {
  if ('season' in choice) preview.season = SEASONS.includes(choice.season) ? choice.season : null;
  if ('part' in choice) preview.part = PARTS.includes(choice.part) ? choice.part : null;
  return applyAmbience();
}

/**
 * @param {Date} [date]
 * @returns {Ambience} the real season and part of day, with the preview laid over it
 */
export function currentAmbience(date = new Date()) {
  const real = ambience(date);
  return { season: preview.season ?? real.season, part: preview.part ?? real.part };
}

/**
 * Puts the ambience on <html> and tells the screens when it changed
 * (event "lin:ambience" on document, detail = the ambience).
 * @param {Date} [date]
 * @returns {Ambience}
 */
export function applyAmbience(date = new Date()) {
  const now = currentAmbience(date);
  const root = document.documentElement;
  if (root.dataset.season !== now.season || root.dataset.part !== now.part) {
    root.dataset.season = now.season;
    root.dataset.part = now.part;
    document.dispatchEvent(new CustomEvent('lin:ambience', { detail: now }));
  }
  return now;
}
