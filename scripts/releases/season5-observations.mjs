// Derive public turn observations from the matching local release package.
// Only the derived counts and turn references go into the historical replay.
import { ownershipWindows } from './season5-ownership.mjs';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { createTimeline } from '../../src/shared/mapRelease.mjs';
import { validateStatistics } from '../../src/shared/mapStatistics.mjs';

const [file, source] = process.argv.slice(2);
const {id,release} = JSON.parse(readFileSync(file));
const bytes = readFileSync(source);
const {statistics, ...map} = JSON.parse(bytes);
if (createHash('sha256').update(bytes).digest('hex') !== id ||
    !isDeepStrictEqual(map,release) || map.map.id !== 's5' || map.lastTurn !== 1328)
  throw new Error('Use the exact published Season 5 timeline and its matching package.');
validateStatistics(statistics,map);
const timeline = createTimeline(map);
if (process.argv[4] === '--ownership') {
  console.log(JSON.stringify({id, windows:ownershipWindows(map, timeline, statistics)}));
} else {
  console.log(JSON.stringify({id, frames:episodeFrames()}));
}

function episodeFrames() {
  const frames = {};
  let start = map.firstTurn;
  for (const {episode,turn} of map.bookmarks) {
    const {cities} = timeline.frame(turn);
    const counts = {}, capitals = {}, technologies = {}, peaks = {}, lastZero = {};
    for (const {ownerId,name} of map.civilizations) {
      if (name === 'Babylon') continue;
      counts[ownerId] = 0;
      capitals[ownerId] = 0;
    }
    for (const city of cities) {
      if (!Object.hasOwn(counts,city.owner)) throw new Error('Unexpected city owner.');
      counts[city.owner]++;
      if (city.isOriginalCapital) capitals[city.owner]++;
    }
    // Verify both independent plot checkpoints, including tile identity. These
    // use save slots, which are different from public owner IDs.
    const checked = [809,1328].includes(turn);
    if (checked) {
      const saved = JSON.parse(readFileSync(new URL('../map-release/s5-t'+turn+'-plot-checkpoint.json', import.meta.url)));
      const byTile = new Map(saved.cities.map(([tile,slot])=>[tile,map.civilizations[slot].ownerId]));
      if (byTile.size !== cities.length || cities.some(c=>byTile.get(c.index)!==c.owner))
        throw new Error('The published city map disagrees with the plot checkpoint.');
    }
    for (const {owner,values} of statistics.players) {
      if (!Object.hasOwn(counts,owner)) continue;
      const tech = values.technologies ?? [];
      if (tech[turn]!=null) technologies[owner] = tech[turn];
      // Record the first peak inside this interval only. No later readings.
      let last;
      for (let t=start+1; t<=turn; t++) {
        if (tech[t]!=null && (!peaks[owner] || tech[t]>peaks[owner][1])) peaks[owner] = [t,tech[t]];
        if (values.cities?.[t]!=null) last = t;
      }
      if (counts[owner]===0 && last!=null && values.cities[last]===0) lastZero[owner] = last;
    }
    frames[episode] = {start,turn,checked,counts,capitals,technologies,peaks,lastZero};
    start = turn;
  }
  return frames;
}
