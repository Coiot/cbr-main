import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freshExchange, frames, markets, grant, quote, trade, settle, redemption, portfolioValue, simulate, reopen, sideName, rankPayout, activityText, availableCredits, walletId, startingCredits } from '../../src/.vuepress/theme/components/market/exchange.mjs';
import { parseDraftResolution, parseDraftSetup } from '../../src/.vuepress/theme/components/market/draftSetup.mjs';
import { acceptPick, readerWindow } from '../exchange-lab.mjs';
import { walletHistory, episodeImpact } from '../../src/.vuepress/theme/components/market/tradingHistory.mjs';
import { orderPreview } from '../../src/.vuepress/theme/components/market/orderPreview.mjs';

test('the reader shows only spendable credits for the current wallet without granting or starting a replay', () => {
  const state = freshExchange(), demo = walletId(null, 'reader'), user = walletId({ id:'a' }, 'reader');
  assert.equal(availableCredits(state, null), null);
  assert.equal(availableCredits(state, demo), startingCredits);
  assert.deepEqual(state, freshExchange());
  const reader = grant(state, demo, false, 1);
  const supporter = grant(state, user, true, 1);
  const market = markets(0)[0];
  trade(state, demo, market, 'yes', 1, false, quote(state, market, 'yes', 1));
  const snapshot = structuredClone(state);
  assert.ok(reader.cash < startingCredits);
  assert.equal(availableCredits(state, demo), reader.cash);
  assert.equal(availableCredits(state, walletId({ id:'a' }, 'supporter')), supporter.cash);
  assert.equal(availableCredits(state, walletId({ id:'b' }, 'reader')), startingCredits);
  assert.deepEqual(state, snapshot);
  reader.cash = 0;
  assert.equal(availableCredits(state, demo), 0);
  assert.equal(availableCredits({}, demo), null);
});

function seasonSix() {
  const opening = { episode:'2', releasedAt:'2026-12-16T00:00:00Z', setup:'questions' };
  const next = { episode:'3', scheduledAt:'2026-12-23T00:00:00Z', resolution:'answers' };
  const schedule = { season:6, status:'draft', episodes:[opening, next] };
  const question = 'Will Ironford change hands?';
  const rules = { yes:'Confirmed capture.', no:'Confirmed hold.', void:'No evidence.' };
  const evidence = (episode,scene) => [{ kind:'episode_scene', scene, quote:'Example scene',
    url:'https://civbattleroyale.tv/albums/s6/Episode' + episode + '/#scene-' + scene }];
  const questions = {
    version:1, kind:'cbrx_market_setup', status:'draft', season:6, opening_episode:'2',
    window:'next_episode_same_season', review:{ status:'reviewed' }, approval:{ sha256:'b'.repeat(64) },
    markets:[{ question_number:4, question, rules, evidence:evidence(2,5) }],
  };
  const answers = {
    version:3, status:'draft', approved:true, season:6, episode:'3', previous_episode:'2',
    source_sha256:questions.approval.sha256, resolutions:[{ id:1, question, ...rules, outcome:'No',
      reason:'The city held.', evidence:evidence(3,6) }],
  };
  const files = { questions, answers };
  const reads = [];
  const at = time => readerWindow(schedule, name => { reads.push(name); return JSON.stringify(files[name]); }, Date.parse(time));
  return { next, files, schedule, reads, at };
}

test('free picks start at release, lock at UTC midnight, and stay sealed during a publication delay', () => {
  const { next, reads, at } = seasonSix();
  assert.equal(at('2026-12-15T23:59:59Z').current, null);
  assert.deepEqual(reads, []);
  const { current } = at('2026-12-16T00:00:00Z');
  const pick = { key:current.key, number:4, side:'Yes' };
  assert.ok(acceptPick(current,pick));
  assert.ok(!acceptPick(current,{ ...pick, key:'another approval' }));
  assert.ok(!acceptPick(current,{ ...pick, number:1 }));
  assert.ok(!acceptPick(current,{ ...pick, side:'Void' }));
  const last = at('2026-12-22T23:59:59.999Z');
  assert.equal(last.refreshIn,1);
  assert.ok(acceptPick(last.current,pick));
  assert.equal(at(next.scheduledAt).current.open,false);
  assert.equal(at('2026-12-24T10:00:00Z').previous,null);
  next.releasedAt = '2026-12-24T12:00:00Z';
  const waiting = at('2026-12-24T11:59:59Z');
  assert.equal(waiting.refreshIn,1000);
  assert.ok(!acceptPick(waiting.current,pick));
  assert.equal(waiting.current.results,null);
  assert.ok(!reads.includes('answers'));
  const released = at(next.releasedAt);
  assert.equal(released.current,null);
  assert.ok(!acceptPick(released.previous,pick));
  assert.equal(released.previous.results[0].outcome,'No');
  assert.equal(released.previous.results[0].citations[0].label,'Episode 3, scene 6');
});

