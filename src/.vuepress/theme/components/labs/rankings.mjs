import { aliases, normalizeName } from '../../../data/historyLinks.mjs';

const names = new Map(Object.entries(aliases.s5).flatMap(([canonical, spellings]) =>
  spellings.map(alias => [normalizeName(alias),normalizeName(canonical)])));
export function rankKey(name) {
  const key = normalizeName(name).replace(/^the ket$/, 'ket');
  return names.get(key) ?? key;
}
export const rankingKey = number => 'cbr.localPowerRankings.v1.s5.' + number;

// The week shows progress without loading the official order or disclosing picks.
export function savedRankCount(raw) {
  try {
    const data = JSON.parse(raw);
    const order = Array.isArray(data) ? data : data?.five;
    if (Array.isArray(order) && order.every(name => typeof name === 'string' && name.trim())
      && new Set(order.map(rankKey)).size === order.length && (Array.isArray(data) ? order.length >= 5 : order.length <= 5)) return order.length;
  } catch { /* An invalid draft can be replaced from the rankings editor. */ }
  return 0;
}

// The published civilization histories already resolve spelling changes, missing
// headings and graveyard slides. Preserve their links to the original scenes.
export function rankingRounds(profiles) {
  const rounds = new Map();
  for (const { name, ranks } of profiles) {
    for (const { episode, rank, to } of ranks) {
      if (!rounds.has(episode)) rounds.set(episode, []);
      rounds.get(episode).push({ name, rank, to });
    }
  }
  for (const [number, rows] of rounds) {
    rows.sort((a, b) => a.rank - b.rank);
    // Never silently renumber a comparison when an album has an unknown slot.
    if (rows.some((row, i) => row.rank !== i + 1)) rounds.delete(number);
  }
  return rounds;
}

function readNames(draft, names) {
  if (!Array.isArray(draft)) return null;
  const byName = new Map(names.map(name => [rankKey(name), name]));
  const order = draft.map(name => typeof name === 'string' ? byName.get(rankKey(name)) : null);
  return order.every(Boolean) && new Set(order).size === order.length ? order : null;
}

// Full lists retain the original array format. A named field distinguishes a
// deliberately short top five from a damaged or incomplete full list.
export function restoreDraft(raw, names) {
  if (!raw) return null;
  let draft;
  try { draft = JSON.parse(raw); } catch { return null; }
  if (Array.isArray(draft) && draft.length === names.length) return readNames(draft, names);
  if (draft?.five?.length <= 5) return readNames(draft.five, names);
  return null;
}

export function restoreOrder(raw, names) {
  const order = restoreDraft(raw, names);
  return order?.length === names.length ? order : null;
}

export function serializeDraft(picks, names) {
  return JSON.stringify(picks.length === names.length ? picks : { five: picks });
}

export function completeOrder(picks, alphabetic) {
  return [...picks, ...alphabetic.filter(name => !picks.includes(name))];
}

export function carryOrder(previous, previousField, alphabetic) {
  const retained = previous.filter(name => alphabetic.includes(name));
  return previous.length === previousField.length ? completeOrder(retained, alphabetic) : retained;
}

export function compareOrder(order, official) {
  const ranks = new Map(official.map((name, i) => [name, i + 1]));
  const differences = order.map((name, i) => Math.abs(ranks.get(name) - i - 1));
  const gap = Math.max(0, ...differences);
  return {
    ranks,
    shared: order.slice(0, 5).filter(name => ranks.get(name) <= 5).length,
    exact: differences.filter(n => !n).length,
    average: (differences.reduce((a, b) => a + b, 0) / (order.length || 1)).toFixed(1),
    biggest: order[differences.indexOf(gap)],
    gap,
  };
}

