import config from '../../../../../shared/officialMapConfig.json' with { type: 'json' };
import { episodeMapRoute } from '../../../../../shared/episodeMap.mjs';
import { displayedTimeline } from '../../community/official/mapSearchScope.mjs';
import { timelineSource } from '../../community/official/mapReleaseApi.mjs';
import { mapReturnLink, saveMapVisit } from '../../community/official/mapReturn.mjs';

export { parseTileQuery, tileQueryError } from '../../community/map/mapCoordinates.mjs';

const path = '/community-tile-map/';
const latest = config.episodeMarkers.at(-1);

function directMap(id, title, subtitle, to, { episode, turn }) {
  return { id, type: 'map', edition: 's5', directMap: true, score: 10000, title, subtitle, to, episode, turn };
}

export function latestMapItem() {
  return directMap('map:latest', 'Latest Map', `Season 5 · Episode ${latest.episode} · Turn ${latest.turn}`, { path }, latest);
}

// Resolve explicit shortcuts locally. The map page validates the release
// again when opened, so a stale index cannot select a different frame.
function readCommand(value) {
  const input = String(value ?? '').trim();
  if (/^(?:latest map|map latest)$/i.test(input)) return latestMapItem();
  const turnMatch = /^(?:map\s+)?(?:(?:season|s)\s*(\d+)\s*)?turn\s*#?\s*(-?\d+(?:\.\d+)?)(?:\s+map)?$/i.exec(input);
  const hasMap = /^map\s+|\s+map$/i.test(input);
  const episodeMatch = hasMap && /^(?:(?:season|s)\s*(\d+)\s*)?(?:episode|ep|e)\s*#?\s*(\d+(?:\.\d+)?)$/i.exec(
    input.replace(/^map\s+|\s+map$/gi, '')
  );
  const match = turnMatch || episodeMatch;
  if (!match) return null;
  if (!config.enabled) return { error: 'The official timeline is unavailable.' };
  if (match[1] && Number(match[1]) !== 5) return { error: 'Official map shortcuts are available for Season 5.' };
  if (turnMatch) {
    const turn = Number(match[2]);
    const marker = config.episodeMarkers.find(row => row.turn >= turn);
    if (!marker || turn < 0 || !Number.isInteger(turn)) return { error: `Choose a turn from 0 to ${latest.turn}.` };
    return directMap(`map:turn:${turn}`, `Turn ${turn}`, 'Season 5 · Official map',
      { path, query: { turn: String(turn) } }, { episode: marker.episode, turn });
  }
  const marker = config.episodeMarkers.find(row => row.episode === String(Number(match[2])));
  if (!marker) return { error: 'No official map is available for this episode.' };
  return directMap(`map:episode:${marker.episode}`, `Episode ${marker.episode} Map`, `Season 5 · Turn ${marker.turn}`,
    episodeMapRoute(marker.episode), marker);
}

export function mapCommand(value) {
  const command = readCommand(value);
  return command?.directMap ? command : null;
}

export function mapCommandError(value) {
  return readCommand(value)?.error || '';
}

// The slider does not update the URL. Selecting that URL again must still
// jump to its intended frame, even though Vue Router skips the navigation.
export function refreshMapCommand(item) {
  if (item?.directMap) displayedTimeline.value?.jump?.(item.to.query || {});
}

export function mapOwnerRoute(owner, snapshot = '') {
  return { path, query: { owner, ...(snapshot ? { snapshot } : {}) } };
}

export function profileFromMap(profile, route, router, newTab = false) {
  const timeline = displayedTimeline.value;
  if (route.path !== path || !timeline) return profile;
  const query = { fromMap: timelineSource(timeline.history, timeline.frame.turn) };
  if (!mapReturnLink({ path: profile, query }, null)) return profile;
  const target = !newTab && saveMapVisit(router, route, profile, timeline.capture?.());
  return target || { path: profile, query };
}
