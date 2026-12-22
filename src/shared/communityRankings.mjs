function eligibleNames(field) {
  if (!Array.isArray(field)) return null;
  const names = new Set();
  for (const name of field) {
    if (typeof name !== 'string' || !name.trim() || names.has(name)) return null;
    names.add(name);
  }
  return names;
}

function validOrder(names, order) {
  if (!names?.size || !Array.isArray(order) ||
      (order.length !== names.size && order.length !== 5)) return false;
  const seen = new Set();
  for (const name of order) {
    if (!names.has(name) || seen.has(name)) return false;
    seen.add(name);
  }
  return true;
}

export function validRankingOrder(field, order) {
  return validOrder(eligibleNames(field), order);
}

// Each ballot distributes the same total number of places. On a top five,
// the rest of the field shares the mean of places 6 through the final slot.
export function aggregateRankings(field, ballots = []) {
  const names = eligibleNames(field);
  if (!names || !Array.isArray(ballots)) throw new TypeError('Invalid community ranking field or ballots.');
  if (!ballots.length) return [];

  const totals = field.map(name => ({ name, sum: 0, firsts: 0 }));
  const size = names.size;
  for (const order of ballots) {
    if (!validOrder(names, order)) throw new TypeError('Invalid community ranking order.');
    const ranks = new Map(order.map((name, i) => [name, i + 1]));
    const unlisted = (order.length + 1 + size) / 2;
    for (const row of totals) {
      const place = ranks.get(row.name) ?? unlisted;
      row.sum += place;
      if (place === 1) row.firsts++;
    }
  }

  // Assign competition ranks from exact sums, even when display scores round alike.
  totals.sort((a, b) => a.sum - b.sum || a.name.localeCompare(b.name, 'en'));
  let rank;
  return totals.map(({ name, sum, firsts }, i) => {
    if (!i || sum !== totals[i - 1].sum) rank = i + 1;
    const average = Math.round(100 * sum / ballots.length) / 100;
    const score = size === 1 ? 100 :
      Math.round(10000 * (size * ballots.length - sum) / ((size - 1) * ballots.length)) / 100;
    return { name, rank, average, score, firsts };
  });
}

// Only include requested episodes. Looking up each list independently preserves
// gaps when a poll is empty, a result is hidden, or a civilization leaves play.
export function comparisonSeries(rounds, official, name) {
  return rounds.map(({ episode, rows, count }) => {
    const community = count > 0 ? rows?.find(row => row.name === name) : null;
    const published = official.get(episode)?.find(row => row.name === name);
    return {
      episode, community: community?.rank ?? null, official: published?.rank ?? null,
      score: community?.score ?? null, count,
    };
  }).sort((a, b) => a.episode - b.episode);
}
