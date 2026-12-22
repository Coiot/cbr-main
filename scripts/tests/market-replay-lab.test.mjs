import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { exchangeLab, readerWindow } from '../exchange-lab.mjs';
import { ownershipWindows } from '../releases/season5-ownership.mjs';
import { scheduledQuote } from '../../src/shared/scheduledTrading.mjs';

const reader = randomUUID();
function pair(target) {
  const episode = target - 1;
  const scene = n => ({ kind:'episode_scene', scene:8, title:'Siege', quote:'Evidence from ' + n,
    url:'https://civbattleroyale.tv/albums/s5/Episode' + n + '/#scene-8' });
  const rules = { question:'Will the city fall in Episode ' + target + '?',
    yes:'City captured.', no:'Siege lifted.', void:'Unresolved.' };
  const stat = { kind:'map_statistics', period:'episode', turn:680,
    url:'https://civbattleroyale.tv/community-tile-map/?turn=680' };
  return { episode, target, endpoint:{ turn:680 },
    markets:[{ ...rules, subjects:['Vale'], topic:'City battles', rationale:'Private',
      evidence:[scene(episode),{...scene(episode), quote:'Second excerpt'}] }],
    results:[{ ...rules, id:1, outcome:target === 42 ? 'Void' : 'Yes', reason:'Closing evidence',
      evidence:target === 42 ? [stat] : [scene(target),scene(target)] }],
  };
}

function weeklyPair(target) {
  const row = pair(target);
  const map = (kind, turn) => ({ kind, period:'episode', turn,
    url:'https://civbattleroyale.tv/community-tile-map/?turn=' + turn });
  row.markets = ['rivalry','stat','milestone','gap'].map(kind => ({
    ...row.markets[0], question:'Weekly ' + kind + '?',
    weekly:{ kind, openingTurn:647, reading:'Opening ' + kind, privateRule:'Private implementation' },
    evidence:[row.markets[0].evidence[0],map(kind === 'rivalry' ? 'turn_log' : 'map_statistics',647)],
  }));
  row.results = row.markets.map(({ question }, i) => ({
    ...row.results[0], id:i+1, question,
    evidence:i ? [map('map_statistics',680),map('map_statistics',680)] : [map('turn_log',680)],
    ...(i === 0 && { turnLog:{ first:648,last:680,events:[{ turn:660,label:'A city fell.' }] } }),
  }));
  return row;
}

function setup(t, archive = { season:5, rounds:[39,40,41,42].map(pair) }, weekly, endgame, map, active, fronts) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'cbr-market-replay-'));
  t.after(() => fs.rmSync(root, { recursive:true, force:true }));
  const directory = path.join(root,'.tools','exchange');
  const file = path.join(root,'scripts','releases','season5-markets.json');
  fs.mkdirSync(path.dirname(file), { recursive:true });
  fs.writeFileSync(file,JSON.stringify(archive));
  if (fronts) fs.writeFileSync(path.join(path.dirname(file),'season5-fronts.json'),JSON.stringify(fronts));
  if (active) fs.writeFileSync(path.join(path.dirname(file),'season5-active.json'),JSON.stringify(active));
  if (map) fs.writeFileSync(path.join(path.dirname(file),'season5-map.json'),JSON.stringify(map));
  if (endgame) fs.writeFileSync(path.join(path.dirname(file),'season5-endgame.json'),JSON.stringify(endgame));
  if (weekly) fs.writeFileSync(path.join(path.dirname(file),'season5-weekly.json'),JSON.stringify(weekly));
  let handle;
  const plugin = exchangeLab(directory);
  const config = {server:{fs:{deny:[]}}};
  plugin.configResolved(config);
  assert.ok(config.server.fs.deny.includes('**/scripts/releases/season5-markets.json'));
  assert.ok(config.server.fs.deny.includes('**/scripts/releases/season5-weekly.json'));
  assert.ok(config.server.fs.deny.includes('**/scripts/releases/season5-three.json'));
  assert.ok(config.server.fs.deny.includes('**/scripts/releases/season5-endgame.json'));
  assert.ok(config.server.fs.deny.includes('**/scripts/releases/season5-observations.json'));
  assert.ok(config.server.fs.deny.includes('**/scripts/releases/season5-ownership.json'));
  assert.ok(config.server.fs.deny.includes('**/scripts/releases/season5-map.json'));
  assert.ok(config.server.fs.deny.includes('**/scripts/releases/season5-active.json'));
  assert.ok(config.server.fs.deny.includes('**/scripts/releases/season5-fronts.json'));
  plugin.configureServer({ middlewares:{ use(fn) { handle = fn; } }, config:{ logger:{ warn() {} } } });
  return async function request(target, body, code = 200, id = reader) {
    const req = Object.assign(Readable.from(body ? [JSON.stringify(body)] : []), {
      method:body ? 'POST' : 'GET', url:'/labs/prediction-market/replay.json?target=' + target,
      socket:{remoteAddress:'127.0.0.1'}, headers:{host:'localhost:8172', 'x-exchange-reader':id},
    });
    let output;
    await handle(req, {
      setHeader() {}, writeHead(status) { assert.equal(status, code); return this; },
      end(data) { output = data ? JSON.parse(data) : null; },
    }, () => assert.fail('The replay route was not handled.'));
    assert.notEqual(output, undefined);
    return output;
  };
}

