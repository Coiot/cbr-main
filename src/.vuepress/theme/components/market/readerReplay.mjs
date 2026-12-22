import { episodes } from '../communitySeason/seasonData.mjs';
import { phase, restoreSeason, rosterFor, stageAt } from '../communitySeason/seasonGame.mjs';
import { activeReader, seasonKey } from '../communitySeason/week.mjs';
import { rankingKey, rankKey, savedRankCount } from '../labs/rankings.mjs';

// Never advance the other replay, infer a future lineup, or substitute a
// different episode's ranks when the two clocks are out of step.
export function readerReplay(storage, episode, now, userId) {
  const result = { team:[], ranks:new Map() };
  if (episode == null) return result;
  const index = episodes.findIndex(ep => ep.number === episode);
  if (index >= 0) {
    try {
      const season = restoreSeason(storage.getItem(seasonKey));
      if (phase(stageAt(season,now),index) !== 'upcoming') {
        result.team = rosterFor(season.players[activeReader(season,userId)],index);
      }
    } catch { /* The fantasy replay is optional. */ }
  }
  try {
    const raw = storage.getItem(rankingKey(episode));
    if (savedRankCount(raw)) {
      const saved = JSON.parse(raw);
      const order = Array.isArray(saved) ? saved : saved.five;
      result.ranks = new Map(order.map((name,i) => [rankKey(name), i+1]));
    }
  } catch { /* The private draft is optional. */ }
  return result;
}
