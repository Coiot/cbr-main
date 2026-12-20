import data from './s5MarketFrames.json' with { type: 'json' };

export const frames = data.frames;
export const startingCredits = 1000, supporterWelcome = 250, monthlyCredits = 50;
export const exchangeStoreKey = 'cbr.localExchange.v1';
export const walletId = (user, demo) => user ? 'user:' + user.id : 'demo:' + demo;

// The reader can show the spendable balance without starting the replay or granting bonuses.
export function availableCredits(state, account) {
  if (!state?.wallets || !account) return null;
  const wallet = state.wallets[account];
  if (!wallet) return startingCredits;
  return Number.isFinite(wallet.cash) ? wallet.cash : null;
}
export const shareValue = 100;
export const emblems = {
  Seychelles: [20, 5], Pakistan: [28, 6], Tang: [33, 8],
  'New South Wales': [41, 5], Yanomami: [52, 6], Tlingit: [43, 5],
};

const number = n => n.toLocaleString('en');
export function markets(round) {
  const start = frames[round], end = frames[round + 1];
  if (!end) return [];
  const target = start.seychellesCities + 5;
  const leader = end.officialRanks && Object.keys(start.officialRanks).find(civ => start.officialRanks[civ] === 1);
  const rankShares = end.officialRanks ? ['Pakistan', 'Tang', 'New South Wales', 'Seychelles'].map(civ => ({
    key: 'pr-' + civ, label: civ + ' ranking', category: 'Power Rankings', civs: [civ], stock: true,
    title: civ + ' ranking', reading: f => '#' + f.officialRanks[civ] + ' in the Power Rankings',
    value: f => rankPayout(f.officialRanks[civ], 'yes'),
  })) : [];
  return [
    { key: 'cities', category: 'Expansion', label: 'City Count', civs: ['Seychelles'],
      title: `Will Seychelles reach ${target} cities?`,
      reading: f => number(f.seychellesCities) + ' cities', wins: f => f.seychellesCities >= target },
    { key: 'rank', category: 'Standings', label: 'Game Score', civs: ['Pakistan'], title: 'Will Pakistan finish in the top three by score?',
      reading: f => '#' + f.pakistanRank + ' by game score', wins: f => f.pakistanRank <= 3 },
    { key: 'production', category: 'Economy', label: 'Industry', civs: ['New South Wales', 'Tang'],
      title: 'Will New South Wales outproduce Tang?',
      reading: f => number(f.nswProduction) + ' vs ' + number(f.tangProduction) + ' production/turn',
      wins: f => f.nswProduction > f.tangProduction },
    { key: 'science', category: 'Science & Culture', label: 'Science', civs: ['Yanomami', 'Tlingit'],
      title: 'Will Yanomami produce at least twice as much science as Tlingit?',
      reading: f => number(f.yanomamiScience) + ' vs ' + number(f.tlingitScience) + ' science/turn',
      wins: f => f.yanomamiScience >= 2 * f.tlingitScience },
    { key: 'war-chest', category: 'Economy', label: 'War Chest', civs: ['Tang'],
      title: 'Will Tang’s treasury grow by at least 25%?', reading: f => number(f.tangTreasury) + ' gold',
      wins: f => f.tangTreasury >= start.tangTreasury * 1.25 },
    { key: 'mobilization', category: 'Military', label: 'Mobilization', civs: ['Yanomami'],
      title: 'Will Yanomami field a stronger army?', reading: f => number(f.yanomamiArmy) + ' military strength',
      wins: f => f.yanomamiArmy > start.yanomamiArmy },
    { key: 'culture', category: 'Science & Culture', label: 'Culture Boom', civs: ['Tlingit'],
      title: 'Will Tlingit increase its culture per turn by at least 500?', reading: f => number(f.tlingitCulture) + ' culture/turn',
      wins: f => f.tlingitCulture >= start.tlingitCulture + 500 },
    ...(end.officialRanks ? [{
      key: 'podium', category: 'Power Rankings', label: 'Podium Duel', civs: ['Pakistan','Yanomami'],
      title: 'Will Pakistan outrank Yanomami?', reading: f => '#' + f.officialRanks.Pakistan + ' vs #' + f.officialRanks.Yanomami,
      wins: f => f.officialRanks.Pakistan < f.officialRanks.Yanomami,
    }] : []),
    { key: 'double', category: 'Episode Specials', label: 'Double Expansion', civs: ['Seychelles','Yanomami'],
      title: 'Will Seychelles gain cities and Yanomami’s army get stronger?',
      reading: f => number(f.seychellesCities) + ' cities · ' + number(f.yanomamiArmy) + ' military strength',
      wins: f => f.seychellesCities > start.seychellesCities && f.yanomamiArmy > start.yanomamiArmy },
    ...(end.officialRanks ? [{
      key: 'crown', category: 'Episode Specials', label: 'Crown Defence',
      civs: [leader],
      title: `Will ${leader} stay at #1 in the Power Rankings?`,
      reading: f => Object.keys(f.officialRanks).find(civ => f.officialRanks[civ] === 1) + ' ranked first',
      wins: f => Object.keys(start.officialRanks).some(civ => start.officialRanks[civ] === 1 && f.officialRanks[civ] === 1),
    }] : []),
    ...rankShares,
  ].map(m => ({ ...m, id: end.turn + '-' + m.key, round }));
}

