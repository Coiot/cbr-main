// Read the same end-of-turn frames as the public map. Keep this stream local.
import { readFileSync } from 'node:fs';
import { createTimeline } from '../../src/shared/mapRelease.mjs';

const { release } = JSON.parse(readFileSync(process.argv[2]));
const map = createTimeline(release);
const observed = new Set(release.events.map(e => e.turn));
const ends = new Set(release.bookmarks.map(b => b.turn));
let previous = new Map();
for (let t = release.firstTurn; t <= release.lastTurn; t++) {
  const frame = map.frame(t);
  if (!observed.has(t)) throw new Error('Incomplete map at turn ' + t);
  // A warning about a city need not affect another border or siege. Keep
  // track of the maximum impact of all disputed tiles on a tile contest.
  const disputed = new Set(frame.warnings.map(w => {
    const site = w.match(/tile (\d+)/);
    if (!site) throw new Error(w);
    return Number(site[1]);
  }));
  const tiles = {};
  for (const owner of frame.owners) if (owner >= 0) tiles[owner] = (tiles[owner] || 0) + 1;
  const cities = new Map(frame.cities.map(c => [c.index,c]));
  const changes = [];
  for (const [index,before] of previous) {
    const city = cities.get(index);
    // Founding on a destroyed site never counts as a capture.
    if (city?.id !== before.id || before.owner !== city.owner)
      changes.push([index,before.id,before.owner,city?.id === before.id ? city.owner : null]);
  }
  const sites = ends.has(t) ? frame.cities.map(c => [c.index,c.id,c.owner,c.name]) : undefined;
  console.log(JSON.stringify({turn:t,tiles,changes,sites,disputed:[...disputed]}));
  previous = cities;
}
