import { scheduledQuote } from '../../../../shared/scheduledTrading.mjs';
import { quote, rankPayout, shareValue, sideName } from './exchange.mjs';
import { walletHistory } from './tradingHistory.mjs';

// Allocate the average cost of the remaining shares on this side. Credit amounts
// are whole numbers. Leave any rounding remainder with the shares still held.
function saleCost(state, wallet, market, side, qty) {
  const groups = walletHistory(state, wallet).filter(g =>
    g.replay === (state.replay ?? 0) && g.round === market.round);
  const trades = groups.flatMap(g => g.entries).filter(e => e.market.id === market.id && e.side === side);
  let held = 0, cost = 0;
  for (const entry of trades.reverse()) {
    if (entry.kind === 'purchase') {
      held += entry.qty;
      cost -= entry.amount;
    } else if (entry.kind === 'sale') {
      if (held < entry.qty) return null;
      cost -= Math.round(cost * entry.qty / held);
      held -= entry.qty;
    }
  }
  if (held !== wallet.positions[market.id]?.[side] || held < qty) return null;
  return Math.round(cost * qty / held);
}

// Only this order, at today's executable quote. Never read an unrevealed frame.
export function orderPreview(state, wallet, market, side, qty, sell) {
  const { trade } = market;
  const charge = trade ? scheduledQuote(trade, sideName(market, side), qty, sell)
    : quote(state, market, side, qty, sell);
  const balance = wallet.cash - charge;
  if (sell) {
    const cost = trade ? Math.round(trade.cost[side] * qty / trade.held[side])
      : saleCost(state, wallet, market, side, qty);
    return { charge, balance, cost, net: cost == null ? null : -charge - cost };
  }
  const result = perShare => ({ payout: perShare * qty, net: perShare * qty - charge });
  const ranks = market.stock ? Array.from({ length: 11 }, (_, i) => result(rankPayout(i+1, side))) : [];
  return { charge, balance, best: result(shareValue), worst: result(0), ranks };
}