test('released answers require the exact reviewed approval and the next slate is independent', () => {
  const { next, files, schedule, at } = seasonSix();
  next.releasedAt = next.scheduledAt;
  files.questions.review.status = 'pending';
  assert.equal(at(next.releasedAt).previous,null);
  files.questions.review.status = 'reviewed';
  const resolution = next.resolution;
  delete next.resolution;
  assert.equal(at(next.releasedAt).previous.results,null);
  next.resolution = resolution;
  const previous = at(next.releasedAt).previous;
  files.answers.source_sha256 = 'c'.repeat(64);
  assert.throws(() => at(next.releasedAt), /reviewed approval/);
  files.answers.source_sha256 = files.questions.approval.sha256;
  next.setup = 'newSlate';
  files.newSlate = structuredClone(files.questions);
  files.newSlate.opening_episode = '3';
  files.newSlate.approval.sha256 = 'd'.repeat(64);
  files.newSlate.markets[0].evidence[0].url = 'https://civbattleroyale.tv/albums/s6/Episode3/#scene-5';
  schedule.episodes.push({ episode:'4', scheduledAt:'2026-12-30T00:00:00Z' });
  assert.equal(at('2026-12-22T23:59:59Z').current.key,previous.key);
  const both = at(next.releasedAt);
  assert.deepEqual(both.previous,previous);
  assert.equal(both.current.target,'4');
  assert.equal(both.current.results,null);
  assert.ok(both.current.open);
  assert.ok(!acceptPick(both.current,{ key:previous.key, number:4, side:'No' }));
  assert.deepEqual(both.history,[]);
});

test('Episode 4 releases its own results and opens Episode 5 without replacing Episode 3 history', () => {
  const { next, files, schedule, reads, at } = seasonSix();
  next.releasedAt = next.scheduledAt;
  const first = at(next.releasedAt).previous;
  for (const episode of [3,4]) {
    const entry = schedule.episodes.at(-1);
    entry.setup = 'questions' + episode;
    const setup = files[entry.setup] = structuredClone(files.questions);
    setup.opening_episode = String(episode);
    setup.approval.sha256 = String(episode).repeat(64);
    setup.markets[0].evidence[0].url = 'https://civbattleroyale.tv/albums/s6/Episode'+episode+'/#scene-5';
    schedule.episodes.push({ episode:String(episode+1), scheduledAt:episode===3 ? '2026-12-30T00:00:00Z' : '2027-01-06T00:00:00Z' });
  }
  const fourth = schedule.episodes[2];
  fourth.resolution = 'answers4';
  fourth.releasedAt = fourth.scheduledAt;
  files.answers4 = { ...files.answers, previous_episode:'3', episode:'4',
    source_sha256:files.questions3.approval.sha256,
    resolutions:[{ ...files.answers.resolutions[0], outcome:'Void', reason:'Unclear.', evidence:[] }] };
  const before = at('2026-12-29T23:59:59Z');
  assert.deepEqual(before.previous,first);
  assert.deepEqual(before.history,[]);
  assert.ok(!reads.includes('answers4') && !reads.includes('questions4'));
  const released = at(fourth.releasedAt);
  assert.deepEqual(released.history,[first]);
  assert.equal(released.previous.target,'4');
  assert.equal(released.previous.results[0].outcome,'Void');
  assert.equal(released.current.target,'5');
  assert.ok(released.current.open);
  assert.ok(!acceptPick(released.current,{ key:first.key, number:4, side:'Yes' }));
  delete fourth.resolution;
  const pending = at(fourth.releasedAt);
  assert.equal(pending.previous.results,null);
  assert.deepEqual(pending.history,[first]);
});

