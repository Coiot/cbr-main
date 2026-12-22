import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { memoryAccounts } from './exchange-account-fixture.mjs';
import { accountDatabase, practiceSave } from '../exchange-accounts.mjs';
import { exchangeLab } from '../exchange-lab.mjs';
import { createReaderStore } from '../../src/.vuepress/theme/components/labs/readerSession.mjs';
import { fetchSlate } from '../../src/.vuepress/theme/components/market/readerApi.mjs';
import { scheduledQuote } from '../../src/shared/scheduledTrading.mjs';
import { rankingKey } from '../../src/.vuepress/theme/components/labs/rankings.mjs';
import { seasonKey } from '../../src/.vuepress/theme/components/communitySeason/week.mjs';
import { applyAction, newPlayer, newSeason, restoreSeason, rosterFor } from '../../src/.vuepress/theme/components/communitySeason/seasonGame.mjs';
import { exchangeStoreKey, freshExchange, grant, simulate } from '../../src/.vuepress/theme/components/market/exchange.mjs';

const first = randomUUID(), second = randomUUID();
const roster = ['Bjarmia','France','Herero','Pakistan','Portugal','Tang'];
const account = '/labs/prediction-market/account.json';
const rankings = '/labs/prediction-market/rankings.json';
const headers = id => ({ Authorization:'Bearer '+id, 'X-Exchange-Reader':id });

function fixture(t, database = memoryAccounts()) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(),'exchange-reader-'));
  t.after(() => fs.rmSync(directory,{recursive:true,force:true}));
  let handle;
  exchangeLab(directory,() => new Map([[1,roster]]),path.resolve('scripts/releases/season5-markets.json'),database).configureServer({
    middlewares:{ use(fn) { handle = fn; } }, config:{ logger:{ warn() {} } },
  });
  async function send(url, options) {
    const { body, headers } = options;
    const req = Object.assign(Readable.from(body ? [body] : []),{
      url, method:body ? 'POST':'GET', socket:{remoteAddress:'127.0.0.1'},
      headers:{host:'localhost:8172','x-exchange-reader':headers['X-Exchange-Reader'],authorization:headers.Authorization},
    });
    let response, code;
    await handle(req,{
      setHeader() {}, writeHead(status) { code = status; return this; },
      end(json) { response = new Response(json,{status:code}); },
    },() => assert.fail('Unexpected public route'));
    return response;
  }
  const session = id => ({user:{id},access_token:id});
  function open(id,changed) {
    const auth = { current:session(id), async getSession() { return {data:{session:this.current}}; } };
    const store = createReaderStore({id},{auth},{send,changed});
    return {store,auth};
  }
  return {send,open,directory};
}

test('account sync rejects guest IDs, forged identities, expired sessions and cross-account queues', async t => {
  const {send,open} = fixture(t);
  assert.equal((await send(account,{headers:{'X-Exchange-Reader':first}})).status,403);
  assert.equal((await send(account,{headers:{...headers(first),Authorization:'Bearer expired'}})).status,401);
  assert.equal((await send(account,{headers:{...headers(first),Authorization:'Bearer '+second}})).status,401);
  const {auth,store} = open(first);
  const pending = store.save(rankingKey(1),JSON.stringify(roster));
  auth.current = {user:{id:second},access_token:second};
  await assert.rejects(pending,/changed/);
  auth.current = null;
  await assert.rejects(store.refresh(),/changed/);
  store.dispose();
  assert.throws(() => store.getItem(rankingKey(1)),/changed/);
  for (const id of [first,second]) assert.deepEqual(await (await send(account,{headers:headers(id)})).json(),{});
});

