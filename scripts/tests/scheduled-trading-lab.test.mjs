import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { memoryAccounts } from './exchange-account-fixture.mjs';
import { exchangeLab } from '../exchange-lab.mjs';
import { orderPreview } from '../../src/.vuepress/theme/components/market/orderPreview.mjs';
import { scheduledQuote } from '../../src/shared/scheduledTrading.mjs';

const first = randomUUID(), second = randomUUID();
const open = '2099-01-01T09:00:00Z', released = '2024-01-08T09:00:00Z';
const cite = (season, episode) => [{
  kind:'episode_scene', scene:6, quote:'A scene',
  url:`https://civbattleroyale.tv/albums/s${season}/Episode${episode}/#scene-6`,
}];

// Exercise the real middleware and its file boundary without a running server.
function lab(t, accounts) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cbr-exchange-'));
  t.after(() => fs.rmSync(directory, { recursive:true, force:true }));
  const save = (name, value) => fs.writeFileSync(path.join(directory, name), JSON.stringify(value));
  const rules = { yes:'Taken', no:'Held', void:'Unclear' };
  function stage({ season = 6, deadline = open, release, outcomes, next = false } = {}) {
    const setup = episode => ({
      kind:'cbrx_market_setup', version:1, status:'draft', window:'next_episode_same_season',
      season, opening_episode:episode, review:{ status:'reviewed' }, approval:{ sha256:episode.repeat(64) },
      markets:[4,1].map(number => ({ question_number:number, question:'Will city ' + number + ' fall?',
        rules, evidence: cite(season, episode) })),
    });
    const opening = setup('2');
    save('open.json', opening);
    const episodes = [{ episode:'2', releasedAt:'2024-01-01T09:00:00Z', setup:'open.json' },
      { episode:'3', scheduledAt:deadline, releasedAt:release }];
    if (outcomes) {
      episodes[1].resolution = 'results.json';
      save('results.json', {
        version:3, status:'draft', approved:true, season, episode:'3', previous_episode:'2',
        source_sha256:opening.approval.sha256,
        resolutions:opening.markets.map((market, i) => ({
          id:i+1, question:market.question, ...rules, reason:'Episode evidence', outcome:outcomes[i], evidence:cite(season, '3'),
        })),
      });
    }
    if (next) {
      episodes[1].setup = 'next.json';
      save('next.json', setup('3'));
      episodes.push({ episode:'4', scheduledAt:open });
    }
    save('schedule.json', { season, status:'draft', episodes });
  }
  stage();
  let handle;
  exchangeLab(directory,undefined,undefined,accounts).configureServer({
    middlewares:{ use(fn) { handle = fn; } }, config:{ logger:{ warn() {} } },
  });
  async function request(body, reader = first, code = 200, authorization = accounts && 'Bearer '+reader) {
    const req = Object.assign(Readable.from(body ? [JSON.stringify(body)] : []), {
      method:body ? 'POST' : 'GET', url:'/labs/prediction-market/reader.json', socket:{ remoteAddress:'127.0.0.1' },
      headers:{ host:'localhost:8172', 'x-exchange-reader':reader, authorization },
    });
    let result;
    await handle(req, {
      setHeader() {}, writeHead(status) { assert.equal(status, code); return this; },
      end(json) { if (json) result = JSON.parse(json); },
    }, () => assert.fail('Expected a reader response'));
    return result;
  }
  return { directory, stage, request };
}

function order(slate, side = 'Yes', qty = 4, sell = false, index = 0) {
  const { trade, number } = slate.current.markets[index];
  return { action:'trade', key:slate.current.key, number, id:randomUUID(), side, qty, sell,
    expected:scheduledQuote(trade, side, qty, sell) };
}

test('one-sided demand never makes buys free through floating point rounding', () => {
  assert.equal(scheduledQuote({ pool:{ yes:500, no:0 } }, 'No', 1), 1);
});

test('a broken credit store leaves free picks available without overwriting the ledger', async t => {
  const { request, directory } = lab(t);
  const buy = order(await request());
  const filled = await request(buy);
  const file = path.join(directory, 'trading', 'season-6.json');
  fs.writeFileSync(file, '{');
  const picked = await request({ key:buy.key, number:buy.number, side:'No' });
  assert.equal(picked.tradingUnavailable, true);
  assert.equal(picked.trading, undefined);
  assert.equal(picked.current.markets[0].trade, undefined);
  const declined = await request(order(filled), first, 409);
  assert.deepEqual(declined.current.picks, { 4:'No' });
  assert.equal(fs.readFileSync(file, 'utf8'), '{');
});