export const freshExchange = () => ({ round: 0, wallets: {}, pools: {}, demoMonth: 0 });

function record(wallet, label, amount, details) {
  wallet.cash += amount;
  wallet.activity.unshift({ label, amount, ...details });
}
export function grant(state, account, supporter, month) {
  let wallet = state.wallets[account];
  if (!wallet) {
    wallet = state.wallets[account] = { cash: 0, positions: {}, activity: [], lastBonus: null };
    record(wallet, 'Starting allowance', startingCredits);
  }
  if (supporter && wallet.lastBonus === null) {
    record(wallet, 'Supporter welcome', supporterWelcome);
    wallet.lastBonus = month;
  } else if (supporter && month > wallet.lastBonus) {
    record(wallet, 'Monthly supporter bonus', monthlyCredits);
    wallet.lastBonus = month;
  }
  return wallet;
}

// Logarithmic market scoring rule. Each winning share redeems for 100 credits.
// Subtract the larger inventory before exponentiation for numerical stability.
function cost(yes, no) {
  const liquidity = 12;
  return shareValue * (Math.max(yes, no) + liquidity * Math.log1p(Math.exp(-Math.abs(yes - no) / liquidity)));
}
const pair = () => ({ yes: 0, no: 0 });
// Seed rank shares from the most recent published rank; buy/sell prices then follow the pool.
function openingPool(market) {
  if (!market.stock) return pair();
  const expectation = Math.min(.95, Math.max(.05, market.value(frames[market.round]) / 100));
  return { yes: 12 * Math.log(expectation / (1 - expectation)), no: 0 };
}
export function sideName(market, side) {
  if (market.stock) return side === 'yes' ? 'High rank' : 'Low rank';
  return side === 'yes' ? 'Yes' : 'No';
}
export function rankPayout(rank, side) {
  const high = Math.max(0, shareValue - 10 * (rank - 1));
  return side === 'yes' ? high : shareValue - high;
}

// Prior replays store formatted trade descriptions in the wallet and tape.
export function activityText(text) {
  return text.replace(/\bBack\b/g, 'High rank').replace(/\bFade\b/g, 'Low rank')
    .replace(/\bStock\b/g, 'ranking');
}
export function redemption(market, frame) {
  return market.stock ? market.value(frame) : (market.wins(frame) ? shareValue : 0);
}
export function quote(state, market, side, qty, sell = false) {
  if (!['yes', 'no'].includes(side) || !Number.isSafeInteger(qty) || qty < 1 || qty > 100)
    throw new Error('Choose 1–100 whole shares.');
  const pool = state.pools[market.id] || openingPool(market);
  const next = { ...pool };
  next[side] += sell ? -qty : qty;
  return Math.ceil(cost(next.yes, next.no) - cost(pool.yes, pool.no));
}

// Value a portfolio at the credits obtained by unwinding both sides at today's pool.
export function portfolioValue(state, wallet, list) {
  let value = wallet.cash;
  for (const market of list) {
    const position = wallet.positions[market.id];
    if (!position) continue;
    const pool = state.pools[market.id] || openingPool(market);
    value += Math.floor(cost(pool.yes, pool.no) - cost(pool.yes-position.yes, pool.no-position.no));
  }
  return value;
}

