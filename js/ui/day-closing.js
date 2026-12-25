// Step 5, the closing: what she can say now, the day's reward, a line about tomorrow, and one
// button home. `completeDay` runs when this step opens (it changes nothing the second time).
// While the closing is on screen the cursor points at it, so a page that is loaded again the
// same day shows it once more (js/ui/day.js); leaving the screen clears the cursor.

import { h, vazby } from './dom.js';
import { completeDay, chooseItem } from '../core/session.js';
import { allDayIds, nextDayId } from '../core/content.js';
import { mapPlaces, restCs } from '../core/shell.js';
import { kulisaDne } from '../data/obrazy.js';
import { primary, ico } from './day-shell.js';
import { postcardCard, itemChoice } from './odmeny.js';

/** The reward of a day as a block for the closing (null when the day has none). */
export function rewardBlock(app, reward) {
  if (reward?.type === 'postcard') {
    return h('section', { class: 'c-reward' },
      h('h2', { class: 'h-sec', text: 'Přišla ti pohlednice' }),
      postcardCard(reward, { voice: app.voice, world: app.world }),
      h('p', { class: 'd-quiet', text: 'Najdeš ji mezi svými pohlednicemi.' }));
  }
  if (reward?.type === 'item') {
    const saved = h('p', { class: 'd-quiet', role: 'status' });
    const tell = (id) => { saved.textContent = id ? 'Už na tebe čeká v bytě. Kdykoli si to můžeš rozmyslet.' : 'Vyber si, co se ti líbí víc.'; };
    tell(app.progress.items?.[reward.id]);
    return h('section', { class: 'c-reward' },
      h('h2', { class: 'h-sec', text: 'Něco do tvého bytu' }),
      itemChoice(reward, {
        picked: app.progress.items?.[reward.id] ?? null,
        onPick: (variantId) => { chooseItem(app.progress, reward.id, variantId); app.save(); tell(variantId); },
      }),
      saved);
  }
  return null;
}

/**
 * @param {any} env { app, shell, day, fill }
 * @returns {() => void} cleanup
 */
export function closingStep(env) {
  const { app, shell, day, fill } = env;
  const closing = day.closing ?? {};

  completeDay(app.progress, app.srs, day, app.today(), 'full');   // idempotent; clears progress.cur
  app.progress.cur = { dayId: day.id, step: 'closing', pos: 0 };
  app.save();
  app.saveSrs();
  const leave = () => {
    if (app.progress.cur?.step === 'closing' && app.progress.cur.dayId === day.id) { app.progress.cur = null; app.save(); }
  };

  const lastWritten = nextDayId(allDayIds(app.chapters), app.progress) === null;

  shell.setFrame('low');
  shell.setStill(kulisaDne(day.id));
  shell.setScript(
    h('p', { class: 'eyebrow d-eyebrow', text: `${day.n}. den je tvůj` }),
    h('h1', { class: 'h-title d-title', text: 'Co už umíš' }),
    h('ul', { class: 'c-can' }, (closing.canSayCs ?? []).map((line) => h('li', null, ico('tick'), h('span', { text: fill(line, 'cs') })))),
    rewardBlock(app, closing.reward),
    closing.teaserCs ? h('p', { class: 'd-narr c-teaser', text: fill(closing.teaserCs, 'cs') }) : null,
    // after the last written day: the teaser tells what comes, this line says kindly that it is not open yet
    lastWritten ? h('p', { class: 'd-quiet c-soon', text: vazby(restCs(mapPlaces(app.world?.mapa, app.chapters, app.progress)).closing) }) : null);
  shell.setTurn(primary('Zpět do městečka', () => { leave(); app.go('mesto'); }));
  return leave;
}