test('a signed recap sync uses only the reader’s settled Inbox record', async t => {
  const database = memoryAccounts(), saved = [];
  database.savePredictionRecap = async (id, record) => { saved.push({ id, record }); return record; };
  const { send, directory } = fixture(t, database);
  const endpoint = '/labs/prediction-market/recap.json';
  const sync = (id, auth = headers(id)) => send(endpoint, { headers: auth, body: '{}' });
  assert.equal((await sync(first, { 'X-Exchange-Reader': first })).status, 403);
  assert.equal((await sync(first, { ...headers(first), Authorization: 'Bearer ' + second })).status, 401);

  const sha = 'a'.repeat(64), question = 'Will the fleet arrive?', rules = { yes: 'It arrives.', no: 'It stays away.', void: 'No reading.' };
  const cite = episode => ({ kind: 'episode_scene', scene: 1, quote: 'Fleet sighted', url: `https://civbattleroyale.tv/albums/s6/Episode${episode}/#scene-1` });
  const schedule = { season: 6, status: 'draft', episodes: [
    { episode: '1', setup: 'setup.json', releasedAt: '2025-01-01T00:00:00Z' },
    { episode: '2', resolution: 'results.json', releasedAt: '2025-01-08T00:00:00Z' },
  ] };
  fs.writeFileSync(path.join(directory, 'schedule.json'), JSON.stringify(schedule));
  assert.equal((await sync(first)).status, 204);

  const inbox = path.join(directory, 'inbox');
  fs.mkdirSync(inbox);
  const write = (filename, data) => fs.writeFileSync(path.join(inbox, filename), JSON.stringify(data));
  write('schedule.json', schedule);
  write('setup.json', { kind: 'cbrx_market_setup', status: 'draft', version: 1, window: 'next_episode_same_season',
    season: 6, opening_episode: '1', review: { status: 'reviewed' }, approval: { sha256: sha },
    markets: [{ question_number: 1, question, rules, evidence: [cite(1)] }] });
  write('results.json', { status: 'draft', version: 3, approved: true, season: 6, episode: '2', previous_episode: '1', source_sha256: sha,
    resolutions: [{ id: 1, question, ...rules, outcome: 'Yes', reason: 'Reviewed', evidence: [cite(2)] }] });
  const round = 'inbox-6-1-' + sha;
  await database.save('markets:6:inbox', null, 0, { picks: { [first]: { [round]: { 1: 'Yes' } } } });
  assert.equal((await sync(second)).status, 204);
  const response = await sync(first);
  assert.equal(response.status, 200);
  const record = { season: 6, through: 2, played: 1, correct: 1, voids: 0 };
  assert.deepEqual(await response.json(), record);
  assert.deepEqual(saved, [{ id: first, record }]);
});

test('private account draft, fantasy roster, captain and practice wallet restore across sessions', async t => {
  const {open,send,directory} = fixture(t);
  const {store} = open(first);
  const season = newSeason(100), player = 'account:'+first;
  season.players[player] = newPlayer('Tester');
  const names = rosterFor(season.players['sample-1'],0);
  applyAction(season,player,{type:'roster',names},100);
  applyAction(season,player,{type:'captain',value:names[1]},100);
  const wallet = freshExchange();
  grant(wallet,'user:'+first,false,0);
  simulate(wallet,0,()=>0.25);
  await Promise.all([
    store.save(seasonKey,JSON.stringify(season)),
    store.save(exchangeStoreKey,JSON.stringify(wallet)),
    store.save(rankingKey(1),JSON.stringify(roster)),
  ]);
  assert.equal(await store.flush(),true);
  store.dispose();
  const restored = open(first).store, other = open(second).store;
  await Promise.all([restored.refresh(),other.refresh()]);
  const back = restoreSeason(restored.getItem(seasonKey)).players[player];
  assert.equal(back.entries[0].captain,names[1]);
  assert.deepEqual(rosterFor(back,1),names);
  assert.deepEqual(JSON.parse(restored.getItem(exchangeStoreKey)),wallet);
  assert.deepEqual(JSON.parse(restored.getItem(rankingKey(1))),roster);
  for (const key of [seasonKey,exchangeStoreKey,rankingKey(1)]) assert.equal(other.getItem(key),null);
  const ballot = async (id,order) => (await send(rankings,{headers:headers(id),
    body:order && JSON.stringify({episode:1,order})})).json();
  assert.equal((await ballot(first)).rounds[0].count,0);
  const reversed = [...roster].reverse();
  await Promise.all([ballot(first,roster),ballot(second,reversed)]);
  const result = (await ballot(first)).rounds[0];
  assert.equal(result.count,2);
  assert.deepEqual(result.mine,roster);
  assert.ok(!JSON.stringify(result).includes(second));
  assert.deepEqual((await ballot(second)).rounds[0].mine,reversed);
  assert.deepEqual(fs.readdirSync(directory),[]);
});

