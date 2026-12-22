import { gapLabel, personalRanking } from './rankingRecord.mjs';
import { rankingRounds, restoreDraft } from './rankings.mjs';

// Count only saved picks. The editor's full preview may include unsaved ranks.
export function rankingSummary(profiles, number, raw, settled, poll) {
  const round = rankingRounds(profiles).get(number);
  if (!round) return null;

  const field = round.map(row => row.name);
  const order = restoreDraft(raw, field);
  const total = field.length, count = order?.length ?? 0;
  const complete = count === 5 || count === total;
  const summary = { total, count, complete, exact: null, shared: null, average: null };
  if (settled !== true) return summary;
  const entry = personalRanking(round,poll,order);
  if (!entry) return summary;

  // Return aggregate scores only, never the underlying rank map or names.
  const { official, community } = entry.result;
  const score = { total, count:entry.result.count, complete:true, exact:official.exact,
    shared:official.shared, average:official.average.toFixed(1) };
  if (community) score.gaps = { community:gapLabel(community.average), official:gapLabel(official.average) };
  return score;
}