test('same question, independent free pick and confirmed credit trade, retry-safe after a price move', async t => {
  const { request, directory } = lab(t);
  const slate = await request();
  const buy = order(slate);
  const pick = { key:buy.key, number:buy.number, side:'No' };
  assert.deepEqual((await request(pick)).trading, { startingCredits:1000, cash:1000, net:0, activity:[] });
  assert.equal(fs.existsSync(path.join(directory, 'trading')), false);
  const filled = await request(buy);
  assert.deepEqual(filled.current.picks, { 4:'No' });
  assert.equal(filled.trading.cash, 1000 - buy.expected);
  assert.equal(filled.trading.receipt.id, buy.id);
  assert.equal(filled.trading.receipt.amount, -buy.expected);
  assert.deepEqual(filled.current.markets[0].trade.held, { yes:4, no:0 });
  const stale = await request(order(slate), second, 409);
  assert.match(stale.trading.error, /price changed/);
  assert.deepEqual(stale.current.markets[0].trade.pool, { yes:4, no:0 });
  assert.equal(stale.current.markets[0].trade.traded, false);
  assert.equal(stale.trading.cash, 1000);
  assert.deepEqual(stale.trading.activity, []);
  assert.deepEqual(stale.current.picks, {});
  await request(order(stale), second);
  const retry = await request(buy);
  assert.deepEqual(retry.trading, filled.trading);
  assert.deepEqual(retry.current.markets[0].trade.pool, { yes:8, no:0 });
  const changed = await request({ ...pick, side:'Yes' });
  assert.deepEqual(changed.trading.activity, [filled.trading.receipt]);
  assert.deepEqual(changed.current.markets[0].trade, retry.current.markets[0].trade);
  for (let i = 0; i < 2; i++) {
    const cleared = await request({ ...pick, side:null });
    assert.deepEqual(cleared.current.picks, {});
    assert.equal(cleared.trading.cash, changed.trading.cash);
    assert.deepEqual(cleared.current.markets[0].trade, changed.current.markets[0].trade);
  }
  const sold = await request(order(changed, 'Yes', 4, true));
  assert.equal(sold.current.markets[0].trade.traded, true);
  assert.equal(sold.current.markets[0].trade.cost.yes, 0);
  assert.equal(sold.trading.net, sold.trading.cash - 1000);
});

test('scheduled ticket totals, partial sales and settlement agree with the wallet', async t => {
  const { request, stage } = lab(t);
  const slate = await request();
  const preview = orderPreview(null, slate.trading, slate.current.markets[0], 'no', 3, false);
  const held = await request(order(slate, 'No', 3));
  assert.equal(preview.balance, held.trading.cash);
  assert.equal(preview.charge, -held.trading.receipt.amount);
  assert.equal(preview.best.net, 300 - preview.charge);
  assert.equal(preview.worst.net, -preview.charge);
  const sale = orderPreview(null, held.trading, held.current.markets[0], 'no', 1, true);
  const sold = await request(order(held, 'No', 1, true));
  assert.equal(sale.balance, sold.trading.cash);
  assert.equal(sale.net, sold.trading.net);
  stage({release:released, outcomes:['No','Void']});
  const result = await request();
  assert.equal(result.trading.net, sale.net + 200 - (preview.charge - sale.cost));
});

test('invalid orders never become picks or change the wallet, including duplicate IDs and races', async t => {
  const { request, stage } = lab(t);
  const slate = await request();
  const buy = order(slate);
  for (const bad of [{ id:null }, { qty:-1 }, { qty:1.5 }, { qty:101 }, { sell:'false' }, { side:'Void' },
    { key:'old' }, { number:2 }, { expected:0 }, order(slate, 'No', 100), order(slate, 'No', 1, true)]) {
    const state = await request({ ...buy, ...bad }, first, 409);
    assert.ok(state.trading.error);
    assert.equal(state.trading.cash, 1000);
    assert.deepEqual(state.trading.activity, []);
    assert.deepEqual(state.current.picks, {});
  }
  await request({ ...buy, action:'typo' }, first, 409);
  const [filled, duplicate] = await Promise.all([request(buy), request(buy)]);
  assert.deepEqual(filled.trading, duplicate.trading);
  const conflict = await request({ ...order(filled), id:buy.id }, first, 409);
  assert.match(conflict.trading.error, /already/);
  assert.deepEqual(conflict.trading.activity, [filled.trading.receipt]);
  assert.deepEqual(conflict.current.picks, {});
  stage({ season:7 });
  const fresh = await request();
  assert.equal(fresh.trading.cash, 1000);
  assert.deepEqual(fresh.trading.activity, []);
  assert.deepEqual(fresh.current.markets[0].trade.pool, { yes:0, no:0 });
});

test('locked shares wait for publication and matching results, then settle once across both sides', async t => {
  const { request, stage } = lab(t);
  const buy = order(await request());
  const yes = await request(buy);
  const both = await request(order(yes, 'No', 3));
  const another = order(both);
  const outcomes = ['Yes', 'No'];
  stage({ deadline:released, outcomes });
  const locked = await request(another, first, 409);
  assert.equal(locked.current.open, false);
  assert.equal(locked.current.results, null);
  assert.equal(locked.current.markets[0].trade.payout, null);
  assert.equal(locked.trading.cash, both.trading.cash);
  stage({ release:released, next:true });
  const waiting = await request();
  assert.equal(waiting.trading.cash, both.trading.cash);
  assert.equal(waiting.previous.markets[0].trade.payout, null);
  stage({ release:released, outcomes, next:true });
  const settled = await request();
  assert.equal(settled.previous.markets[0].trade.payout, 400);
  assert.equal(settled.trading.cash, both.trading.cash + 400);
  assert.equal(settled.trading.net, settled.trading.cash - 1000);
  assert.deepEqual(settled.trading.activity.slice(0,2).map(a => a.amount), [0,400]);
  assert.deepEqual((await request()).trading, settled.trading);
  assert.deepEqual((await request(buy)).trading.receipt, yes.trading.receipt);
  assert.equal((await request(another, first, 409)).trading.cash, settled.trading.cash);
  const newWeek = await request(order(settled, 'No'));
  assert.deepEqual(newWeek.current.markets[0].trade.held, { yes:0, no:4 });
  assert.equal(newWeek.previous.markets[0].trade.payout, 400);
});

