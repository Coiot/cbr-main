// The replay and scheduled Exchange use the same scoring rule and whole credits.
// Keep this shared by the order ticket and the server, independent of replay data.
export const scheduledStartingCredits = 1000;
export const scheduledShareValue = 100;
export const scheduledMaxQty = 100;

// Logarithmic market scoring rule. Subtract the larger inventory before
// exponentiation for numerical stability.
export function poolCost(yes, no) {
  const liquidity = 12;
  return scheduledShareValue * (Math.max(yes, no) + liquidity * Math.log1p(Math.exp(-Math.abs(yes - no) / liquidity)));
}

export function poolQuote(pool, side, qty, sell) {
  if (!['yes', 'no'].includes(side) || !Number.isSafeInteger(qty) || qty < 1 || qty > scheduledMaxQty)
    throw new Error(`Choose 1–${scheduledMaxQty} whole shares.`);
  const next = { ...pool };
  next[side] += sell ? -qty : qty;
  const charge = Math.ceil(poolCost(next.yes, next.no) - poolCost(pool.yes, pool.no));
  // A buy always costs strictly more than zero, even when a lopsided pool
  // makes the difference between the two costs vanish at double precision.
  return sell ? charge : Math.max(1, charge);
}

// Positive charges spend play credits, negative charges return them on sale.
export function scheduledQuote(trade, side, qty, sell = false) {
  if (!['Yes', 'No'].includes(side)) throw new Error('Choose Yes or No.');
  return poolQuote(trade.pool, side.toLowerCase(), qty, sell);
}
