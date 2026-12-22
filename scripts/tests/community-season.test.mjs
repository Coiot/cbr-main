import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAction, awardCount, episodeScore, newSeason, phase, pollCounts, record, rosterFor, shortlist, stageAt, standings, timeAt } from '../../src/.vuepress/theme/components/communitySeason/seasonGame.mjs';
import { awardCategories, polls } from '../../src/.vuepress/theme/components/communitySeason/seasonData.mjs';

test('release locks old picks immediately and PRs and poll results settle at the close', () => {
  const s = newSeason(0), release = timeAt(s, 0), close = timeAt(s, 1);
  const doAt = (time, a) => applyAction(s, 'reader', a, time);
  const team = { type:'roster', names:['Tang','Bjarmia','Herero'] };
  doAt(release - 1, team);
  assert.throws(() => doAt(release, team), /locked/);
  const score = t => episodeScore(s.players.reader,0,stageAt(s,t));
  assert.deepEqual(score(release - 1).roster,[]);
  assert.equal(score(release).roster[1].points.ranks,0);
  assert.equal(score(close).roster[1].points.ranks,4);
  const poll = polls(0)[0];
  doAt(release, { type:'ballot', values:{ mvp:'Tang' } });
  doAt(close - 1, { type:'ballot', values:{ mvp:'Bjarmia' } });
  assert.equal(pollCounts(s, 1, 0, poll), null);
  assert.throws(() => doAt(close, { type:'ballot', values:{ mvp:'Tang' } }), /closed/);
  assert.equal(pollCounts(s, 2, 0, poll).total, 21);
  assert.equal(record(s.players.reader,2).votes,1);
  assert.equal(record(s.players.reader,2).ballots,1);
  assert.equal(record(s.players.reader,2).fantasy,score(close).fantasy);
});

test('rosters carry over with a single swap, but captains must be chosen each week', () => {
  const s = newSeason(0), p = s.players.reader;
  const save = (a,i=0) => applyAction(s,'reader',{ index:i, ...a }, i ? timeAt(s,1) : 0);
  assert.throws(() => save({ type:'roster', names:['Tang','Pakistan','Bjarmia'] }), /12 credits/);
  assert.throws(() => save({ type:'roster', names:['Tang','Herero','Herero'] }), /different/);
  save({ type:'roster', names:['Tang','Bjarmia','Herero'] });
  assert.deepEqual(rosterFor(p,1), ['Tang','Bjarmia','Herero']);
  save({ type:'captain', value:'Bjarmia' });
  assert.equal(episodeScore(p,0,2).roster.find(c => c.name === 'Bjarmia').total, 22);
  assert.throws(() => save({ type:'roster', names:['Pakistan','France','Herero'] },1),/one swap/);
  assert.equal(episodeScore(p,1,4).roster.some(c => c.captain),false);
  save({ type:'captain', value:'Tang' },1);
  assert.equal(p.entries[1].captain,'Tang');
  save({ type:'roster', names:['Pakistan','Bjarmia','Herero'] },1);
  assert.equal(p.entries[1].captain,'');
  assert.equal(rosterFor(p,0)[0], 'Tang');
  assert.ok(standings(s,2).find(row => row.id === 'reader').place >= 1);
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
