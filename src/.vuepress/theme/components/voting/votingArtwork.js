import { withBase } from 'vuepress/client';
import { votingPath } from '../../../../shared/votingSeasons.mjs';
import { trialWeeks } from '../../../../shared/seasonVoting.mjs';
import regions from './s5MapIcons.json';
import weeks from './s5WeekMaps.json';
import world from './s5FinalMap.json';
import { rosterEmblem } from './rosterEmblem.js';

// Only register elections with a matching atlas and roster. An unpublished
// season can run the entire ballot and results flow without artwork.
const archives = {
  's5-trial': { season:5, regions, weeks, world, schedule:trialWeeks },
};

export function electionArt(election) {
  const data = archives[election];
  if (!data) return null;
  return { ...data, election, url:file => withBase(votingPath(data.season) + file),
    emblem:(number,id) => rosterEmblem(number, id, data.season, data.world) };
}

export function regionArt(id) {
  const [,election, num] = /^(.*)-(\d+)$/.exec(id) ?? [];
  const art = electionArt(election);
  return art?.regions[Number(num)] ? { ...art, number:Number(num) } : null;
}
