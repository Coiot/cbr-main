import { frames, freshExchange, markets } from './exchange.mjs';
import { replaySummary } from './replayPicks.mjs';
import { episodeImpact, walletHistory } from './tradingHistory.mjs';

const count = value => Number.isSafeInteger(value) && value >= 0;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function openPositions(round, positions) {
  if (!record(positions)) return null;
  let holdings = 0, shares = 0;
  for (const { id } of markets(round)) {
    if (!Object.hasOwn(positions, id)) continue;
    const position = positions[id];
    if (!count(position?.yes) || !count(position?.no)) return null;
    // Selling out leaves an empty position until the market settles.
    if (position.yes || position.no) {
      holdings++;
      shares += position.yes + position.no;
    }
  }
  return count(shares) ? { holdings, shares } : null;
}

// A snapshot for the landing page. No wallet creation, grants or replay advancement.
export function tradingSummary(raw, account, includePicks = false) {
  const result = { episode:null, holdings:null, shares:null, lastEpisode:null, profit:null };
  let state;
  try {
    state = raw === null ? freshExchange() : JSON.parse(raw);
  } catch {
    return result;
  }
  if (!count(state?.round) || state.round >= frames.length) return result;
  const { round, wallets, replay = 0 } = state;
  result.episode = frames[round + 1]?.episode ?? null;
  result.lastEpisode = round ? frames[round].episode : null;
  if (!account || !record(wallets)) return result;
  if (includePicks && count(replay)) Object.assign(result,replaySummary(state,account));
  if (!Object.hasOwn(wallets, account)) return { ...result, holdings:0, shares:0 };

  const wallet = wallets[account];
  Object.assign(result, openPositions(round, wallet?.positions));
  if (!round || !count(replay) || !Array.isArray(wallet?.activity) ||
      !wallet.activity.every(entry => typeof entry?.label === 'string' && Number.isSafeInteger(entry.amount))) return result;

  // Match Trading's payouts view, including legacy receipts and early sales.
  // No participation is distinct from trading and breaking even.
  const impact = episodeImpact(walletHistory(state, wallet), replay, round - 1);
  if (impact.rows.length && Number.isSafeInteger(impact.net)) result.profit = impact.net;
  return result;
}