function buy({ current }) {
  return { action:'trade', id:randomUUID(), key:current.key, number:1, side:'Yes', qty:3, sell:false,
    expected:scheduledQuote(current.markets[0].trade, 'Yes', 3) };
}

test('Season 5 replay keeps later scenes, answers and draft notes out of the open question', async t => {
  const request = setup(t);
  for (const target of [39,40,41,42]) {
    const state = await request(target);
    assert.equal(state.current.episode, String(target - 1));
    assert.equal(state.current.target, String(target));
    assert.equal(state.current.cutoff, null);
    assert.equal(state.current.results, null);
    assert.equal(state.previous, null);
    assert.deepEqual(state.history, []);
    assert.equal(state.current.markets[0].scenes.length, 1);
    assert.deepEqual(state.current.markets[0].subjects, ['Vale']);
    assert.doesNotMatch(JSON.stringify(state), /Closing evidence|Private|outcome|turn=680/);
    assert.ok(!JSON.stringify(state).includes('Evidence from ' + target));
  }
  for (const bad of [38,43,'40.1','39&target=42','']) await request(bad,null,400);
});

test('replay reveal locks and settles once, isolated by browser, episode and attempt', async t => {
  const request = setup(t);
  const open = await request(39), order = buy(open), key = order.key;
  const pick = { key, number:1, side:'No' };
  const reveal = { action:'reveal', key }, restart = { action:'restart', key };
  await request(39,restart,409);
  await request(39,{ ...reveal, side:'No' },409);
  await request(40,reveal,409);
  await request(39,pick);
  const spent = (await request(39,order)).trading.cash;
  assert.equal(spent,1000 - order.expected);
  const revealed = await request(39,reveal);
  assert.equal(revealed.previous.open,false);
  assert.equal(revealed.current,null);
  assert.equal(revealed.previous.picks[1],'No');
  assert.equal(revealed.previous.results[0].outcome,'Yes');
  assert.equal(revealed.previous.results[0].citations.length,1);
  assert.equal(revealed.trading.cash, spent + 300);
  await request(39,reveal,409);
  await request(39,pick,409);
  await request(39,{ ...order,id:randomUUID() },409);
  assert.deepEqual(await request(39),revealed);
  assert.deepEqual(await request(39,null,200,randomUUID()),open);
  const other = await request(42);
  await request(42,buy(other));
  const voided = await request(42,{action:'reveal',key:other.current.key});
  assert.equal(voided.previous.results[0].citations[0].label,'Turn 680 stats');
  assert.equal(voided.trading.cash,1000);
  assert.equal(voided.trading.activity[0].kind,'refund');
  const fresh = await request(39,restart);
  assert.notEqual(fresh.current.key,key);
  assert.deepEqual(fresh.current.picks,{});
  assert.equal(fresh.current.results,null);
  assert.deepEqual(fresh.trading,open.trading);
  assert.deepEqual(fresh.current.markets[0].trade, open.current.markets[0].trade);
  await request(39,order,409);
  await request(39,reveal,409);
  await request(39,restart,409);
  assert.deepEqual(await request(39),fresh);
  assert.deepEqual(await request(42),voided);
});