test('market setup preview preserves approved wording and accepts only draft handoffs', () => {
  const question = 'Will Ka’tuuli fall before  Tlingit?';
  const rules = { yes: 'Scene confirms Ka’tuuli fell first.\nA revival does not reset it.',
    no: 'Scene confirms Tlingit fell first.', void: 'The order is unclear.' };
  const setup = {
    version: 1, kind: 'cbrx_market_setup', status: 'draft', season: 5, opening_episode: '41',
    window: 'next_episode_same_season', review: { status: 'reviewed' }, approval: { sha256: 'a'.repeat(64) },
    markets: [{ question_number: 5, question, rules, evidence: [{
      kind: 'episode_scene', scene: 62, url: 'https://civbattleroyale.tv/albums/s5/Episode41/#scene-62',
    }] }],
  };
  const preview = parseDraftSetup(JSON.stringify(setup));
  assert.equal(preview.review, 'reviewed');
  assert.equal(preview.markets[0].question, question);
  assert.deepEqual(preview.markets[0].rules, rules);
  const resolution = {
    version: 3, status: 'draft', approved: true, season: 5, episode: '42', previous_episode: '41',
    source_sha256: setup.approval.sha256, resolutions: [{
      id: 1, question, ...rules, outcome: 'Yes', reason: 'The episode confirmed the order.',
      evidence: [{ kind: 'episode_scene', scene: 43, quote: 'The city fell.',
        url: 'https://civbattleroyale.tv/albums/s5/Episode42/#scene-43' }],
    }],
  };
  const attached = parseDraftResolution(JSON.stringify(resolution), preview);
  assert.equal(attached.results[0].outcome, 'Yes');
  assert.equal(attached.results[0].citations[0].label, 'Episode 42, scene 43');
  assert.throws(() => parseDraftResolution(JSON.stringify(resolution), { ...preview, review: 'pending' }), /reviewed/);
  for (const change of [{ source_sha256: 'b'.repeat(64) }, { season: 6, episode: '1' },
    { episode: '43' }, { approved: false }, { status: 'settled' }]) {
    assert.throws(() => parseDraftResolution(JSON.stringify({ ...resolution, ...change }), preview),
      /next-episode resolution draft/);
  }
  const row = resolution.resolutions[0];
  assert.throws(() => parseDraftResolution(JSON.stringify({
    ...resolution, resolutions: [{ ...row, no: 'Different rule' }],
  }), preview), /approved question and rules/);
  assert.throws(() => parseDraftResolution(JSON.stringify({
    ...resolution, resolutions: [{ ...row, evidence: [{ ...row.evidence[0],
      url: 'https://civbattleroyale.tv/albums/s5/Episode41/#scene-43' }] }],
  }), preview), /invalid outcome citation/);
  const missing = { ...row, outcome: 'Void', evidence: [], reason: 'No endpoint observation is available.' };
  assert.equal(parseDraftResolution(JSON.stringify({ ...resolution, resolutions: [missing] }), preview)
    .results[0].outcome, 'Void');
  assert.throws(() => parseDraftSetup(JSON.stringify({ ...setup, status: 'open' })), /draft market setup/);
  assert.throws(() => parseDraftSetup(JSON.stringify({ ...setup, markets: [...setup.markets, ...setup.markets] })),
    /matching opening scene/);
  setup.markets[0].evidence[0].url = 'https://civbattleroyale.tv/albums/s5/Episode42/#scene-62';
  assert.throws(() => parseDraftSetup(JSON.stringify(setup)), /matching opening scene/);
});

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

test('reader labels and payout examples match the two rank shares and existing replay history', () => {
  const ranking = markets(0).find(m => m.stock);
  const prediction = markets(0).find(m => !m.stock);
  assert.deepEqual(['yes','no'].map(side => sideName(ranking, side)), ['High rank', 'Low rank']);
  assert.deepEqual(['yes','no'].map(side => sideName(prediction, side)), ['Yes', 'No']);
  for (const [rank, high, low] of [[1,100,0], [3,80,20], [6,50,50], [11,0,100], [15,0,100]]) {
    assert.equal(rankPayout(rank, 'yes'), high);
    assert.equal(rankPayout(rank, 'no'), low);
  }
  assert.equal(activityText('Bought 2 Back · Pakistan Stock · T645'), 'Bought 2 High rank · Pakistan ranking · T645');
  assert.equal(activityText('Fade'), 'Low rank');
  assert.equal(activityText('Sold 1 No · City Count'), 'Sold 1 No · City Count');
});

