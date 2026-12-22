import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import yaml from 'yaml-front-matter';
import { episodes, field, living, polls } from '../../src/.vuepress/theme/components/communitySeason/seasonData.mjs';
import { applyAction, ballotRecord, newSeason, pollCounts, record, restoreSeason,
  stageAt, standings, timeAt } from '../../src/.vuepress/theme/components/communitySeason/seasonGame.mjs';
import { readLocation, seasonKey, weekLocation, weekProgress } from '../../src/.vuepress/theme/components/communitySeason/week.mjs';
import { marketRecord } from '../../src/.vuepress/theme/components/market/readerApi.mjs';
import { readerReplay } from '../../src/.vuepress/theme/components/market/readerReplay.mjs';
import { rankingKey, savedRankCount } from '../../src/.vuepress/theme/components/labs/rankings.mjs';

test('activity URLs follow the active week and never reveal a future replay roster', () => {
  assert.deepEqual(readLocation({ activity:'fantasy', episode:'36' },0), { tab:'Fantasy Draft', index:0, active:0 });
  assert.deepEqual(readLocation({ activity:'unlisted' },2), { tab:'Fantasy Draft', index:1, active:1 });
  assert.deepEqual(readLocation({ activity:'recap', episode:'35' },7), { tab:'Recap', index:1, active:1 });
  assert.deepEqual(readLocation({ activity:'ballot' },3), { tab:'Weekly Ballot', index:1, active:1 });
  assert.equal(weekLocation('Rankings',0,'picks').query.episode, 34);
  assert.equal(weekLocation('Rankings',0,'picks').query.replay, undefined);
  assert.deepEqual(weekLocation('Rankings',0,'ballot').query, { episode:35, replay:'1' });
  assert.equal(weekLocation('Rankings',0,'closed').query.episode, 35);
  assert.equal(weekLocation('Fantasy Draft',1).query.activity, 'fantasy');
});

test('the recap cannot be reached until the final ballot closes, even with an old episode URL', () => {
  for (const stage of [0,1,2,3]) {
    assert.notEqual(readLocation({activity:'recap',episode:'35'},stage).tab,'Recap');
  }
  assert.equal(readLocation({activity:'recap'},4).tab,'Recap');
  assert.equal(readLocation({activity:'awards'},4).tab,'Awards');
});

test('trading reads only a matching episode’s saved ranks and eligible local team', () => {
  const s = newSeason(0);
  const team = ['Tang','Bjarmia','Portugal'];
  applyAction(s,'reader',{type:'roster',names:team},0);
  const data = {
    [seasonKey]:JSON.stringify(s),
    [rankingKey(35)]:JSON.stringify({five:['Tang','Seychelles']}),
    [rankingKey(36)]:JSON.stringify(field.map(c => c.name)),
  };
  const read = (episode,now) => readerReplay({getItem:key => data[key]},episode,now);
  assert.equal(read(35,0).ranks.get('tang'),1);
  assert.deepEqual(read(35,0).team,team);
  assert.deepEqual(read(36,0).team,[]);
  assert.deepEqual(read(36,timeAt(s,1)).team,team);
  assert.equal(read(36,timeAt(s,1)).ranks.get('tang'),2);
  assert.deepEqual(read(37,timeAt(s,3)).team,[]);
  assert.equal(read(37,0).ranks.size,0);
  assert.equal(data[seasonKey],JSON.stringify(s));
  assert.equal(savedRankCount('{"five":["Tang","Tang"]}'),0);
  data[rankingKey(35)] = data[seasonKey] = '{';
  assert.deepEqual(read(35,0),{team:[],ranks:new Map()});
});

test('the profile counts only settled picks from the Exchange, separating voids and skipped questions', () => {
  const round = { markets:[{number:1},{number:2},{number:3}], picks:{1:'Yes',3:'No'},
    results:[{outcome:'Yes'},{outcome:'No'},{outcome:'Void'}] };
  assert.deepEqual(marketRecord({ current:round, previous:round, history:[{...round,picks:{1:'No'}}, {results:null}] }),
    { played:2,correct:1,voids:1 });
});

test('the clock leaves exactly three days to vote and a week between releases', () => {
  const s = newSeason(231), day = 86400000;
  assert.equal(timeAt(s,1) - timeAt(s,0), 3 * day);
  assert.equal(timeAt(s,2) - timeAt(s,0), 7 * day);
  assert.equal(timeAt(s,3) - timeAt(s,2), 3 * day);
  applyAction(s,'reader',{ type:'advance', from:0 },243);
  assert.equal(stageAt(s,243),1);
  assert.throws(() => applyAction(s,'mapper',{ type:'advance', from:0 },243), /already moved/);
  assert.equal(stageAt(s,243 + 3 * day),2);
});