// Movement compares two complete personal top fives. Keep the original draft
// positions, including any gaps left by eliminations since the previous episode.
export function draftMovement(order, lastDraft) {
  if (order.length < 5 || lastDraft.length < 5) return [];
  return order.slice(0, 5).map((name, index) => {
    const before = lastDraft.indexOf(name) + 1, rank = index + 1;
    return { name, rank, before, change: before ? before - rank : null };
  });
}

// A full preview is never a saved entry. Preserve every explicit pick first,
// then fill the remaining slots without consulting this episode's results.
export function rankingPreview(picks, alphabetic, previous = [], published = []) {
  return [previous, published, alphabetic].reduce((order, source) =>
    completeOrder(order, source.filter(name => alphabetic.includes(name))), picks);
}

export function moveRank(order, name, rank) {
  const before = order.indexOf(name);
  if (before < 0 || !Number.isInteger(rank) || rank < 1 || rank > order.length || before === rank - 1) return order;
  const next = [...order];
  next.splice(before, 1);
  next.splice(rank - 1, 0, name);
  return next;
}

// Sorting is a view over the user's ranks, never a reorder operation.
export function rankingRows(order, reference, sort) {
  const prior = new Map(reference.map((name, i) => [name, i + 1]));
  const rows = order.map((name, i) => {
    const rank = i + 1, before = prior.get(name);
    return { name, rank, before, change: before ? before - rank : null };
  });
  const by = {
    name: (a, b) => a.name.localeCompare(b.name, 'en'),
    before: (a, b) => (a.before ?? Infinity) - (b.before ?? Infinity),
    up: (a, b) => (b.change ?? -Infinity) - (a.change ?? -Infinity),
    down: (a, b) => (a.change ?? Infinity) - (b.change ?? Infinity),
    changes: (a,b) => Math.abs(b.change || 0) - Math.abs(a.change || 0),
    gap: (a, b) => (b.change == null ? -1 : Math.abs(b.change)) - (a.change == null ? -1 : Math.abs(a.change)),
  }[sort];
  if (by) rows.sort(by);
  return sort === 'changes' ? rows.filter(row => row.change !== 0) : rows;
}

// Join by name so real ties survive sorting. A top five supplies exactly
// five personal positions, leaving the rest of the standings available.
export function rankingStandings(official, readers, previous, personal) {
  const places = new Map(official.map(row => [row.name,row.rank]));
  const last = new Map(previous.map(row => [row.name,row.rank]));
  const picks = new Map(personal?.result.rows.map(row => [row.name,row]));
  const source = readers.length ? readers : official.map(({name}) => ({name,rank:null}));
  return source.map(row => {
    const pick = picks.get(row.name);
    const pr = places.get(row.name);
    return {
      ...row, official:pr, mine:pick?.mine,
      officialGap:pr && pick ? pick.officialGap : null,
      communityGap:pick?.communityGap ?? null,
      gap:row.rank && pr ? pr - row.rank : null,
      move:row.rank && last.has(row.name) ? last.get(row.name) - row.rank : null,
    };
  });
}

// Sort the published rows only for display. Missing personal picks sort last.
const sizeOfGap = gap => gap == null ? -1 : Math.abs(gap);
const sorts = {
  mine:(a,b) => (a.mine ?? Infinity) - (b.mine ?? Infinity),
  rankers:(a,b) => a.official - b.official,
  gap:(a,b) => sizeOfGap(b.gap) - sizeOfGap(a.gap),
  communityGap:(a,b) => sizeOfGap(b.communityGap) - sizeOfGap(a.communityGap),
  officialGap:(a,b) => sizeOfGap(b.officialGap) - sizeOfGap(a.officialGap),
  rise:(a,b) => (b.move ?? -Infinity) - (a.move ?? -Infinity),
  fall:(a,b) => (a.move ?? Infinity) - (b.move ?? Infinity),
  first:(a,b) => b.firsts - a.firsts,
};
export function sortStandings(rows, by) {
  return sorts[by] ? [...rows].sort(sorts[by]) : rows;
}