export function trade(state, account, market, side, qty, sell, expected) {
  if (state.round !== market.round) throw new Error('This episode has settled.');
  const wallet = state.wallets[account];
  const charge = quote(state, market, side, qty, sell);
  if (charge !== expected) throw new Error('The price changed. Review the new quote.');
  const shares = wallet.positions[market.id] || pair();
  if (sell && shares[side] < qty) throw new Error('You do not own that many shares.');
  if (!sell && charge > wallet.cash) throw new Error('You need more credits for this order.');
  const change = sell ? -qty : qty;
  const pool = state.pools[market.id] ||= openingPool(market);
  pool[side] += change;
  shares[side] += change;
  wallet.positions[market.id] = shares;
  const tape = state.tape ||= [];
  const print = { id: market.id, label: market.label, actor: account.startsWith('desk:') ? account.slice(5) : 'Player',
    side: sideName(market, side), sell, qty, quote: quote(state, market, 'yes', 1), delta: charge };
  tape.unshift(print);
  if (tape.length > 36) tape.pop();
  record(wallet, `${sell ? 'Sold' : 'Bought'} ${qty} ${sideName(market, side)} · ${market.label} · Episode ${frames[state.round+1].episode}`, -charge,
    { kind: sell ? 'sale' : 'purchase', marketId: market.id, replay: state.replay ?? 0, side, qty });
}

export function settle(state, round) {
  if (state.round !== round || !frames[round + 1]) throw new Error('This round has already closed.');
  const end = frames[round + 1];
  for (const market of markets(round)) {
    const value = redemption(market, end);
    const outcome = market.stock ? '#' + end.officialRanks[market.civs[0]] : sideName(market, value ? 'yes' : 'no');
    for (const wallet of Object.values(state.wallets)) {
      const position = wallet.positions[market.id];
      if (!position) continue;
      if (position.yes || position.no)
        record(wallet, `${market.label} · ${outcome} · Episode ${end.episode} payout`, position.yes * value + position.no * (shareValue - value),
          { kind: 'payout', marketId: market.id, replay: state.replay ?? 0 });
      delete wallet.positions[market.id];
    }
  }
  state.round++;
}

// Local synthetic order flow. Traders see opening data and the live book only.
export function simulate(state, round, random = Math.random) {
  if (state.round !== round || !frames[round + 1]) return;
  const available = markets(round);
  for (const desk of ['Value Desk', 'Momentum Desk', 'Speculators']) {
    const market = available.splice(Math.floor(random() * available.length), 1)[0];
    const price = quote(state, market, 'yes', 1);
    const prints = (state.tape || []).filter(p => p.id === market.id);
    const anchor = market.stock ? market.value(frames[round]) : 50;
    let bias = .5;
    if (desk === 'Value Desk') bias = price > anchor ? .22 : .78;
    if (desk === 'Momentum Desk' && prints.length > 1) bias = prints[0].quote > prints[1].quote ? .75 : .25;
    const side = random() < bias ? 'yes' : 'no';
    const id = 'desk:' + desk;
    const wallet = state.wallets[id] ||= { cash: 25000, positions: {}, activity: [] };
    const qty = 1 + Math.floor(random() * 4);
    const opposite = side === 'yes' ? 'no' : 'yes';
    const sell = (wallet.positions[market.id]?.[opposite] || 0) >= qty;
    const orderSide = sell ? opposite : side;
    const charge = quote(state, market, orderSide, qty, sell);
    if (charge <= wallet.cash) trade(state, id, market, orderSide, qty, sell, charge);
    wallet.activity.length = 0;
  }
}

export function reopen(state) {
  if (frames[state.round + 1]) throw new Error('Finish the current replay first.');
  state.replay = (state.replay ?? 0) + 1;
  state.round = 0;
  state.pools = {};
  state.tape = [];
  state.lastTick = Date.now();
  // Start each simulated desk with a fresh budget. Player balances carry over.
  for (const id of Object.keys(state.wallets)) if (id.startsWith('desk:')) delete state.wallets[id];
}