test('each episode has a single rotating question about its participating civilizations', () => {
  const s = newSeason(0);
  for (const i of [0,1]) {
    assert.deepEqual(polls(i).map(p => p.key),[i === 0 ? 'mvp' : 'surprise']);
    for (const poll of polls(i)) assert.deepEqual(poll.options,living(i));
  }
  const pick = (key,value) => applyAction(s,'reader',{ type:'ballot',key,value },timeAt(s,0));
  pick('mvp','Kalmar Union');
  assert.throws(() => pick('surprise','Luba'), /available/);
  assert.throws(() => applyAction(s,'reader',{ type:'ballot', values:{mvp:'Tang',surprise:'Luba'} },timeAt(s,0)), /available/);
  pick('mvp','Tang');
  assert.deepEqual(s.players.reader.entries[0].ballot,{mvp:'Tang'});
  assert.throws(() => pick('narration','Scene 11'),/available/);
  assert.throws(() => pick('mvp','Scene 11'),/available/);
  assert.throws(() => applyAction(s,'reader',{ type:'ballot',index:1,key:'surprise',value:'Luba' },timeAt(s,2)),/available/);
});

test('readers can replace or clear their weekly vote until results are published', () => {
  const s = newSeason(0);
  const vote = (key,value,t = timeAt(s,0)) => applyAction(s,'reader',{ type:'ballot',key,value },t);
  assert.throws(() => vote('mvp','Tang',0), /closed/);
  vote('mvp','Tang');
  assert.equal(weekProgress(s.players.reader,0,1),'Vote saved');
  assert.equal(pollCounts(s,1,0,polls(0)[0]),null);
  assert.equal(pollCounts(s,2,0,polls(0)[0]).total,21);
  vote('mvp','Kalmar Union');
  assert.equal(pollCounts(s,2,0,polls(0)[0]).total,21);
  vote('mvp',null);
  assert.equal(weekProgress(s.players.reader,0,1),'Voting open');
  assert.throws(() => vote('mvp',null,timeAt(s,1)),/closed/);
  assert.equal(pollCounts(s,2,0,polls(0)[0]).total,20);
});

test('standings exclude skipped and pending teams, and preserve shared places', () => {
  const s = newSeason(0);
  assert.deepEqual(standings(s,0),[]);
  for (const id of ['reader','mapper']) applyAction(s,id,{type:'roster',names:['Tang','Bjarmia','Herero']},0);
  const rows = standings(s,1);
  assert.equal(rows.length,22);
  assert.equal(rows.find(r => r.id === 'reader').place,rows.find(r => r.id === 'mapper').place);
  assert.ok(!rows.some(r => r.id === 'narrator'));
});

test('sample readers make legal picks across weeks and offer a varied field to compete against', () => {
  const s = newSeason(0);
  for (const [id, player] of Object.entries(s.players)) {
    if (!id.startsWith('sample-')) continue;
    const replay = newSeason(0);
    for (const index of episodes.keys()) {
      const entry = player.entries[index];
      const pick = action => applyAction(replay,'reader',{ ...action,index },timeAt(s,index*2)-1);
      pick({ type:'roster',names:entry.roster });
      pick({ type:'captain',value:entry.captain });
      applyAction(replay,'reader',{ type:'ballot',index,values:entry.ballot },timeAt(s,index*2));
    }
    assert.deepEqual(replay.players.reader.entries,player.entries);
  }
  for (const i of episodes.keys()) {
    const stage = 2 * (i + 1);
    assert.ok(new Set(standings(s,stage).map(row => row.fantasy)).size > 4);
    const [first, second] = pollCounts(s,stage,i,polls(i)[0]).rows;
    assert.equal(first[1],6);
    assert.equal(second[1],i ? 6 : 5);
  }
});

test('only the local reader can choose a replay name, and profile visibility requires explicit consent', () => {
  const s = newSeason(0);
  const rename = (name,id = 'reader') => applyAction(s,id,{ type:'profile',name,visible:{ scores:'false',credits:true } },0);
  rename('  The Atlas  ');
  assert.equal(s.players.reader.name,'The Atlas');
  assert.deepEqual(s.players.reader.visible,{ scores:false,credits:true,history:false });
  for (const value of [' ','someone@example.org','a'.repeat(33)]) assert.throws(() => rename(value),/replay name/);
  assert.equal(s.players.reader.name,'The Atlas');
  const prior = s.players.mapper.name;
  rename('The Atlas','mapper');
  assert.equal(s.players.mapper.name,prior);
});