test('an empty week stays empty, and a mismatched outcome cannot settle a replay', async t => {
  const empty = { episode:38,target:39,markets:[],results:[] };
  const mismatch = pair(40);
  mismatch.results[0].question = 'A different question';
  const request = setup(t,{season:5,rounds:[empty,mismatch]});
  const blank = await request(39);
  assert.deepEqual(blank.current.markets,[]);
  const normal = await request(40);
  await request(40,{action:'reveal',key:normal.current.key},503);
  assert.deepEqual(await request(40),normal);
});

test('experimental questions show only the opening stat observation and verify the turn', async t => {
  const valid = pair(41), invalid = pair(42);
  const info = { experiment:true, reading:'Vale owns 3 cities', openingTurn:647 };
  Object.assign(valid.markets[0],info);
  Object.assign(invalid.markets[0],info,{openingTurn:-1});
  const request = setup(t, {season:5,rounds:[valid,invalid]});
  const slate = await request(41);
  const { experiment, reading, openingTurn } = slate.current.markets[0];
  assert.deepEqual({experiment,reading,openingTurn},info);
  assert.equal(slate.current.results,null);
  await request(42,null,503);
});

test('editor notes follow the matching result ID and stay hidden until reveal', async t => {
  const row = pair(39);
  const question = 'Will a treaty be signed?';
  row.markets.push({ ...row.markets[0],question });
  row.results.unshift({ ...row.results[0],id:2,question,reviewNote:'Check this verdict' });
  const request = setup(t, {season:5,rounds:[row]});
  const slate = await request(39);
  assert.doesNotMatch(JSON.stringify(slate),/reviewNote|Check this verdict/);
  const reveal = await request(39,{action:'reveal',key:slate.current.key});
  assert.equal(reveal.previous.results[0].reviewNote,undefined);
  assert.equal(reveal.previous.results[1].reviewNote,'Check this verdict');
});

test('turn log records stay hidden until reveal and cannot cite a later episode', async t => {
  const row = pair(41), invalid = pair(42);
  row.results[0].turnLog = { first:675, last:680, events:[{ turn:679, label:'Siege ended.' }] };
  invalid.results[0].turnLog = { first:675, last:680, events:[{ turn:681, label:'Future siege.' }] };
  const call = setup(t, {season:5,rounds:[row,invalid]});
  const { current } = await call(41);
  assert.doesNotMatch(JSON.stringify(current), /turnLog|Siege ended/);
  const { previous } = await call(41,{action:'reveal',key:current.key});
  assert.deepEqual(previous.results[0].turnLog, row.results[0].turnLog);
  const bad = await call(42);
  await call(42, {action:'reveal',key:bad.current.key},503);
  assert.deepEqual(await call(42),bad);
});

test('weekly replay shows four opening readings and keeps its picks and trades separate from the original', async t => {
  const request = setup(t, undefined, {season:5,format:'weekly',rounds:[39,40,41,42].map(weeklyPair)});
  for (const format of ['','unknown','weekly&format=weekly']) await request('39&format=' + format,null,400);
  const target = '39&format=weekly';
  const original = await request(39), weekly = await request(target);
  assert.equal(weekly.format,'weekly');
  assert.deepEqual(weekly.current.markets.map(m => m.weekly), ['rivalry','stat','milestone','gap'].map(kind =>
    ({kind,openingTurn:647,reading:'Opening ' + kind})));
  assert.doesNotMatch(JSON.stringify(weekly), /Closing evidence|Private|turnLog|outcome|turn=660|turn=680/);
  const key = weekly.current.key;
  assert.notEqual(key,original.current.key);
  await request(39,{action:'reveal',key},409);
  await request(target,{key,number:3,side:'No'});
  const spent = (await request(target,buy(weekly))).trading.cash;
  assert.deepEqual(await request(39),original);
  const revealed = await request(target,{action:'reveal',key});
  assert.deepEqual(revealed.previous.picks,{3:'No'});
  assert.equal(revealed.trading.cash,spent + 300);
  assert.deepEqual(revealed.previous.results.map(r => r.citations[0].label),
    ['Turn 680 log','Turn 680 stats','Turn 680 stats','Turn 680 stats']);
  assert.equal(revealed.previous.results[1].citations.length,1);
  assert.deepEqual(revealed.previous.results[0].turnLog.events,[{turn:660,label:'A city fell.'}]);
  assert.deepEqual(await request(39),original);
  assert.equal((await request('40&format=weekly')).current.results,null);
  const reset = await request(target,{action:'restart',key});
  assert.deepEqual(reset.current.picks,{});
  assert.equal(reset.trading.cash,1000);
});