test('Void refunds the unsold cost basis, preserves sale gains, and uses the original question number', async t => {
  const { request, stage } = lab(t);
  const yes = await request(order(await request(), 'Yes', 5));
  const both = await request(order(yes, 'No', 2));
  const partial = await request(order(both, 'Yes', 2, true));
  const { cost, net } = partial.current.markets[0].trade;
  assert.equal(cost.yes, yes.trading.receipt.amount * -1 - Math.round(-yes.trading.receipt.amount * 2/5));
  const before = await request(order(partial, 'No', 2, false, 1));
  stage({ release:released, outcomes:['Void', 'No'] });
  const settled = await request();
  const [voided, winner] = settled.previous.markets;
  assert.equal(voided.trade.payout, cost.yes + cost.no);
  assert.equal(voided.trade.net, net);
  assert.equal(winner.trade.payout, 200);
  assert.equal(settled.trading.cash, before.trading.cash + voided.trade.payout + 200);
  assert.equal(settled.trading.net, settled.trading.cash - 1000);
  assert.deepEqual(settled.trading.activity.filter(a => a.kind === 'refund').map(a => a.number), [4,4]);
  assert.deepEqual((await request()).trading, settled.trading);
});

test('Inbox handoff isolates the rehearsal even with an identical season, reader and approval', async t => {
  const { directory, request } = lab(t);
  const sample = await request();
  const rehearsalOrder = order(sample);
  await request({ key:rehearsalOrder.key, number:4, side:'Yes' });
  const rehearsal = await request(rehearsalOrder);
  const inbox = path.join(directory, 'inbox');
  fs.mkdirSync(inbox);
  for (const file of ['open.json','schedule.json'])
    fs.copyFileSync(path.join(directory,file), path.join(inbox,file));
  const fresh = await request();
  assert.notEqual(fresh.current.key, sample.current.key);
  assert.equal(fresh.trading.cash, 1000);
  assert.deepEqual(fresh.current.picks, {});
  assert.deepEqual(fresh.current.markets[0].trade.pool, { yes:0, no:0 });
  await request(rehearsalOrder,first,409);
  await request({key:rehearsalOrder.key, number:4, side:'No'}, first,409);
  await request(order(fresh,'No',2));
  fs.renameSync(inbox, path.join(directory,'saved-inbox'));
  const original = await request();
  assert.equal(original.trading.cash, rehearsal.trading.cash);
  assert.deepEqual(original.current.picks, {4:'Yes'});
  assert.deepEqual(original.current.markets[0].trade.pool, { yes:4, no:0 });
});

test('account credits and picks survive a server change and settle only once across weeks', async t => {
  const accounts = memoryAccounts();
  const { request, directory } = lab(t,accounts);
  const buy = order(await request());
  const pick = { key:buy.key, number:buy.number, side:'No' };
  await request(pick,first,401,'Bearer '+second);
  await request(pick,first,401,'Bearer expired');
  const [one,two] = await Promise.all([request(buy),request(buy)]);
  assert.equal(one.trading.cash,1000-buy.expected);
  assert.deepEqual(one.trading,two.trading);
  assert.deepEqual(one.current.picks,{});
  await request(pick);
  assert.equal(fs.existsSync(path.join(directory,'trading')),false);
  assert.equal(fs.existsSync(path.join(directory,'picks')),false);

  const next = lab(t,accounts);
  const restored = await next.request();
  assert.equal(restored.trading.cash,one.trading.cash);
  assert.deepEqual(restored.current.picks,{4:'No'});
  for (const isolated of [await next.request(null,second),await next.request(null,first,200,null)]) {
    assert.deepEqual(isolated.current.picks,{});
    assert.equal(isolated.trading.cash,1000);
    assert.equal(isolated.trading.activity.length,0);
  }
  next.stage({release:released,outcomes:['Yes','No'],next:true});
  const [a,b] = await Promise.all([next.request(),next.request()]);
  assert.deepEqual(a.trading,b.trading);
  assert.equal(a.trading.cash,one.trading.cash+400);
  assert.deepEqual(a.previous.picks,{4:'No'});
  assert.deepEqual(a.current.picks,{});
  assert.equal((await next.request()).trading.activity.length,2);
  next.stage({season:7});
  assert.equal((await next.request()).trading.cash,1000);
});