test('the buy preview uses the executable total for each side and quantity without changing the wallet', () => {
  for (const side of ['yes','no']) {
    const state = freshExchange(), wallet = grant(state,'reader',false,0);
    const cities = markets(0)[0];
    const before = structuredClone(state);
    const order = orderPreview(state,wallet,cities,side,3,false);
    assert.deepEqual(state,before);
    assert.equal(order.charge,160);
    assert.notEqual(order.charge,3 * quote(state,cities,side,1));
    assert.equal(order.balance,840);
    assert.deepEqual(order.best,{payout:300,net:140});
    assert.deepEqual(order.worst,{payout:0,net:-160});
    assert.deepEqual(order.ranks,[]);
    trade(state,'reader',cities,side,3,false,order.charge);
    assert.equal(wallet.cash,order.balance);
    settle(state,0);
    assert.equal(wallet.cash - 1000,side === 'yes' ? order.best.net : order.worst.net);
    for (const invalid of [0,1.5,101]) assert.throws(() => orderPreview(state,wallet,cities,side,invalid,false),/whole shares/);
  }
});

test('rank previews show total payout and net for both sides at every rank, including the actual finish', () => {
  const market = markets(0).find(m => m.key === 'pr-Pakistan');
  for (const side of ['yes','no']) {
    const state = freshExchange(), wallet = grant(state,'reader',false,0);
    const order = orderPreview(state,wallet,market,side,2,false);
    assert.equal(order.ranks.length,11);
    assert.deepEqual(order.ranks[side === 'yes' ? 0 : 10],order.best);
    assert.deepEqual(order.ranks[side === 'yes' ? 10 : 0],order.worst);
    order.ranks.forEach(({payout,net},i) => {
      assert.equal(payout,2 * rankPayout(i+1,side));
      assert.equal(net,payout-order.charge);
    });
    trade(state,'reader',market,side,2,false,order.charge);
    settle(state,0);
    assert.equal(wallet.cash - 1000,order.ranks[3].net);
  }
});

test('partial sales use remaining average cost and allocate every credit exactly once', () => {
  const state = freshExchange(), wallet = grant(state,'reader',false,0);
  const market = markets(0)[0];
  const preview = qty => orderPreview(state,wallet,market,'yes',qty,true);
  trade(state,'reader',market,'yes',3,false,160);
  assert.deepEqual(preview(3),{charge:-159,balance:999,cost:160,net:-1});
  const first = preview(1);
  assert.deepEqual(first,{charge:-55,balance:895,cost:53,net:2});
  trade(state,'reader',market,'yes',1,true,first.charge);
  assert.equal(wallet.cash,first.balance);
  const rest = preview(2);
  assert.equal(rest.cost,107);
  assert.equal(rest.net,-3);
  trade(state,'reader',market,'yes',2,true,rest.charge);
  settle(state,0);
  assert.equal(wallet.cash - 1000,first.net+rest.net);
  assert.equal(episodeImpact(walletHistory(state,wallet),0,0).net,first.net+rest.net);
});

test('selling keeps the two sides, bonuses, and previous replays separate, with a fallback for missing cost', () => {
  const state = freshExchange(), wallet = grant(state,'reader',true,0);
  const market = markets(0)[0];
  const buy = side => {
    const price = quote(state,market,side,1);
    trade(state,'reader',market,side,1,false,price);
    return price;
  };
  buy('yes');
  for (let round=0; round<frames.length-1; round++) settle(state,round);
  reopen(state);
  const first = buy('yes');
  grant(state,'reader',true,1);
  const second = buy('yes');
  const other = buy('no');
  assert.equal(orderPreview(state,wallet,market,'yes',1,true).cost,Math.round((first+second)/2));
  assert.equal(orderPreview(state,wallet,market,'no',1,true).cost,other);
  const legacy = { ...wallet, activity:wallet.activity.filter(e => e.replay === 1).map(({label,amount}) => ({label,amount})) };
  assert.equal(orderPreview({ ...state, replay:0 },legacy,market,'yes',2,true).cost,first+second);
  const unknown = orderPreview(state,{ ...wallet,activity:[] },market,'yes',1,true);
  assert.equal(unknown.cost,null);
  assert.equal(unknown.net,null);
});

