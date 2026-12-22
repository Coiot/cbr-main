import fs from 'node:fs';
import path from 'node:path';
import { scheduledQuote, scheduledStartingCredits, scheduledShareValue } from '../src/shared/scheduledTrading.mjs';

const pair = () => ({ yes:0, no:0 });
const emptyPosition = () => ({ held:pair(), cost:pair(), net:0, payout:null });
const marketId = (round, market) => round.key + '-' + market.number;

function record(wallet, round, market, at, details) {
  const entry = { at, key:round.key, target:round.target, number:market.number, question:market.question, ...details };
  wallet.cash += entry.amount;
  wallet.activity.unshift(entry);
  return entry;
}

function fill(pools, wallet, round, order, now) {
  const { id, key, number, side, qty, sell, expected } = order;
  if (order.action !== 'trade' || typeof id !== 'string' || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)
      || typeof sell !== 'boolean' || !Number.isSafeInteger(expected)) {
    return { error:'Invalid order. Review the trade and try again.' };
  }
  // Return the original fill on a network retry, even if prices moved or
  // the deadline passed. The same ID must never authorize a different order.
  const prior = wallet.activity.find(entry => entry.id === id);
  if (prior) {
    if (prior.key !== key || prior.number !== number || prior.side !== side || prior.qty !== qty
        || prior.sell !== sell || prior.amount !== -expected) {
      return { error:'This order ID has already been used.' };
    }
    return { receipt:prior };
  }
  const market = round?.markets.find(m => m.number === number);
  if (!round?.open || round.key !== key || !market) {
    return { error:'This question is no longer open for trading.' };
  }
  const code = marketId(round, market);
  const position = wallet.positions[code] ?? emptyPosition();
  const pool = pools[code] ?? pair();
  let charge;
  try { charge = scheduledQuote({ pool }, side, qty, sell); }
  catch (error) { return { error:error.message }; }
  const name = side.toLowerCase();
  const held = position.held[name];
  if (sell && qty > held) return { error:'You do not own that many shares.' };
  if (charge !== expected) return { error:'The price changed. Review the new quote.' };
  if (charge > wallet.cash) return { error:'You need more credits for this order.' };

  // Round on each partial sale, leaving the remainder with the unsold shares.
  if (sell) {
    const basis = Math.round(position.cost[name] * qty / held);
    position.cost[name] -= basis;
    position.net += -charge - basis;
  } else {
    position.cost[name] += charge;
  }
  pool[name] += sell ? -qty : qty;
  position.held[name] += sell ? -qty : qty;
  pools[code] = pool;
  wallet.positions[code] = position;
  const receipt = record(wallet, round, market, now, {
    id, kind:sell ? 'sale' : 'purchase', side, qty, sell, amount:-charge,
  });
  return { receipt };
}

function settle(wallet, round, market, position, outcome, now) {
  // Once paid, a position remains as a snapshot for the results view.
  if (position.payout !== null) {
    if (position.outcome !== outcome) throw new Error('A settled Exchange result changed');
    return;
  }
  if (!outcome || !(position.held.yes || position.held.no)) return;
  position.outcome = outcome;
  position.payout = 0;
  for (const side of ['Yes', 'No']) {
    const name = side.toLowerCase(), qty = position.held[name];
    if (!qty) continue;
    // A void refunds only the cost of shares held at lock. Prior sales stand.
    const basis = position.cost[name];
    const amount = outcome === 'Void' ? basis : outcome === side ? qty * scheduledShareValue : 0;
    position.payout += amount;
    position.net += amount - basis;
    record(wallet, round, market, now, {
      kind:outcome === 'Void' ? 'refund' : 'payout', side, qty, amount, outcome,
    });
  }
}

// The account transaction retries the whole fill on version conflict.
// Guest fills use synchronous file updates on the local server.
export function scheduledTrading({ directory, slate, reader, order, now, ledger }) {
  const file = path.join(directory, 'trading', 'season-' + slate.season + '.json');
  const book = (ledger ? ledger.book : fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null) ?? { wallets:{}, pools:{} };
  const wallet = book.wallets[reader] ?? { cash:scheduledStartingCredits, positions:{}, activity:[] };
  const before = wallet.activity.length;
  // Only readerWindow supplies outcomes. A cutoff or a drafted answer alone
  // never pays out. Settle before pricing so released winnings are spendable.
  const rounds = [...slate.history].reverse().concat(slate.previous, slate.current).filter(Boolean);
  for (const round of rounds) {
    round.markets.forEach((market, i) => {
      const position = wallet.positions[marketId(round, market)];
      if (position) settle(wallet, round, market, position, round.results?.[i].outcome, now);
    });
  }
  const result = order ? fill(book.pools, wallet, slate.current, order, now) : {};
  if (wallet.activity.length !== before) {
    book.wallets[reader] = wallet;
    if (ledger) ledger.book = book;
    else {
      fs.mkdirSync(path.dirname(file), { recursive:true, mode:0o700 });
      fs.writeFileSync(file + '.tmp', JSON.stringify(book), { mode:0o600 });
      fs.renameSync(file + '.tmp', file);
    }
  }
  const net = Object.values(wallet.positions).reduce((sum, position) => sum + position.net, 0);
  for (const round of rounds) {
    for (const market of round.markets) {
      const code = marketId(round, market);
      const position = wallet.positions[code];
      market.trade = { pool:book.pools[code] ?? pair(), traded:!!position, ...(position ?? emptyPosition()) };
    }
  }
  return { startingCredits:scheduledStartingCredits, cash:wallet.cash, net, activity:wallet.activity, ...result };
}
