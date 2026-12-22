import emblems from '@temp/quickJumpEmblems.js';
import { aliases, historyPath } from '../../../data/historyLinks.mjs';

export function favoriteCivSlot(civ) {
  const path = historyPath('s5', civ);
  if (emblems[path]) return emblems[path];
  // Babylon is a favorite option and a ballot candidate outside the winning roster.
  if (path === historyPath('s5', 'Babylon')) return [23, 4];
  for (const [name, spellings] of Object.entries(aliases.s5)) {
    if (spellings.some(alias => historyPath('s5', alias) === path)) {
      return emblems[historyPath('s5', name)];
    }
  }
  return null;
}