test('only weekly replays cover early Season 5 episodes, with separate attempts for each week', async t => {
  const request = setup(t, undefined, {season:5,format:'weekly',rounds:[2,3,38].map(weeklyPair)});
  for (const bad of [0,1,43,'','02','2.0','2e0','%202','-2','2&target=3']) {
    await request(bad + '&format=weekly',null,400);
  }
  for (const original of [2,3,38]) await request(original,null,400);
  const first = '2&format=weekly', next = '3&format=weekly';
  const opening = await request(first), other = await request(next);
  const key = opening.current.key;
  assert.equal(opening.current.episode,'1');
  assert.equal((await request('38&format=weekly')).current.episode,'37');
  await request(first,{key,number:1,side:'Yes'});
  await request(first,buy(opening));
  await request(next,{action:'reveal',key},409);
  const settled = await request(first,{action:'reveal',key});
  assert.equal(settled.previous.picks[1],'Yes');
  assert.ok(settled.trading.cash > 1000);
  assert.deepEqual(await request(next),other);
  assert.deepEqual(await request(first,null,200,randomUUID()),opening);
  const restarted = await request(first,{action:'restart',key});
  assert.notEqual(restarted.current.key,key);
  assert.deepEqual(restarted.current.picks,{});
  assert.deepEqual(restarted.trading,opening.trading);
});

test('weekly opening evidence must match the question and stop before the target episode', async t => {
  const rows = [2,3,4].map(weeklyPair);
  rows[0].markets[1].evidence.pop();
  rows[1].markets[2].evidence[1].kind = 'turn_log';
  Object.assign(rows[2].markets[0].evidence[1], {
    turn:648, url:'https://civbattleroyale.tv/community-tile-map/?turn=648',
  });
  const request = setup(t, undefined, {season:5,format:'weekly',rounds:rows});
  for (const row of rows) await request(row.target + '&format=weekly',null,503);
});

test('the frozen Season 5 weekly questions pass the reader parser before and after reveal', async t => {
  const file = new URL('../../scripts/releases/season5-weekly.json', import.meta.url);
  const archive = JSON.parse(fs.readFileSync(file,'utf8'));
  const request = setup(t, undefined, archive);
  assert.deepEqual(archive.rounds.map(r => r.target),Array.from({length:41},(_,i) => i+2));
  let openingTurn = 30; // First published Episode 1 bookmark.
  for (const row of archive.rounds) {
    const target = row.target + '&format=weekly';
    const state = await request(target);
    const { current } = state;
    assert.equal(current.episode,String(row.target - 1));
    assert.equal(current.target,String(row.target));
    assert.equal(current.results,null);
    assert.equal(state.previous,null);
    assert.deepEqual(state.history,[]);
    assert.deepEqual(current.markets.map(m => m.question),row.markets.map(m => m.question));
    const kinds = current.markets.map(m => m.weekly.kind);
    assert.equal(kinds.length,4);
    assert.ok(['front','rivalry','story'].includes(kinds[0]));
    assert.equal(kinds[1],'stat');
    assert.ok(['milestone','rank'].includes(kinds[2]));
    assert.ok(['land','gap','series'].includes(kinds[3]));
    assert.ok(current.markets.every(m => m.weekly.openingTurn === openingTurn));
    assert.doesNotMatch(JSON.stringify(state), /"(turnLog|identity|outcome|reason|rationale|site|owners|endpoint)":/);
    const { previous } = await request(target,{action:'reveal',key:current.key});
    assert.deepEqual(previous.results.map(r => r.outcome),row.results.map(r => r.outcome));
    assert.ok(previous.results.every(r => r.outcome === 'Void' || r.citations.length));
    openingTurn = row.endpoint.turn;
  }
  assert.equal(openingTurn,1328);
});

