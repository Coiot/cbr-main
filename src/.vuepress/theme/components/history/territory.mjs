import { frameSummary } from '../community/replay/replayModel.mjs';
import { createTimeline } from '../../../../shared/mapRelease.mjs';
import { episodeMapTurn } from '../../../../shared/episodeMap.mjs';

// Replay each public endpoint once for the whole roster. Measure tile and city
// ownership independently, just as the map does after captures and razes.
export function territoryByOwner(active, release) {
  const timeline = createTimeline(release);
  const roster = release.civilizations.map(({ ownerId, name }) => ({ ownerId, label: name }));
  const series = Object.fromEntries(roster.map(civ => [civ.ownerId, []]));
  const markers = [...(active.bookmarks || [])].sort((a, b) => Number(a.episode) - Number(b.episode));
  for (const { episode } of markers) {
    const turn = episodeMapTurn(episode, active, release);
    if (turn === null) continue;
    const frame = timeline.frame(turn);
    for (const { ownerId, tiles, cities } of frameSummary(frame, roster)) {
      series[ownerId].push({ episode: Number(episode), turn, tiles, cities });
    }
  }
  return series;
}
