import {getEdition} from '../../../../data/editions.js';
import {historyPath} from '../../../../data/historyLinks.mjs';
import {OWNER_COLOR_MAP,normalizeOwnerKey} from '../../../../data/civColors.mjs';

const competitors=getEdition('s5').competitors;
export const roster=[...competitors,{name:'Babylon',observer:true}];
// The observer (Babylon) has a map color but no competitor profile.
const profiles=competitors.map(civ=>historyPath('s5',civ.name));
export const civilizationHistoryPath=ownerId=>profiles[ownerId] ?? null;

export const civilizationName=name=>String(name||'').trim().replace(/^the\s+/i,'');

// Published owner IDs use the website roster. Save labels can include articles,
// accents or aliases such as Bjarmia, so resolve colours from the roster ID.
export function civilizationStyle(ownerId) {
  const colors=OWNER_COLOR_MAP[normalizeOwnerKey(roster[ownerId]?.name)]||{primary:'#51452f',secondary:'#f4c35e'};
  return {backgroundColor:colors.primary,borderColor:colors.secondary};
}
