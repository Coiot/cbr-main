import { exchangeStoreKey, frames, freshExchange, markets } from './exchange.mjs';

const valid = side => side === 'Yes' || side === 'No';

// A replay pick has the same market ID and result as its optional trade.
// Keep picks separate from wallets so the first pick never grants credits.
export function replayPick(state, account, market) {
  const side = state.replayPicks?.[account]?.[market.id];
  return valid(side) ? side : null;
}

export function setReplayPick(state, account, id, replay, side) {
  if (!account || !/^(demo|user):.+/.test(account)) throw new Error('Select a reader to make a pick.');
  if (side !== null && !valid(side)) throw new Error('Choose Yes or No.');
  if (replay !== (state.replay ?? 0) || !markets(state.round).some(m => !m.stock && m.id === id)) {
    throw new Error('This question has closed. Check the latest episode.');
  }
  const players = state.replayPicks ??= {};
  const picks = players[account] ??= {};
  if (side === null) delete picks[id];
  else picks[id] = side;
}

// Use the same origin lock as trading. A stale tab cannot overwrite a trade
// or place an answer on a later replay of the same question.
export async function saveFeatured(store, account, featured, side) {
  if (!navigator.locks) throw new Error('Open this lab on localhost with browser storage enabled.');
  return navigator.locks.request(exchangeStoreKey, async () => {
    const raw = store.getItem(exchangeStoreKey);
    const state = raw ? JSON.parse(raw) : freshExchange();
    setReplayPick(state,account,featured.id,featured.replay,side);
    await store.save(exchangeStoreKey, JSON.stringify(state));
    return state;
  });
}

export function replayResults(state, account, round) {
  if (!Number.isInteger(round) || round < 0 || round >= state.round || !frames[round+1]) return [];
  return markets(round).flatMap(market => {
    const pick = !market.stock && replayPick(state,account,market);
    if (!pick) return [];
    const outcome = market.wins(frames[round+1]) ? 'Yes' : 'No';
    return [{ market, pick, outcome, correct:pick === outcome }];
  });
}

export function replaySummary(state,account) {
  const current = markets(state.round).filter(m => !m.stock);
  // Keep the same question after a pick so the reader can revise it. Rotate
  // the lead question between episodes, independently of the answer.
  const m = current.length ? current[state.round % current.length] : null;
  const previous = replayResults(state,account,state.round-1);
  return {
    featured: m && { id:m.id, question:m.title, pick:replayPick(state,account,m), replay:state.replay ?? 0 },
    picks:current.filter(m => replayPick(state,account,m)).length,
    picksPlayed:previous.length,
    picksCorrect:previous.filter(row => row.correct).length,
  };
}
