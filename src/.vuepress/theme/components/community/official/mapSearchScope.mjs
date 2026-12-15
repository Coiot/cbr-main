import { shallowRef } from 'vue';
import { timelineSource } from './mapReleaseApi.mjs';

// Only the public, full-page timeline sets this. The route alone doesn't reflect scrubbing.
export const displayedTimeline = shallowRef(null);

export function mapSearchSnapshot({ frame, history, map }) {
  return {
    id: timelineSource(history, frame.turn),
    episode_label: `Turn ${frame.turn}`,
    payload: frame.cities.map(city => ({
      tile_key: `${city.index % map.width},${map.height - 1 - Math.floor(city.index / map.width)}`,
      payload: { city, owner: city.owner },
    })),
  };
}
