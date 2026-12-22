import { validRankingOrder } from '../../../../shared/communityRankings.mjs';

// The official ranks define the field. The community can tie (1, 1, 3),
// but must still publish a rank for every eligible civilization.
function rankTable(rows, field) {
  if (!Array.isArray(rows) || !rows.length || (field && rows.length !== field.size)) return null;
  const ranks = new Map();
  for (const row of rows) {
    if (!Number.isInteger(row?.rank) || ranks.has(row.name) || (field && !field.has(row.name))) return null;
    ranks.set(row.name, row.rank);
  }
  const positions = [...ranks.values()].sort((a, b) => a - b);
  if (positions.some((rank, i) => rank !== i + 1 && !(field && rank === positions[i - 1]))) return null;
  return ranks;
}

function stats(rows, source) {
  let total = 0, exact = 0, shared = 0;
  for (const row of rows) {
    const gap = Math.abs(row[source] - row.mine);
    total += gap;
    if (!gap) exact++;
    if (row.mine <= 5 && row[source] <= 5) shared++;
  }
  return { average: total / rows.length, exact, shared };
}

// A positive gap means the reader ranked this civilization higher. A shortlist
// measures only the reader's explicit picks, never the unranked remainder.
export function rankDistance(order, official, community) {
  const published = rankTable(official);
  if (!published || !validRankingOrder([...published.keys()], order)) return null;
  const readers = rankTable(community, published);
  const rows = order.map((name, i) => {
    const mine = i + 1, official = published.get(name), community = readers?.get(name) ?? null;
    return { name, mine, official, community, officialGap: official - mine, communityGap: readers ? community - mine : null };
  });
  return {
    count: rows.length, full: rows.length === published.size,
    official: stats(rows, 'official'), community: readers ? stats(rows, 'community') : null, rows,
  };
}

// Weight each episode equally even when the roster shrinks. Compare the two
// sources head to head only on episodes where both results were available.
export function distanceSummary(list) {
  function season(source) {
    let total = 0, weeks = 0, exact = 0, count = 0;
    for (const week of list) {
      if (!week?.[source]) continue;
      total += week[source].average;
      weeks++;
      exact += week[source].exact;
      count += week.count;
    }
    return { average: weeks ? total / weeks : null, weeks, exact, count };
  }
  const paired = { weeks: 0, official: 0, community: 0, tied: 0 };
  for (const week of list) {
    if (!week?.official || !week.community) continue;
    paired.weeks++;
    const difference = week.official.average - week.community.average;
    if (difference < 0) paired.official++;
    else if (difference > 0) paired.community++;
    else paired.tied++;
  }
  return { official: season('official'), community: season('community'), paired };
}
