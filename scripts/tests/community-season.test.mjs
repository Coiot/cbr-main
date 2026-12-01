import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAction, awardCount, bingoCard, confirmedSquares, episodeScore, lines, newSeason, phase, pollCounts, poolChoices, record, rosterFor, shortlist, stageAt, standings, timeAt } from '../../src/.vuepress/theme/components/communitySeason/seasonGame.mjs';
import { answers, awardCategories, polls } from '../../src/.vuepress/theme/components/communitySeason/seasonData.mjs';

test('release locks old picks immediately and PRs and poll results settle at the close', () => {
  const s = newSeason(0), release = timeAt(s, 0), close = timeAt(s, 1);
  const doAt = (time, a) => applyAction(s, 'reader', a, time);
  doAt(release - 1, { type:'predictions', values:{ elimination:'Kalmar Union', rank:'Bjarmia' } });
  assert.throws(() => doAt(release, { type:'predictions', values:{ rank:'Portugal' } }), /locked/);
  assert.equal(episodeScore(s.players.reader, 0, stageAt(s, release)).answered, 1);
  assert.equal(episodeScore(s.players.reader, 0, stageAt(s, release)).correct, 1);
  const poll = polls(0)[0];
  doAt(release, { type:'ballot', values:{ mvp:'Tang' } });
  doAt(close - 1, { type:'ballot', values:{ mvp:'Bjarmia' } });
  assert.equal(pollCounts(s, 1, 0, poll), null);
  assert.throws(() => doAt(close, { type:'ballot', values:{ mvp:'Tang' } }), /closed/);
  assert.equal(pollCounts(s, 2, 0, poll).total, 21);
  assert.equal(record(s.players.reader,2).correct, 2);
  assert.equal(record(s.players.reader,2).streak, 1);
  assert.equal(record(s.players.reader,4).streak, 0);
  assert.deepEqual(answers(1).capture, ['Kerouane','Kajuru']);
  assert.deepEqual(answers(1).war, ['Bjarmia / France','Yanomami / Umhaill']);
});

test('rosters carry over with a single swap, pool picks cool down and score just once', () => {
  const s = newSeason(0), p = s.players.reader;
  const save = (a,i=0) => applyAction(s,'reader',{ index:i, ...a }, i ? timeAt(s,1) : 0);
  assert.throws(() => save({ type:'roster', names:['Tang','Pakistan','Bjarmia'] }), /12 credits/);
  assert.throws(() => save({ type:'roster', names:['Tang','Herero','Herero'] }), /different/);
  save({ type:'roster', names:['Tang','Bjarmia','Herero'] });
  assert.deepEqual(rosterFor(p,1), ['Tang','Bjarmia','Herero']);
  save({ type:'pool', civ:'Kalmar Union', call:'Eliminated' });
  assert.equal(episodeScore(p,0,1).pool, 4);
  assert.equal(episodeScore(p,0,2).pool, 4);
  assert.equal(episodeScore(p,0,2).roster.find(c => c.name === 'Bjarmia').total, 11);
  assert.throws(() => save({ type:'roster', names:['Pakistan','France','Herero'] },1),/one swap/);
  save({ type:'roster', names:['Pakistan','Bjarmia','Herero'] },1);
  assert.ok(!poolChoices(p,1).includes('Kalmar Union'));
  applyAction(s,'mapper',{type:'pool',civ:'Portugal',call:'Survives'},0);
  assert.ok(!poolChoices(s.players.mapper,1).includes('Portugal'));
  assert.equal(rosterFor(p,0)[0], 'Tang');
  assert.ok(standings(s,2,'pool').find(row => row.id === 'reader').place >= 1);
});
test('bingo cards persist by identity, separate personal marks from confirmed events and honor release boundaries', () => {
  const s = newSeason(0), card = bingoCard('reader',0);
  assert.equal(new Set(card).size, 9);
  assert.deepEqual(card, bingoCard('reader',0));
  assert.notDeepEqual(card, bingoCard('mapper',0));
  assert.deepEqual(confirmedSquares(0,0), []);
  assert.ok(!confirmedSquares(0,1).includes('podium'));
  assert.ok(confirmedSquares(0,2).includes('podium'));
  for (const square of card.slice(0,3)) applyAction(s,'reader',{type:'mark',square},0);
  assert.equal(lines(card,s.players.reader.entries[0].marks),1);
  assert.equal(phase(1,1),'upcoming');
});

test('nominations require approval, duplicate choices merge onto one shortlist, voting closes and ties go to runoff', () => {
  const s = newSeason(0);
  const save = (stage,a) => applyAction(s,'reader',a,timeAt(s,stage-1));
  const nomination = { type:'nominate', key:'war', name:'Baltic showdown', ep:35, scene:44 };
  save(4,nomination);
  assert.throws(() => save(4,{...nomination,name:'baltic SHOWDOWN'}),/already listed/);
  assert.equal(shortlist(s,'war').length,2);
  save(4,{type:'approve',key:'war',name:nomination.name});
  assert.equal(shortlist(s,'war').length,3);
  assert.equal(awardCategories.find(c => c.key === 'favorite').seeds.length,61);
  assert.equal(awardCount(s,5,'war'), null);
  assert.throws(() => save(5,{type:'award',key:'war',ranking:[1,1]}),/once/);
  save(5,{type:'award',key:'war',ranking:[3,1]});
  assert.deepEqual(awardCount(s,6,'war').winners,[1]);
  assert.throws(() => save(6,{type:'award',key:'war',ranking:[2]}),/closed/);
  assert.deepEqual(awardCount(s,6,'upset').runoff,[1,2]);
  save(6,{type:'runoff',key:'upset',pick:2});
  assert.deepEqual(awardCount(s,7,'upset').winners,[2]);
  assert.deepEqual(awardCount(s,7,'narrator').winners,[1,2]);
});
