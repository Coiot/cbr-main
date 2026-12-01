import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshExchange, frames, markets, grant, quote, trade, settle, redemption, portfolioValue, simulate, reopen } from '../../src/.vuepress/theme/components/market/exchange.mjs';

test('allowances belong to accounts and bonuses are idempotent across membership changes', () => {
  const state=freshExchange(), reader=grant(state,'one',false,100);
  assert.equal(reader.cash,1000);
  grant(state,'one',true,100);grant(state,'one',true,100);
  assert.equal(reader.cash,1250);
  grant(state,'one',false,101);grant(state,'one',true,102);grant(state,'one',true,102);
  assert.equal(reader.cash,1300);
  assert.equal(grant(state,'two',false,102).cash,1000);
});

test('shared quotes, affordability, ownership, round closure and payouts',()=>{
  const s=freshExchange(), a=grant(s,'a',false,100),b=grant(s,'b',false,100);
  const market=markets(0)[0], initial=quote(s,market,'yes',2);
  trade(s,'a',market,'yes',2,false,initial);
  assert.ok(quote(s,market,'yes',2)>initial);
  assert.throws(()=>trade(s,'b',market,'yes',2,false,initial),/price changed/);
  assert.throws(()=>trade(s,'b',market,'yes',2,true,quote(s,market,'yes',2,true)),/own/);
  assert.throws(()=>trade(s,'b',market,'no',100,false,quote(s,market,'no',100)),/credits/);
  const paid=quote(s,market,'no',1);
  trade(s,'b',market,'no',1,false,paid);
  const sale=quote(s,market,'yes',1,true);
  trade(s,'a',market,'yes',1,true,sale);
  const prev=a.cash;
  settle(s,0);
  assert.equal(a.cash,prev+100);assert.equal(b.cash,1000-paid);
  assert.deepEqual(a.positions,{});assert.throws(()=>settle(s,0));
  assert.throws(()=>trade(s,'a',market,'yes',1,false,50));
  assert.throws(()=>quote(s,market,'no',NaN));
  for(let round=1;round<frames.length-1;round++)settle(s,round);
  assert.deepEqual(markets(s.round),[]);assert.throws(()=>settle(s,s.round));
});

test('rank shares redeem complementary credits from official rankings independently of game score', () => {
  const state = freshExchange();
  const wallet = grant(state, 'reader', false, 10);
  const stock = markets(0).find(m => m.key === 'pr-Pakistan');
  assert.equal(frames[0].pakistanRank, 4);
  assert.equal(frames[0].officialRanks.Pakistan, 3);
  assert.equal(redemption(stock, frames[0]), 80);
  assert.equal(redemption(stock, frames[1]), 70);
  assert.ok(quote(state,stock,'yes',1) > 80);
  for (const side of ['yes','no']) trade(state,'reader',stock,side,1,false,quote(state,stock,side,1));
  const cash=wallet.cash;
  assert.equal(portfolioValue(state,wallet,[stock]),cash+100);
  settle(state,0);
  assert.equal(wallet.cash,cash+100);
  assert.ok(!markets(4).some(m=>m.stock || m.key==='podium' || m.key==='crown'));
});

test('simulated desks move shared quotes, respect closed rounds, and carry player cash into a replay', () => {
  const state=freshExchange(), player=grant(state,'reader',false,1);
  const original=quote(state,markets(0)[0],'yes',1);
  simulate(state,0,()=>0);
  assert.equal(state.tape.length,3);
  assert.ok(quote(state,markets(0)[0],'yes',1)>original);
  assert.equal(player.cash,1000);
  for(let round=0;round<frames.length-1;round++) {
    for(const market of markets(round)){
      assert.ok(market.civs.every(Boolean));
      assert.ok(Number.isFinite(redemption(market,frames[round+1])));
    }
    settle(state,round);
  }
  const closed=JSON.stringify(state);
  simulate(state,0);
  assert.equal(JSON.stringify(state),closed);
  reopen(state);
  assert.equal(state.round,0);
  assert.deepEqual(state.tape,[]);
  assert.equal(grant(state,'reader',false,1).cash,1000);
  assert.throws(()=>reopen(state));
});
