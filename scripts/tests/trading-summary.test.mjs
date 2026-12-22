import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frames, freshExchange, grant, markets, quote, reopen, settle, trade, walletId } from '../../src/.vuepress/theme/components/market/exchange.mjs';
import { tradingSummary } from '../../src/.vuepress/theme/components/market/tradingSummary.mjs';

const reader = walletId(null, 'reader');
const member = walletId({ id:'member' }, 'reader');
const summary = (state, account = reader) => tradingSummary(JSON.stringify(state), account);

function order(state, key, side, qty, sell = false, account = reader) {
  const market = markets(state.round).find(m => m.key === key);
  trade(state, account, market, side, qty, sell, quote(state, market, side, qty, sell));
}

test('an unopened exchange shows the first target without granting credits', () => {
  const start = { episode:35, holdings:0, shares:0, lastEpisode:null, profit:null };
  const state = freshExchange();
  assert.deepEqual(tradingSummary(null, reader), start);
  assert.deepEqual(summary(state), start);
  assert.deepEqual(state, freshExchange());
});

test('each open market counts once, both sides count as shares and empty positions disappear', () => {
  const state = freshExchange();
  grant(state, reader, false, 0);
  grant(state, member, true, 0);
  order(state, 'cities', 'yes', 3);
  order(state, 'cities', 'no', 1);
  order(state, 'rank', 'yes', 2);
  order(state, 'pr-Tang', 'no', 1);
  order(state, 'pr-Tang', 'no', 1, true);
  order(state, 'rank', 'yes', 1, false, member);
  assert.deepEqual(summary(state), { episode:35, holdings:2, shares:6, lastEpisode:null, profit:null });
  assert.deepEqual(summary(state, member), { episode:35, holdings:1, shares:1, lastEpisode:null, profit:null });
});

test('profit includes early sales and excludes grants, new trades and other wallets', () => {
  const state = freshExchange();
  grant(state, reader, true, 1);
  grant(state, member, false, 1);
  order(state, 'cities', 'yes', 1);
  grant(state, reader, true, 2);
  order(state, 'cities', 'yes', 1, true);
  settle(state, 0);
  order(state, 'cities', 'no', 3);
  assert.deepEqual(summary(state), { episode:36, holdings:1, shares:3, lastEpisode:35, profit:-1 });
  assert.equal(summary(state, member).profit, null);
  settle(state, 1);
  const secondNet = state.wallets[reader].cash - (1000 + 250 + 50 - 1);
  assert.deepEqual(summary(state), { episode:37, holdings:0, shares:0, lastEpisode:36, profit:secondNet });
  settle(state, 2);
  assert.equal(summary(state).profit, null);
});

test('settlement, completion and a new replay use only the latest settled target', () => {
  const state = freshExchange();
  grant(state, reader, false, 1);
  order(state, 'cities', 'yes', 1);
  settle(state, 0);
  assert.equal(summary(state).profit, 48);
  while (state.round < frames.length - 2) settle(state, state.round);
  const before = state.wallets[reader].cash;
  order(state, 'rank', 'no', 2);
  settle(state, state.round);
  assert.deepEqual(summary(state), {
    episode:null, holdings:0, shares:0, lastEpisode:frames.at(-1).episode, profit:state.wallets[reader].cash - before,
  });
  reopen(state);
  assert.deepEqual(summary(state), tradingSummary(null, reader));
  order(state, 'cities', 'no', 1);
  settle(state, 0);
  assert.equal(summary(state).profit, -52);
});

test('legacy receipts distinguish breaking even from missing results', () => {
  const state = freshExchange();
  const wallet = grant(state, reader, false, 1);
  settle(state, 0);
  assert.equal(summary(state).profit, null);
  wallet.activity.unshift(
    { label:'City Count · Yes · Episode 35 payout', amount:100 },
    { label:'Bought 1 Yes · City Count · Episode 35', amount:-100 },
  );
  assert.equal(summary(state).profit, 0);
});

test('corrupt storage and missing account data do not invent a result', () => {
  const unknown = { episode:null, holdings:null, shares:null, lastEpisode:null, profit:null };
  for (const raw of ['{', 'null', '{}', '{"round":-1}', '{"round":999}']) {
    assert.deepEqual(tradingSummary(raw, reader), unknown);
  }
  const state = freshExchange();
  const wallet = grant(state, reader, false, 1);
  settle(state, 0);
  wallet.activity = [null];
  wallet.positions[markets(1)[0].id] = { yes:-1, no:2 };
  assert.deepEqual(summary(state), { ...unknown, episode:36, lastEpisode:35 });
  assert.deepEqual(summary(state, null), { ...unknown, episode:36, lastEpisode:35 });
});
