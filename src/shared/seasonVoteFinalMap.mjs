import { trialWeeks } from './seasonVoting.mjs';

export function lineupProgress(entries, election = 's5-trial', groups = trialWeeks) {
  const scheduled = groups.flatMap(group => group.numbers).sort((a,b) => a-b);
  // A fresh trial demonstrates the completed season. Once releases start,
  // the map follows those releases while sample replays stay available.
  const published = entries.filter(region => !region.sample);
  const byId = new Map((published.length ? published : entries).map(region => [region.id, region]));
  const winners = [];
  let resolved = 0, closed = 0;
  for (const number of scheduled) {
    const region = byId.get(election + '-' + String(number).padStart(2, '0'));
    if (!region || region.number !== number || !Number.isInteger(region.seats) || region.seats < 1) continue;
    const { elected, candidates } = region;
    if (!Array.isArray(elected) || elected.length > region.seats || new Set(elected).size !== elected.length) continue;
    if (!elected.every(id => Number.isInteger(id) && id > 0 && candidates?.[id-1]?.name)) continue;
    if (region.sample || region.accepting_votes === false) closed++;
    if (elected.length === region.seats) resolved++;
    for (const id of elected) {
      const { name, leader } = candidates[id-1];
      winners.push({ id, regionId:region.id, number, region:region.name, name, leader });
    }
  }
  return { winners, resolved, total:scheduled.length, final:resolved === scheduled.length && closed === scheduled.length };
}