test('a best-of-three shows the opening scores and only grades three matching pairs of closing readings', async t => {
  const file = new URL('../../scripts/releases/season5-weekly.json', import.meta.url);
  const archive = JSON.parse(fs.readFileSync(file,'utf8'));
  const rows = archive.rounds.filter(row => row.markets[3].weekly.kind === 'series'
    && row.results[3].outcome !== 'Void').slice(0,4);
  const [good, missing, wrong, duplicate] = rows;
  missing.results[3].evidence.pop();
  wrong.results[3].outcome = wrong.results[3].outcome === 'Yes' ? 'No' : 'Yes';
  const stats = duplicate.markets[3].evidence.filter(c => c.kind === 'map_statistics');
  stats[1].values = stats[0].values;
  const request = setup(t, undefined, {season:5,format:'weekly',rounds:rows});
  const url = row => row.target + '&format=weekly';
  const { current } = await request(url(good));
  const board = current.markets[3].weekly.matchup;
  assert.deepEqual(board.names,good.markets[3].subjects);
  assert.equal(board.rows.length,3);
  assert.equal(current.results,null);
  const result = await request(url(good),{action:'reveal',key:current.key});
  const closing = result.previous.results[3].matchup;
  assert.deepEqual(closing.names,board.names);
  assert.notDeepEqual(closing.rows,board.rows);
  for (const row of [missing, wrong]) {
    const { current } = await request(url(row));
    await request(url(row),{action:'reveal',key:current.key},503);
    assert.equal((await request(url(row))).current.results,null);
  }
  await request(url(duplicate),null,503);
});

test('weekly replays reject incomplete slates, repeated or unknown formats, and invalid opening turns', async t => {
  const rows = [39,40,41,42].map(weeklyPair);
  rows[0].markets.pop();
  rows[1].markets[2].weekly.kind = 'stat';
  rows[2].markets[0].weekly.kind = 'extra';
  rows[3].markets[1].weekly.openingTurn = 680;
  const call = setup(t, undefined, {season:5,format:'weekly',rounds:rows});
  for (const row of rows) await call(row.target + '&format=weekly',null,503);
});

test('turn evidence must match the declared episode and weekly questions before any settlement', async t => {
  const legacy = pair(39), rows = [39,40,41,42].map(weeklyPair);
  legacy.results[0].evidence = rows[0].results[0].evidence;
  for (const [i,turn] of [647,681].entries()) {
    const cite = rows[i].results[0].evidence[0];
    cite.turn = turn;
    cite.url = 'https://civbattleroyale.tv/community-tile-map/?turn=' + turn;
  }
  rows[2].results[0].turnLog.first = 647;
  delete rows[3].results[0].evidence[0].url;
  const call = setup(t, {season:5,rounds:[legacy]}, {season:5,format:'weekly',rounds:rows});
  for (const target of [39,...rows.map(row => row.target + '&format=weekly')]) {
    const opened = await call(target);
    await call(target,{action:'reveal',key:opened.current.key},503);
    assert.deepEqual(await call(target),opened);
  }
});

test('weekly replay cannot grade a rivalry from narration or a stat race from a capture', async t => {
  const badRivalry = weeklyPair(39), badStat = weeklyPair(40);
  badRivalry.results[0].evidence = pair(39).results[0].evidence;
  badStat.results[1].evidence = badStat.results[0].evidence;
  const call = setup(t, undefined, {season:5,format:'weekly',rounds:[badRivalry,badStat]});
  for (const target of ['39&format=weekly','40&format=weekly']) {
    const { current } = await call(target);
    await call(target,{action:'reveal',key:current.key},503);
    assert.equal((await call(target)).current.results,null);
  }
});

