import assert from 'node:assert/strict';
import { test } from 'node:test';
import { frames, freshExchange, grant, markets, quote, reopen, settle, trade, walletId } from '../../src/.vuepress/theme/components/market/exchange.mjs';
import { replayPick, replayResults, replaySummary, setReplayPick } from '../../src/.vuepress/theme/components/market/replayPicks.mjs';
import { tradingSummary } from '../../src/.vuepress/theme/components/market/tradingSummary.mjs';

const reader = walletId(null, 'reader'), other = walletId({id:'other'});
const summary = (state, account = reader) => tradingSummary(JSON.stringify(state), account, true);

test('the weekly feature and Markets use the same free answer before a wallet exists', () => {
  const state = freshExchange();
  const { featured } = tradingSummary(null, reader, true);
  const market = markets(0).find(m => m.id === featured.id);
  assert.equal(featured.question,market.title);
  assert.equal(featured.pick,null);
  setReplayPick(state,reader,featured.id,featured.replay,'Yes');
  assert.equal(replayPick(state,reader,market),'Yes');
  assert.equal(summary(state).featured.pick,'Yes');
  assert.equal(summary(state).picks,1);
  assert.equal(summary(state,other).picks,0);
  setReplayPick(state,reader,featured.id,featured.replay,'No');
  assert.equal(summary(state).featured.pick,'No');
  setReplayPick(state,reader,featured.id,featured.replay,null);
  assert.equal(summary(state).featured.pick,null);
  assert.equal(summary(state).picks,0);
  assert.deepEqual(state.wallets,{});
  assert.deepEqual(state.pools,{});
});

test('trades and free answers settle against the same question with independent accounting', () => {
  const state = freshExchange();
  grant(state,reader,false,1);
  const market = markets(0)[0];
  const winner = market.wins(frames[1]) ? 'Yes' : 'No';
  const paid = quote(state,market,winner.toLowerCase(),1);
  trade(state,reader,market,winner.toLowerCase(),1,false,paid);
  const wallet = structuredClone(state.wallets[reader]), pools = structuredClone(state.pools);
  setReplayPick(state,reader,market.id,0,winner === 'Yes' ? 'No' : 'Yes');
  setReplayPick(state,other,market.id,0,winner);
  assert.deepEqual(replayResults(state,reader,0),[]);
  assert.deepEqual(state.wallets[reader],wallet);
  assert.deepEqual(state.pools,pools);
  settle(state,0);
  const result = summary(state);
  assert.equal(result.profit,100-paid);
  assert.equal(result.picksPlayed,1);
  assert.equal(result.picksCorrect,0);
  assert.equal(result.featured.pick,null);
  assert.equal(replayResults(state,reader,0)[0].outcome,winner);
  assert.equal(summary(state,other).picksCorrect,1);
  assert.equal(summary(state,other).profit,null);
});

test('no free picks on stock, invalid, stale or future orders, even after restart', () => {
  const state = freshExchange();
  const m = markets(0)[0];
  const answer = (id = m.id, side = 'Yes', account = reader) => setReplayPick(state,account,id,0,side);
  assert.throws(() => answer(markets(0).find(m => m.stock).id));
  assert.throws(() => answer('unknown'));
  assert.throws(() => answer(markets(1)[0].id));
  assert.throws(() => answer(m.id,'Void'));
  assert.throws(() => answer(m.id,'Yes',null));
  assert.deepEqual(state,freshExchange());
  answer();
  settle(state,0);
  assert.throws(() => answer());
  for (let i = 1; i < frames.length-1; i++) {
    assert.ok(replaySummary(state,reader).featured);
    settle(state,i);
  }
  assert.equal(replaySummary(state,reader).featured,null);
  assert.equal(replayResults(state,reader,0).length,1);
  reopen(state);
  assert.equal(summary(state).picks,0);
  assert.throws(() => answer());
  assert.equal(summary(state).featured.replay,1);
  setReplayPick(state,reader,m.id,1,'No');
  assert.equal(summary(state).featured.pick,'No');
});
