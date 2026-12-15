import { normalizeName } from '../../../data/historyLinks.mjs';

export const resultsPerPage = 10;

// A final transfer can credit every ballot to the sole survivor. Compare
// the last two continuing candidates instead, separately for each seat.
export function seatResults(count) {
  return (count?.seats ?? []).map((rounds, index) => {
    const { winner, runnerUp } = rounds.at(-1) ?? {};
    const result = { seat:index + 1, winner, runnerUp };
    if (!winner) return result;
    const prior = count.winners?.slice(0, index) ?? [];
    const opening = rounds[0].counts;
    const starters = Object.keys(opening).map(Number).filter(id => !prior.includes(id));
    if (starters.includes(winner)) {
      result.deficit = Math.max(...starters.map(id => opening[id])) - opening[winner];
      result.openingRank = starters.filter(id => opening[id] > opening[winner]).length + 1;
    }
    if (!runnerUp) return result;
    const deciding = rounds.findLastIndex(({ counts }) =>
      Object.keys(counts).length === 2 && winner in counts && runnerUp in counts);
    if (deciding < 0) return result;
    const votes = rounds[deciding].counts[winner], second = rounds[deciding].counts[runnerUp];
    if (!(votes + second > 0)) return result;
    return { ...result, deciding, votes, second, margin:votes - second, share:100 * votes / (votes + second) };
  });
}

export function marginLabel(margin) {
  return margin == null ? '' : margin === 0 ? 'Tied finish' : margin + (margin === 1 ? ' vote' : ' votes');
}

export function resultEntries(rows, weeks) {
  const groups = new Map(weeks.map(week => [week.number, week.name]));
  return rows.map(row => {
    const results = seatResults(row.breakdown);
    const margins = results.map(result => result.margin).filter(n => n != null);
    const search = normalizeName([row.name, groups.get(row.week_number),
      ...row.candidates.flatMap(candidate => [candidate.name, candidate.leader])].join(' '));
    return { ...row, results, search, total:row.breakdown?.total ?? row.total,
      closest:margins.length ? Math.min(...margins) : null,
      biggest:margins.length ? Math.max(...margins) : null,
      comeback:Math.max(0, ...results.map(r => r.deficit ?? 0)) };
  });
}

export function filterResults(rows, query, week, sort) {
  const terms = normalizeName(query).split(' ');
  return rows.filter(row => (!week || String(row.week_number) === week) &&
    terms.every(term => row.search.includes(term)) &&
    (sort !== 'comeback' || row.comeback > 0))
    .sort((a,b) => {
      if (sort === 'closest') return (a.closest ?? Infinity) - (b.closest ?? Infinity) || a.number - b.number;
      if (['biggest','total','comeback'].includes(sort)) return (b[sort] ?? -1) - (a[sort] ?? -1) || a.number - b.number;
      if (sort === 'name') return a.name.localeCompare(b.name);
      return a.number - b.number;
    });
}

// Navigate between complete counts, skipping individual arrivals and
// duplicate announcement frames. Seek past the elimination animation.
export function roundStops(replay) {
  const opening = replay.frames.findLastIndex(f => /^(first choices|opening totals)$/i.test(f.label));
  const times = new Set([0, replay.duration]);
  for (const [i, f] of replay.frames.entries()) {
    if (i < opening || f.phase === 'recorded' || f.phase === 'winner-reveal') continue;
    if (f.phase !== 'head-to-head' && Object.keys(f.counts).length === 1 && f.at < replay.duration) continue;
    const settle = f.phase === 'published-opening' ? 800 : f.eliminated?.length ? 1400 : f.previousCounts ? 550 : 0;
    times.add(Math.min(f.at + settle, replay.duration));
  }
  return [...times].sort((a,b) => a-b);
}