test('personal payouts include partial sales, zero payouts and both rank sides at their actual cost', () => {
  const state = freshExchange(), wallet = grant(state, 'reader', false, 1);
  const order = (key, side, qty, sell = false) => {
    const market = markets(0).find(m => m.key === key);
    trade(state,'reader',market,side,qty,sell,quote(state,market,side,qty,sell));
  };
  order('pr-Pakistan','yes',2);
  order('cities','yes',3);
  order('rank','no',2);
  order('production','yes',1);
  order('cities','yes',1,true);
  const both = grant(state,'other',false,1);
  const stock = markets(0).find(m => m.key === 'pr-Pakistan');
  for (const side of ['yes','no']) trade(state,'other',stock,side,1,false,quote(state,stock,side,1));
  settle(state,0);
  const history = walletHistory(state,wallet);
  assert.equal(history.length,2);
  assert.equal(history[0].entries.length,9);
  const { purchase, sale, payout, net, rows, balance } = episodeImpact(history,0,0);
  assert.deepEqual([purchase,sale,payout,net],[-480,55,540,115]);
  assert.deepEqual(balance,{ before:1000, after:1115 });
  assert.equal(history[0].after,wallet.cash);
  assert.equal(rows.reduce((n,row) => n + row.net,0),net);
  assert.equal(rows.find(row => row.market.key === 'production').net,-52);
  assert.equal(rows.find(row => row.market.key === 'cities').yes,2);
  const [rank] = episodeImpact(walletHistory(state,both),0,0).rows;
  assert.deepEqual([rank.yes,rank.no,rank.payout],[1,1,100]);
});

test('selling out before the reveal counts and supporter credits stay separate from trades', () => {
  const state = freshExchange(), wallet = grant(state,'reader',true,40);
  const market = markets(0)[0];
  trade(state,'reader',market,'yes',1,false,quote(state,market,'yes',1));
  grant(state,'reader',true,41);
  trade(state,'reader',market,'yes',1,true,quote(state,market,'yes',1,true));
  settle(state,0);
  const history = walletHistory(state,wallet);
  assert.deepEqual(history.map(g => g.net),[51,50,-52,250,1000]);
  const result = episodeImpact(history,0,0);
  assert.equal(result.net,-1);
  assert.equal(result.payout,0);
  assert.equal(result.balance,null);
  assert.equal(result.rows[0].yes,0);
  assert.equal(result.rows[0].no,0);
  assert.equal(history.reduce((n,g) => n+g.net,0),wallet.cash);
});

test('an earlier replay with the same episode stays in credit history without affecting the new results', () => {
  const state = freshExchange(), wallet = grant(state,'reader',false,1);
  const market = markets(0)[0];
  trade(state,'reader',market,'yes',1,false,quote(state,market,'yes',1));
  for (let r=0; r<frames.length-1; r++) settle(state,r);
  reopen(state);
  trade(state,'reader',market,'no',1,false,quote(state,market,'no',1));
  settle(state,0);
  const groups = walletHistory(state,wallet);
  assert.deepEqual(groups.map(g => g.net),[-52,48,1000]);
  assert.equal(episodeImpact(groups,state.replay,0).net,-52);
  assert.deepEqual(episodeImpact(groups,state.replay,0).balance,{ before:1048, after:996 });
  assert.equal(episodeImpact(groups,state.replay,1).rows.length,0);
  const legacy = { ...wallet, activity: wallet.activity.map(({label,amount}) => ({label,amount})) };
  assert.deepEqual(walletHistory({round:1},legacy).map(g => g.net),[-52,48,1000]);
});

test('older rankings, sales and payouts can be read without rewriting the original wallet', () => {
  const wallet = { cash:1039, activity:[
    { label:'Pakistan Stock settled at 70 · T645', amount:70 },
    { label:'City Count · Yes · Episode 35 payout', amount:100 },
    { label:'Sold 1 Yes · City Count · Episode 35', amount:55 },
    { label:'Bought 2 Yes · City Count · Episode 35', amount:-105 },
    { label:'Bought 1 Back · Pakistan Stock · T645', amount:-81 },
    { label:'Starting allowance', amount:1000 },
  ] };
  const original = structuredClone(wallet);
  const impact = episodeImpact(walletHistory({round:1}, wallet),0,0);
  assert.equal(impact.net,39);
  assert.deepEqual(impact.rows.map(r => [r.market.label,r.yes,r.net]),[['City Count',1,50],['Pakistan ranking',1,-11]]);
  assert.deepEqual(wallet,original);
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
