import { withBase } from 'vuepress/client';
import atlas from './s5FinalMap.json';

// One row per Season 5 region, one whole roster image per candidate slot.
export function rosterEmblem(number, id) {
  return {
    backgroundImage: 'url("' + withBase('/voting/s5/roster-emblems.webp') + '")',
    backgroundSize: atlas.columns * 100 + '% ' + atlas.rows * 100 + '%',
    backgroundPosition: (id - 1) / (atlas.columns - 1) * 100 + '% ' +
      (number - 1) / (atlas.rows - 1) * 100 + '%',
  };
}