test('scheduled Season 6 weekly approvals may use a subset and local evidence with no Season 5 links', () => {
  const row = weeklyPair(39), sha = 'a'.repeat(64);
  const [market] = row.markets, [result] = row.results;
  const { question, yes, no, void:cancelled, weekly } = market;
  const scene = market.evidence[0];
  const evidence = [{ ...scene,url:scene.url.replace('/s5/','/s6/') },{kind:'turn_log',period:'episode',turn:647}];
  const setup = {kind:'cbrx_market_setup',version:1,status:'draft',window:'next_episode_same_season',
    season:6,opening_episode:'38',approval:{sha256:sha},review:{status:'reviewed'},
    markets:[{question_number:2,question,weekly,evidence,rules:{yes,no,void:cancelled}}]};
  result.evidence = [{kind:'turn_log',period:'episode',turn:660},{kind:'map_statistics',period:'episode',turn:680}];
  const answer = {version:3,status:'draft',approved:true,season:6,episode:'39',previous_episode:'38',
    source_sha256:sha,endpoint:row.endpoint,resolutions:[result]};
  const schedule = {status:'draft',season:6,episodes:[
    {episode:'38',setup:'setup',releasedAt:'2026-01-01T12:00:00Z'},
    {episode:'39',resolution:'answer',releasedAt:'2026-01-08T12:00:00Z'},
  ]};
  const at = day => readerWindow(schedule, file => JSON.stringify({setup,answer}[file]),
    Date.parse('2026-01-' + day + 'T12:00:00Z'));
  assert.doesNotMatch(JSON.stringify(at('04')), /Closing evidence|Private|turnLog|outcome/);
  const settled = at('09').previous.results[0];
  assert.deepEqual(settled.citations,[{label:'Turn 660 log'},{label:'Turn 680 stats'}]);
  assert.deepEqual(settled.turnLog,result.turnLog);
  result.evidence[1].turn = 679;
  assert.throws(() => at('09'),/invalid outcome citation/);
  evidence[1].turn = 648;
  assert.throws(() => at('04'),/Invalid opening observation/);
});


const replayData = label => JSON.parse(fs.readFileSync(new URL('../../scripts/releases/season5-'+label+'.json',import.meta.url),'utf8'));

test('endgame questions use a fresh attempt, hide future evidence and settle against the right observations', async t => {
  const endgame = replayData('endgame');
  const call = setup(t,undefined,replayData('weekly'),endgame);
  assert.deepEqual(endgame.rounds.map(w => w.target),[36,37,38,39,40,41,42]);
  for (const target of [35,43,'36&format=weekly']) await call(target+'&format=endgame',null,400);
  for (const row of endgame.rounds) {
    const target = row.target+'&format=endgame';
    const original = await call(row.target+'&format=weekly');
    const state = await call(target);
    assert.equal(state.current.markets.length,4);
    assert.equal(state.current.results,null);
    assert.doesNotMatch(JSON.stringify(state), /"(outcome|identity|owners|endpoint|reason|peaks|counts|lastZero)":/);
    const key = state.current.key;
    assert.notEqual(key,original.current.key);
    await call(target,{key,number:4,side:'Yes'});
    const {previous} = await call(target,{key,action:'reveal'});
    assert.deepEqual(previous.results.map(r => r.outcome),row.results.map(r => r.outcome));
    assert.ok(previous.results.every(r=>r.citations.length));
    assert.deepEqual(await call(row.target+'&format=weekly'),original);
  }
});

test('endgame does not substitute earlier stats for a missed milestone or a different closing map', async t => {
  const endgame = replayData('endgame');
  const no = endgame.rounds.find(r=>r.markets[2].weekly.kind==='tech' && r.results[2].outcome==='No');
  const early = endgame.rounds[0];
  const last = endgame.rounds.at(-1);
  for (const [r,index,turn] of [[no,2,no.endpoint.turn-1],[early,2,early.markets[2].weekly.openingTurn],[last,3,last.endpoint.turn-1]]) {
    Object.assign(r.results[index].evidence[0],{turn,url:'https://civbattleroyale.tv/community-tile-map/?turn='+turn});
  }
  const call = setup(t,undefined,undefined,endgame);
  for (const r of [no,early,last]) {
    const target = r.target+'&format=endgame';
    const {current} = await call(target);
    await call(target,{action:'reveal',key:current.key},503);
    assert.equal((await call(target)).current.results,null);
  }
});