test('rapid edits serialize, stale drafts cannot overwrite newer saves and deletions sync', async t => {
  const {open} = fixture(t);
  const key = rankingKey(1), a = open(first).store, events = [], b = open(first,k=>events.push(k)).store;
  const x = JSON.stringify(roster), y = JSON.stringify([...roster].reverse());
  await Promise.all([a.save(key,x),a.save(key,y)]);
  const edits = await Promise.allSettled([b.save(key,x),b.save(key,null)]);
  assert.ok(edits.every(e => e.status === 'rejected'));
  assert.equal(b.getItem(key),y);
  await a.save(key,null);
  await b.refresh();
  assert.equal(b.getItem(key),null);
  assert.deepEqual(events,[key,key]);
});

test('private saves cannot modify the scheduled book or import another account', () => {
  const season = newSeason(100);
  season.players['account:'+second] = newPlayer('Other');
  const state = freshExchange();
  grant(state,'user:'+second,false,0);
  for (const [key,raw] of [['book',{}],[exchangeStoreKey,state],[seasonKey,season],[rankingKey(2),{five:[{}]}]]) {
    const data = {};
    assert.equal(practiceSave(data,first,{key,value:JSON.stringify(raw),revision:0}).code,400);
    assert.deepEqual(data,{});
  }
});

test('reader verification requires a confirmed non-anonymous identity from the account service', async () => {
  let user = {id:first,role:'authenticated'};
  const db = accountDatabase('.',async (url,opts) => {
    assert.equal(new URL(url).pathname,'/auth/v1/user');
    assert.equal(opts.headers.Authorization,'Bearer testing');
    return Response.json(user);
  });
  assert.equal(await db.verify('Bearer testing'),first);
  user.is_anonymous = true;
  assert.equal(await db.verify('Bearer testing'),null);
  assert.equal(await db.verify('invalid'),null);
});

test('a signed replay restores a trade and pick, locks on reveal and keeps restarts private', async t => {
  const {open,directory} = fixture(t);
  const play = async (store,change) => (await fetchSlate(store,undefined,change,9,'fronts')).slate;
  const a = open(first).store, b = open(second).store;
  const {current} = await play(a);
  const {key} = current, {number,trade} = current.markets[0];
  const expected = scheduledQuote(trade,'Yes',3);
  const save = play(a,{key,number,side:'Yes'});
  assert.ok(await a.flush());
  await save;
  await play(a,{action:'trade',id:randomUUID(),key,number,side:'Yes',qty:3,sell:false,expected});
  const next = open(first).store;
  const restored = await play(next);
  assert.equal(restored.trading.cash,1000-expected);
  assert.equal(restored.current.picks[number],'Yes');
  const settled = await play(next,{key,action:'reveal'});
  assert.equal(settled.previous.picks[number],'Yes');
  assert.equal((await play(a)).trading.cash,settled.trading.cash);
  assert.equal((await play(b)).current.key,key);
  const restart = await play(next,{key,action:'restart'});
  assert.notEqual(restart.current.key,key);
  assert.equal(restart.trading.cash,1000);
  assert.deepEqual(restart.current.picks,{});
  assert.deepEqual(fs.readdirSync(directory),[]);
});
