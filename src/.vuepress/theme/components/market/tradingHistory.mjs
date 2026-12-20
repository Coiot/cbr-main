import { activityText, frames, markets, sideName } from './exchange.mjs';

const allMarkets = frames.flatMap((_, round) => markets(round));
const byId = new Map(allMarkets.map(market => [market.id, market]));

// Older wallets saved only a human-readable label and a signed credit amount.
// Recognize the two formats used before structured receipts were introduced.
function legacyEntry(label) {
  const match = label.match(/^(.+) · (?:Episode (\d+)( payout)?|T(\d+))$/);
  if (!match) return {};
  const [, body, episode, payout, turn] = match;
  const round = frames.findIndex(f => episode ? f.episode === +episode : f.turn === +turn) - 1;
  const order = body.match(/^(Bought|Sold) (\d+) (Yes|No|High rank|Low rank) · (.+)$/);
  if (!order && !payout && !body.includes(' settled ')) return {};
  const name = order ? order[4] : body.split(/ · | settled /)[0];
  const market = allMarkets.find(m => m.round === round && m.label === name);
  if (!market) return {};
  if (!order) return { market, kind: 'payout' };
  return { market, kind: order[1] === 'Bought' ? 'purchase' : 'sale', qty: +order[2],
    side: order[3] === sideName(market, 'yes') ? 'yes' : 'no' };
}

// Newest first. Keep bonuses in chronological order, outside of trading gains.
export function walletHistory(state, wallet) {
  const groups = [];
  let balance = wallet.cash, replay = 0, latestRound = state.round, seenTrade = true;
  for (const [index,entry] of wallet.activity.entries()) {
    const after = balance;
    balance -= entry.amount;
    const key = wallet.activity.length - index;
    const label = activityText(entry.label);
    const item = entry.marketId ? { ...entry, market: byId.get(entry.marketId) } : legacyEntry(label);
    const { market, kind } = item;
    if (!market) {
      groups.push({ key, label, net: entry.amount });
      continue;
    }
    const { round } = market;
    // Legacy replays reused episode numbers. A payout older than a purchase
    // in the same episode or a jump to a later episode starts a prior replay.
    if (entry.replay != null) replay = entry.replay;
    else if (replay > 0) replay = 0;
    else if (round > latestRound || (round === latestRound && kind === 'payout' && seenTrade)) replay--;
    if (round !== latestRound || replay !== groups.at(-1)?.replay) seenTrade = false;
    latestRound = round;
    if (kind !== 'payout') seenTrade = true;
    let group = groups.at(-1);
    if (!group || group.round !== round || group.replay !== replay) {
      group = { key, round, replay, label: 'Episode ' + frames[round + 1].episode, after, net: 0, entries: [] };
      groups.push(group);
    }
    group.net += entry.amount;
    group.before = balance;
    group.entries.push({ ...item, amount: entry.amount });
  }
  return groups;
}

function totals(entries) {
  const amounts = { purchase: 0, sale: 0, payout: 0, net: 0 };
  for (const { kind, amount } of entries) {
    amounts[kind] += amount;
    amounts.net += amount;
  }
  return amounts;
}

// Cash flows include shares sold before the reveal, even when none remained.
// Always use the actual debits and credits, including order rounding.
export function episodeImpact(history, replay, round) {
  const groups = history.filter(g => g.replay === replay && g.round === round);
  const entries = groups.flatMap(g => g.entries);
  const traded = new Map();
  for (const entry of entries) {
    const { market, qty, side, kind } = entry;
    if (!traded.has(market.id)) traded.set(market.id, { market, yes: 0, no: 0, entries: [] });
    const row = traded.get(market.id);
    row.entries.push(entry);
    if (kind !== 'payout') row[side] += kind === 'sale' ? -qty : qty;
  }
  const rows = Array.from(traded.values(), row => ({ ...row, ...totals(row.entries) }));
  const balance = groups.length === 1 ? { before: groups[0].before, after: groups[0].after } : null;
  return { ...totals(entries), balance, rows: rows.sort((a,b) => Math.abs(b.net) - Math.abs(a.net)) };
}