test('map replay keeps all 160 settled calls and separates the four reviewed scores from refunded picks', async t => {
  const weekly = replayData('weekly'), endgame = replayData('endgame');
  const call = setup(t,undefined,weekly,endgame,replayData('map'));
  const recovered = [];
  for (const row of weekly.rounds) {
    const n = row.target, url = n+'&format=map';
    const original = endgame.rounds.find(w=>w.target===n) || row;
    const state = await call(url);
    assert.equal(state.current.results,null);
    assert.doesNotMatch(JSON.stringify(state), /"(outcome|identity|owners|endpoint|reason|counts|incoming|mapChecked)":/);
    assert.deepEqual(state.current.markets.map(m=>m.question),original.markets.map(m=>m.question));
    const {previous} = await call(url,{key:state.current.key,action:'reveal'});
    for (const [i,result] of previous.results.entries()) {
      const before = original.results[i].outcome;
      if (before !== 'Void') assert.equal(result.outcome,before);
      else {
        assert.ok(result.mapChecked);
        assert.equal(result.turnLog.first,original.markets[i].weekly.openingTurn+1);
        assert.equal(result.turnLog.last,original.endpoint.turn);
        recovered.push([n,result.outcome]);
        const old = await call(n+'&format=weekly');
        assert.equal(old.current.results,null);
        assert.notEqual(old.current.key,state.current.key);
      }
    }
  }
  assert.deepEqual(recovered,[[11,'No'],[27,'Yes'],[29,'Yes'],[33,'Yes']]);
});

test('a missing ownership proof cannot settle a zero in the replay', async t => {
  const map = replayData('map');
  const row = map.rounds.find(w=>w.target===11);
  delete row.result.evidence[0].mapCheck;
  const call = setup(t,undefined,replayData('weekly'),undefined,map);
  const {current} = await call('11&format=map');
  await call('11&format=map',{key:current.key,action:'reveal'},503);
});

test('map checks catch temporary flips and separate new city lifetimes, even at a reused site', () => {
  const city = (id,owner) => ({id,owner,index:10});
  const cities = [[city(1,1)], [city(1,1)], [city(2,2)], [city(2,1)]];
  const map = {firstTurn:0, bookmarks:[{episode:1,turn:3}], events:[
    {turn:1,kind:'capture',owner:3,tiles:[10]}, {turn:1,kind:'capture',owner:1,tiles:[10]},
    {turn:2,kind:'raze',owner:1,tiles:[10]}, {turn:2,kind:'found',owner:2,tiles:[10]},
    {turn:3,kind:'claim',owner:1,tiles:[10]}]};
  const timeline = {frame:t=>({cities:cities[t],warnings:[]})};
  const statistics = {players:[{owner:1,values:{cities:[null,1,1,0]}},
    {owner:2,values:{cities:[null,0,0,1]}}, {owner:3,values:{cities:[null,0,null,null]}}]};
  const check = () => ownershipWindows(map,timeline,statistics)[1];
  assert.deepEqual(check().incoming,{1:[10],3:[10]});
  assert.deepEqual(check().checked,[1,2,3]);
  statistics.players[0].values.cities[2]=null;
  assert.deepEqual(check().checked,[2,3]);
  statistics.players[1].values.cities[3]=null;
  assert.deepEqual(check().checked,[3]);
  map.events.pop();
  assert.deepEqual(check().checked,[]);
});