test('a vote can produce a tie and both winners count', () => {
  const s = newSeason(0);
  const pick = id => applyAction(s,id,{type:'ballot',key:'mvp',value:'Seychelles'},timeAt(s,0));
  pick('reader');
  assert.equal(ballotRecord(s,'reader',0,1),null);
  const tied = ballotRecord(s,'reader',0,2);
  assert.equal(tied.matches,1);
  assert.equal(tied.winners.mvp.length,2);
  pick('mapper');
  assert.deepEqual(ballotRecord(s,'reader',0,2).winners.mvp,['Seychelles']);
  assert.equal(tied.impact.mvp,'Your vote tied the lead.');
  assert.equal(ballotRecord(s,'reader',0,2).impact.mvp,'Your vote broke the tie.');
});

test('four-question saves retain only the featured choice each week and archive the others', () => {
  const s = newSeason(0);
  const old = {mvp:'Tang',surprise:'France',defense:'Portugal',setback:'Bjarmia'};
  for (const player of [s.players.reader,s.players['sample-0']]) {
    player.entries[0] = {ballot:{...old}};
    player.entries[1] = {ballot:{...old}};
  }
  s.players.mapper.entries[1] = {ballot:{mvp:'Tang'}};
  const restored = restoreSeason(JSON.stringify(s));
  for (const player of [restored.players.reader,restored.players['sample-0']]) {
    assert.deepEqual(player.entries[0].ballot,{mvp:'Tang'});
    assert.deepEqual(player.entries[1].ballot,{surprise:'France'});
    assert.deepEqual(player.entries[1].legacyBallot,{mvp:'Tang',defense:'Portugal',setback:'Bjarmia'});
    assert.equal(record(player,4).votes,2);
  }
  assert.equal(record(restored.players.mapper,4).votes,0);
  assert.equal(ballotRecord(restored,'mapper',1,4).votes,0);
  assert.deepEqual(restoreSeason(JSON.stringify(restored)),restored);
});

test('restoring older drafts preserves previous votes privately without counting retired categories', () => {
  const s = newSeason(0);
  const former = { danger:'Herero', narration:'Keep Calm and Carrier On', blunder:'Carriers without planes' };
  s.players.reader.entries[0] = {
    ballot:{mvp:'Tang',...former}, predictions:{rank:'Bjarmia'}, marks:['war'], reaction:'',
    roster:['Seychelles','Scythia','Herero'], pool:{civ:'Tang',call:'Survives'},
  };
  const restored = restoreSeason(JSON.stringify(s));
  const entry = restored.players.reader.entries[0];
  assert.deepEqual(entry.legacyBallot,former);
  assert.deepEqual(entry.ballot,{mvp:'Tang'});
  assert.deepEqual(entry.roster,s.players.reader.entries[0].roster);
  assert.deepEqual(entry.predictions,{rank:'Bjarmia'});
  assert.equal(ballotRecord(restored,'reader',0,2).votes,1);
  assert.deepEqual(restoreSeason(JSON.stringify(restored)),restored);
});

test('replay restores valid progress and rejects damaged entries without changing the saved string', () => {
  const s = newSeason(123);
  applyAction(s,'reader',{type:'roster',names:['Tang','Portugal','Herero']},124);
  assert.deepEqual(restoreSeason(JSON.stringify(s)),s);
  assert.throws(() => restoreSeason('{'));
  assert.throws(() => restoreSeason('{}'));
  const p = s.players.reader.entries[0];
  p.captain = 'Bjarmia';
  assert.throws(() => restoreSeason(JSON.stringify(s)),/captain/);
  p.captain = '';
  p.roster = ['Tang','Tang','Tang'];
  assert.throws(() => restoreSeason(JSON.stringify(s)),/roster/);
  delete p.roster;
  p.ballot = {mvp:'Missing'};
  assert.throws(() => restoreSeason(JSON.stringify(s)),/ballot/);
});

test('scoring evidence points to archived scenes and eligible civilizations', () => {
  for (const [i,episode] of episodes.entries()) {
    const album = yaml.loadFront(readFileSync('src/albums/s5/Episode' + episode.number + '.md','utf8'));
    assert.equal(album.narrated_by, episode.narrator);
    assert.equal(album.scenes.length, episode.scenes);
    for (const [kind,civ,target,number] of episode.events) {
      assert.equal(Number(album.scenes[number-1].scene_number),number);
      assert.ok(living(i).includes(civ));
      if (kind === 'elimination') assert.ok(!living(i+1).includes(target));
    }
  }
});
