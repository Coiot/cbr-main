import { normalizeName } from '../../../data/historyLinks.mjs';

export const rankKey = name => normalizeName(name).replace(/^the ket$/, 'ket');

// Keep the album's exact spelling when copying a personal draft between episodes.
export function restoreOrder(raw, names) {
  if (!raw) return null;
  let draft;
  try { draft = JSON.parse(raw); } catch { return null; }
  if (!Array.isArray(draft) || draft.length !== names.length) return null;
  const byName = new Map(names.map(name => [rankKey(name), name]));
  const order = draft.map(name => typeof name === 'string' ? byName.get(rankKey(name)) : null);
  return order.every(Boolean) && new Set(order).size === names.length ? order : null;
}

export function compareOrder(order, official) {
  const ranks = new Map(official.map((name, i) => [name, i + 1]));
  const differences = order.map((name, i) => Math.abs(ranks.get(name) - i - 1));
  return {
    ranks,
    exact: differences.filter(n => !n).length,
    average: (differences.reduce((a, b) => a + b, 0) / order.length).toFixed(1),
    biggest: order[differences.indexOf(Math.max(...differences))],
    gap: Math.max(...differences),
  };
}