test('active rivals have opening cities and revised weeks compare prompts without leaking answers', async t => {
  const call = setup(t,undefined,replayData('weekly'),replayData('endgame'),replayData('map'),replayData('active'));
  const frames = replayData('observations').frames;
  const answers = [], changed = [];
  for (let n = 2; n <= 42; n++) {
    const earlier = await call(n+'&format=map');
    const url = n+'&format=active';
    const state = await call(url);
    const {current} = state;
    assert.notEqual(current.key,earlier.current.key);
    assert.equal(current.results,null);
    assert.doesNotMatch(JSON.stringify(state), /"(outcome|identity|owners|endpoint|reason|counts|incoming|mapChecked)":/);
    assert.equal(current.markets.length,4);
    const edits = current.markets.filter((m,i)=>m.question!==earlier.current.markets[i].question);
    if (edits.length) changed.push(n);
    assert.deepEqual(current.previousQuestions,Object.fromEntries(edits.map(m=>[m.number,earlier.current.markets[m.number-1].question])));
    const rivalry = current.markets[0];
    if (rivalry.weekly.kind==='rivalry') {
      const counts = rivalry.weekly.matchup.rows[0].values;
      assert.ok(counts.every(c=>c>0));
      assert.equal(rivalry.weekly.openingTurn,frames[n-1].turn);
      if (n===33) {
        assert.deepEqual(rivalry.subjects,['Circassia','Pakistan']);
        assert.deepEqual(counts,[16,34]);
        assert.match(current.previousQuestions[1], /Vyatka/);
      }
    }
    const {previous} = await call(url,{key:current.key,action:'reveal'});
    answers.push(...previous.results.map(r=>r.outcome));
    assert.deepEqual(await call(n+'&format=map'),earlier);
    if (n===42) assert.deepEqual(state.revisedWeeks,changed);
  }
  assert.deepEqual(changed,[33,34,35,36,37,38,39,40,41]);
  assert.equal(answers.filter(a=>a==='Yes').length,85);
  assert.equal(answers.filter(a=>a==='No').length,79);
});

test('active replay refuses an opening proof that drops a rival’s final city',async t=>{
  const active = replayData('active');
  active.rivals[33].cities[0] = 0;
  const call = setup(t,undefined,replayData('weekly'),replayData('endgame'),replayData('map'),active);
  await call('33&format=active',null,503);
});

test('map contests replace 26 first slots, and reveal turn histories only after the round closes', async t => {
  const fronts = replayData('fronts');
  const call = setup(t,undefined,replayData('weekly'),undefined,undefined,undefined,fronts);
  const civs = new Set(), questions = new Set(), formats = {};
  let close = 0, switches = 0, tense = 0;
  for (let n = 2; n <= 42; n++) {
    const url = n+'&format=fronts';
    const {current} = await call(url);
    assert.equal(current.markets.length,4);
    assert.equal(current.results,null);
    assert.doesNotMatch(JSON.stringify(current), /"(outcome|identity|owners|endpoint|reason|track|path|finish)":/);
    for (const m of current.markets) {
      m.subjects.forEach(s=>civs.add(s));
      questions.add(m.question);
    }
    const {previous} = await call(url,{key:current.key,action:'reveal'});
    assert.equal(previous.results.length,4);
    for (const r of previous.results) {
      assert.notEqual(r.outcome,'Void');
      assert.equal(r.track.path.at(-1),r.outcome[0]);
      if (r.track.finish === 'Close') close++;
    }
    if (previous.results.some(r=>['Close','Late swing'].includes(r.track.finish))) tense++;
    if (current.previousQuestions[1]) {
      const first = current.markets[0], kind = first.weekly.kind;
      formats[kind] = (formats[kind] ?? 0)+1;
      const track = previous.results[0].track;
      assert.notEqual(track.finish,'Static');
      if (/YN|NY/.test(track.path)) switches++;
    }
  }
  assert.deepEqual(formats,{territory:15,siege:3,captureRace:8});
  assert.deepEqual([civs.size,questions.size,close,tense,switches],[61,164,65,40,20]);
  assert.equal((await call('15&format=weekly')).current.results,null);
});

test('a corrupt turn history cannot be revealed', async t => {
  const fronts = replayData('fronts');
  fronts.rounds[0].results[0].path = 'Y';
  const call = setup(t,undefined,undefined,undefined,undefined,undefined,fronts);
  const {current} = await call('2&format=fronts');
  await call('2&format=fronts',{key:current.key,action:'reveal'},503);
});
