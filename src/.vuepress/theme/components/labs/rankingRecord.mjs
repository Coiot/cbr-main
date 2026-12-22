import { validRankingOrder } from '../../../../shared/communityRankings.mjs';
import { episodes } from '../communitySeason/seasonData.mjs';
import { phase } from '../communitySeason/seasonGame.mjs';
import { rankDistance } from './rankDistance.mjs';
import { restoreDraft } from './rankings.mjs';

export const rankingProfile = { path:'/labs/community-season/', query:{ activity:'profile',view:'rankings' } };
export const gapLabel = value => value == null ? '—' : value.toFixed(2);
export function closer(result) {
  if (!result?.community) return null;
  const diff = result.community.average - result.official.average;
  return diff === 0 ? 'Tie' : diff < 0 ? 'Community' : 'Power rankers';
}

// A receipt is the record of what this reader actually submitted. Editing
// a separate local draft must not silently replace it in the season history.
export function personalRanking(official, poll, draft, preferDraft = false) {
  const field = official.map(row => row.name);
  const receipt = validRankingOrder(field,poll?.mine) ? poll.mine : null;
  const saved = validRankingOrder(field,draft) ? draft : null;
  const differs = !!(receipt && saved && (receipt.length !== saved.length || saved.some((name,i) => name !== receipt[i])));
  const submitted = !!receipt && !(preferDraft && differs);
  const order = submitted ? receipt : saved;
  if (!order) return null;
  // Comparing a voter to their own ballot alone produces an artificial perfect match.
  const alone = !!receipt && poll.count === 1;
  const result = rankDistance(order,official,!alone && poll?.count > 0 ? poll.rows : null);
  if (!result) return null;
  return { submitted, order, differs, alone, result };
}

export function rankingHistory(rounds, votes, drafts, stage) {
  if (!votes) return [];
  const index = new Map(votes.rounds.map(r => [r.episode,r]));
  const history = [];
  for (const [episode,official] of rounds) {
    const poll = index.get(episode);
    const replayIndex = episodes.findIndex(ep => ep.number === episode);
    const replay = replayIndex >= 0 && !votes.scheduled;
    const status = replay ? phase(stage,replayIndex) : null;
    const draft = restoreDraft(drafts[episode],official.map(row => row.name));
    const count = poll?.mine?.length || draft?.length;
    if (!count) continue;
    const unlocked = votes.scheduled ? poll?.status === 'closed' : !replay || status === 'closed';
    const personal = unlocked ? personalRanking(official,poll,draft) : null;
    const result = personal?.result ?? null;
    const query = { episode, view:result ? 'compare' : 'resume' };
    if (replay) query.replay = '1';
    history.push({
      episode,count,result, submitted:!!poll?.mine, alone:!!personal?.alone,
      pending:!unlocked, full:count === official.length, incomplete:count !== 5 && count !== official.length,
      to:{ path:'/labs/my-power-rankings/',query },
    });
  }
  return history.sort((a,b) => b.episode - a.episode);
}

// Keep skipped weeks in the chart as gaps rather than interpolating ranks.
export function distancePoints(history) {
  const scored = history.filter(row => row.result);
  if (!scored.length) return [];
  const results = new Map(scored.map(row => [row.episode,row.result]));
  const from = Math.min(...results.keys()), to = Math.max(...results.keys());
  return Array.from({length:to-from+1},(_,i) => {
    const episode = from+i, result = results.get(episode);
    return { episode, community:result?.community?.average ?? null, official:result?.official.average ?? null };
  });
}
