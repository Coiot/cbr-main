import { withBase } from 'vuepress/client';
import legacyAtlas from './s5FinalMap.json';

// One row per Season 5 region, one whole roster image per candidate slot.
export function rosterEmblem(number, id, season = 5, atlas = legacyAtlas) {
  return {
    backgroundImage: 'url("' + withBase('/voting/s' + season + '/roster-emblems.webp') + '")',
    backgroundSize: atlas.columns * 100 + '% ' + atlas.rows * 100 + '%',
    backgroundPosition: (id - 1) / Math.max(1, atlas.columns - 1) * 100 + '% ' +
      (number - 1) / Math.max(1, atlas.rows - 1) * 100 + '%',
  };
}
