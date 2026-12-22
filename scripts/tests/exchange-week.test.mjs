import assert from 'node:assert/strict';
import test from 'node:test';
import { exchangeWeek, rankingStory } from '../../src/.vuepress/theme/components/market/exchangeWeek.mjs';
import { applyAction, draftDay, newSeason, timeAt } from '../../src/.vuepress/theme/components/communitySeason/seasonGame.mjs';
import { draftForm, draftOptions, recommendTeam } from '../../src/.vuepress/theme/components/communitySeason/draftRoster.mjs';
import { activeReader } from '../../src/.vuepress/theme/components/communitySeason/week.mjs';
import { aggregateRankings } from '../../src/shared/communityRankings.mjs';

const score = (week, id) => week.scores.find(a => a.id === id);
const byStage = (season, stage, options) => exchangeWeek({
  season, now:(stage ? timeAt(season,stage-1) : season.start) - season.offset, ...options,
});
const current = {
  target:'5', open:true, cutoff:3000,
  key:'current', markets:[{number:4,question:'First?'},{number:9,question:'Second?'}], picks:{4:'No',8:'Yes'},
};
const settled = {
  target:'3', results:[{ outcome:'Yes' },{ outcome:'Void' }],
  markets:current.markets, picks:{4:'No',9:'Yes'},
};

test('Home offers one stable free pick with no task meter, mandatory team or duplicate trading step', () => {
  const trade = { episode:35, holdings:1, shares:3,featured:{id:'A',question:'Replay?',replay:0} };
  const week = exchangeWeek({ slate:{season:6,current},trade,now:1 });
  assert.equal(week.feature,'prediction');
  assert.equal(week.pick.question,'First?');
  assert.equal(week.pick.pick,'No');
  assert.equal(week.pick.deadline,3000);
  assert.equal(week.fantasy,undefined);
  assert.equal(week.join.query.activity,'fantasy');
  assert.equal(week.total,undefined);
  assert.equal(week.activities,undefined);
  assert.equal(week.rankings.episode,34);
  const local = exchangeWeek({trade});
  assert.equal(local.pick.local,true);
  assert.match(local.pick.to,/view=trading&market=A&replay=0/);
  assert.equal(exchangeWeek().feature,'quiet');
});

test('locked, pending, settled and replay markets keep separate outcomes', () => {
  const slate = { season:6, current:{ ...current,open:false }, previous:{ target:'4', results:null }, history:[settled] };
  const week = exchangeWeek({ slate, trade:{ episode:36,lastEpisode:35,profit:0,picksPlayed:3,picksCorrect:2 } });
  assert.equal(week.pick,undefined);
  assert.equal(week.pending,'4');
  assert.equal(week.locked,'5');
  assert.equal(score(week,'markets').value,'0/1');
  assert.match(score(week,'markets').detail,/1 void/);
  assert.match(score(week,'markets').to,/view=results&episode=3$/);
  assert.equal(score(week,'trading').value,'2/3');
  assert.match(score(week,'trading').detail,/0 credits/);
  assert.match(score(week,'trading').to,/section=payouts/);
  const noPicks = exchangeWeek({ slate:{ ...slate,previous:{ ...settled,picks:{} } } });
  assert.equal(noPicks.scores.length,0);
  assert.equal(exchangeWeek({slate:{previous:{ ...settled,picks:{9:'Yes'} }}}).scores[0].value,'Void');
});

test('one scheduled story carries trade results independently of free pick accuracy', () => {
  const markets = [{number:4,trade:{traded:true,net:25}},{number:9,trade:{traded:true,net:-10}}];
  const recap = picks => exchangeWeek({ slate:{ season:6,current:{...current,markets},previous:{...settled,markets,picks} } });
  const week = recap({4:'No',9:'Yes'});
  assert.equal(week.pick.canTrade,true);
  assert.equal(week.pick.to,'/labs/prediction-market/?view=markets#question-4');
  assert.equal(score(week,'markets').value,'0/1');
  assert.equal(score(week,'markets').detail,'Correct picks, 1 void, +15 credits');
  assert.equal(score(recap({}),'markets').value,'+15 credits');
  markets[0].trade.net = 10;
  assert.equal(score(recap({}),'markets').value,'0 credits');
  assert.equal(exchangeWeek({slate:{previous:{...settled,markets,results:null}}}).scores.length,0);
});

const field = ['Tang','Pakistan','Bjarmia','Seychelles','Herero','Scythia'];
const published = field.map((name,i) => ({name,rank:i+1}));
const official = new Map([33,34,35,36].map(n => [n,published]));
const ballot = [field[1],field[0],...field.slice(2)];
function poll(episode,mine=ballot,status='open') {
  return { episode,status,count:mine ? 2 : 1,mine,rows:aggregateRankings(field,mine ? [mine,ballot] : [ballot]) };
}
const votes = { scheduled:false,rounds:[33,34,35,36].map(n=>poll(n)) };
const options = { slate:{season:6,current},official,votes };

test('the weekly lead rotates through voting, comparisons, fantasy draft day and the next prediction', () => {
  const season = newSeason(100);
  season.offset = 70000;
  assert.equal(byStage(season,0,options).feature,'prediction');
  const voting = byStage(season,1,options);
  assert.equal(voting.feature,'vote');
  assert.equal(voting.vote.saved,false);
  assert.equal(voting.deadline,timeAt(season,1)-season.offset);
  assert.equal(voting.story.episode,34);
  assert.equal(voting.rankings.episode,35);
  assert.equal(voting.rankings.editing,true);
  applyAction(season,'reader',{type:'ballot',key:'mvp',value:'Bjarmia'},timeAt(season,0));
  assert.equal(byStage(season,1,options).vote.saved,true);
  const next = byStage(season,2,options);
  assert.equal(next.feature,'results');
  assert.equal(next.rankings.editing,false);
  assert.equal(next.story.episode,35);
  assert.equal(next.nextChange,timeAt(season,1)-season.offset+86400000);
  assert.equal(next.winner.names[0],'Bjarmia');
  assert.equal(score(next,'ballot').value,'Bjarmia');
  const draft = exchangeWeek({...options,season,now:next.nextChange});
  assert.equal(draft.feature,'fantasy');
  assert.equal(draft.nextChange,next.nextChange + 86400000);
  assert.equal(draft.deadline,timeAt(season,2)-season.offset);
  assert.equal(draft.pick.to,next.pick.to);
  assert.equal(draft.pick.pick,'No');
  assert.equal(exchangeWeek({...options,season,now:draft.nextChange}).feature,'prediction');
  assert.equal(byStage(season,3,options).vote.index,1);
  assert.equal(byStage(season,3,options).vote.saved,false);
  assert.equal(byStage(season,3,options).finale,undefined);
  for (const stage of [4,5,6,7]) {
    const last = byStage(season,stage,options);
    assert.equal(last.feature,stage === 7 ? 'prediction' : 'finale');
    assert.equal(byStage(season,stage).feature,'finale');
    assert.equal(last.finale.awards.query.activity,'awards');
    assert.equal(last.finale.recap.query.activity,'recap');
    assert.equal(last.join,undefined);
  }
});

test('draft day starts without rankings, lets readers join during the season and keeps picks open afterwards', () => {
  const season = newSeason(100);
  const day = draftDay(season,1);
  const vote = byStage(season,1);
  assert.equal(vote.join,undefined);
  assert.equal(vote.followDraft.query.episode,35);
  assert.equal(vote.followDraft.query.activity,'fantasy');
  assert.equal(draftDay(season,0),null);
  const noBoard = {season,slate:options.slate, votes:{scheduled:true,rounds:[]}};
  const early = exchangeWeek({...noBoard, now:day.start-1});
  assert.equal(early.feature,'prediction');
  assert.equal(early.nextChange,day.start);
  const week = exchangeWeek({...noBoard,now:day.start});
  assert.equal(week.feature,'fantasy');
  assert.equal(week.join.query.episode,36);
  assert.equal(week.fantasy,undefined);
  const index = week.index;
  const names = recommendTeam(draftOptions(index,[],[]), index, draftForm(index,week.stage));
  applyAction(season,'reader',{type:'roster',index,names},day.start);
  applyAction(season,'reader',{type:'captain',index,value:names[0]},day.start);
  const saved = exchangeWeek({...noBoard,now:day.end-1});
  assert.equal(saved.feature,'fantasy');
  assert.equal(saved.fantasy.captain,names[0]);
  assert.equal(saved.join,undefined);
  assert.equal(saved.fantasy.returning,false);
  assert.equal(score(saved,'fantasy'),undefined);
  assert.equal(saved.nextChange,day.end);
  const hidden = exchangeWeek({...noBoard,now:day.start,concealed:true});
  assert.equal(hidden.feature,'hidden');
  for (const key of ['fantasy','join','pick','followDraft']) assert.equal(hidden[key],undefined);
  const later = exchangeWeek({...noBoard,now:day.end});
  assert.equal(later.feature,'prediction');
  assert.equal(later.fantasy.captain,names[0]);
  assert.equal(later.nextChange,undefined);
  applyAction(season,'reader',{type:'captain',index,value:''},day.end);
  assert.throws(() => applyAction(season,'reader',{type:'captain',index,value:names[1]},later.deadline),/locked/);
});

test('the replay schedule advances only from published comparisons to draft day without locking teams', () => {
  const season = newSeason(500);
  const jump = {type:'draftDay', index:1};
  const team = ['Tang','Bjarmia','Herero'];
  applyAction(season,'reader',{type:'roster',names:team},season.start);
  assert.throws(() => applyAction(season,'reader',jump,season.start),/already moved/);
  assert.throws(() => applyAction(season,'reader',jump,timeAt(season,0)),/already moved/);
  const now = timeAt(season,1);
  applyAction(season,'reader',jump,now);
  const draft = exchangeWeek({season,now});
  assert.equal(draft.feature,'fantasy');
  assert.equal(draft.stage,2);
  assert.equal(draft.fantasy.returning,true);
  assert.equal(draft.fantasy.swapped,false);
  assert.deepEqual(draft.fantasy.team,team);
  assert.equal(draft.deadline,now+3*86400000);
  assert.throws(() => applyAction(season,'reader',jump,now),/already moved/);
  applyAction(season,'reader',{type:'roster',index:1,names:['Tang','Bjarmia','Portugal']},now);
  assert.equal(exchangeWeek({season,now}).fantasy.swapped,true);
  applyAction(season,'reader',{type:'advance',from:2},now);
  assert.equal(exchangeWeek({season,now}).feature,'vote');
});

test('a single draft opts a reader into a season of team reminders and personal scores', () => {
  const season = newSeason(100);
  assert.ok(byStage(season,0).join);
  assert.equal(byStage(season,1).fantasy,undefined);
  assert.equal(byStage(season,2).fantasy,undefined);
  applyAction(season,'reader',{type:'roster',names:['Tang','Bjarmia','Herero']},100);
  applyAction(season,'reader',{type:'captain',value:'Bjarmia'},100);
  const before = JSON.stringify(season);
  assert.equal(byStage(season,0).join,undefined);
  assert.equal(byStage(season,0).fantasy.captain,'Bjarmia');
  assert.equal(byStage(season,1).fantasy.team.length,3);
  assert.equal(byStage(season,2).fantasy.to.query.episode,36);
  assert.equal(score(byStage(season,2),'fantasy').episode,35);
  assert.equal(score(byStage(season,3),'fantasy').civ,'Bjarmia');
  assert.equal(score(byStage(season,4),'fantasy').episode,36);
  assert.equal(JSON.stringify(season),before);
});

test('spoilers, offline markets and unreadable replay data do not expose results or block independent play', () => {
  const season = newSeason(100);
  applyAction(season,'reader',{type:'roster',names:['Tang','Bjarmia','Herero']},100);
  const hidden = byStage(season,3,{ ...options,concealed:true });
  assert.equal(hidden.feature,'hidden');
  assert.deepEqual(hidden.scores,[]);
  for (const key of ['story','community','pick','fantasy','vote','winner']) assert.equal(hidden[key],undefined);
  const offline = byStage(season,3,{ ...options,offline:true });
  assert.equal(offline.pick,undefined);
  assert.equal(offline.feature,'vote');
  assert.equal(exchangeWeek({ ...options,damaged:true }).feature,'prediction');
});

test('Home follows the selected replay reader in this tab and verifies accounts before showing results', () => {
  const season = newSeason(80);
  const storage = (id,start = season.start) => ({ getItem:() => JSON.stringify({id,start}) });
  applyAction(season,'mapper',{type:'roster',names:['Tang','Bjarmia','Herero']},80);
  const reader = activeReader(season,null,storage('mapper'));
  assert.equal(reader,'mapper');
  assert.equal(byStage(season,0,{reader}).fantasy.team.length,3);
  assert.equal(byStage(season,0).fantasy,undefined);
  assert.ok(score(byStage(season,2,{reader}),'fantasy'));
  assert.equal(score(byStage(season,2),'fantasy'),undefined);
  assert.equal(activeReader(season,null,storage('mapper',40)),'reader');
  assert.equal(activeReader(season,null,storage('sample-1')),'reader');
  season.players['account:test'] = season.players.mapper;
  assert.equal(activeReader(season,null,storage('account:test')),'reader');
  assert.equal(activeReader(season,'other',storage('account:test')),'reader');
  assert.equal(activeReader(season,'test',storage('account:test')),'account:test');
  assert.equal(activeReader(season,'test',storage('mapper')),'account:test');
  assert.equal(activeReader(season,'test',{getItem(){throw Error();}}),'account:test');
});


test('a published comparison reports real consecutive weeks, exact gaps and the biggest difference', () => {
  const season = newSeason(100);
  const week = byStage(season,2,options);
  assert.equal(week.community.leader,'Pakistan');
  assert.equal(week.community.official,'Tang');
  assert.equal(week.story.match,'Community');
  assert.equal(week.story.run,3);
  assert.equal(week.story.biggest,'Pakistan');
  assert.equal(week.story.gap,1);
  assert.equal(week.story.community,'0.00');
  assert.equal(week.story.official,'0.33');
  assert.deepEqual(week.story.to.query,{episode:35,view:'compare',replay:'1'});
  const skipped = byStage(season,2,{official,votes:{rounds:[poll(33),poll(35)]}});
  assert.equal(skipped.story.run,1);
  const only = byStage(season,2,{official,votes:{rounds:[{...poll(35),count:1}]}});
  assert.equal(only.story.community,'—');
  assert.equal(only.story.match,null);
  assert.equal(only.story.run,0);
  assert.equal(rankingStory([],35),null);
});

test('scheduled rankings use server status, including private drafts and separate open episodes', () => {
  const season = newSeason(100);
  const votes = {scheduled:true, rounds:[poll(33,null,'closed'),poll(34,null),poll(35,ballot,'pending')]};
  const drafts = {33:JSON.stringify(field),34:JSON.stringify(field)};
  const week = byStage(season,3,{votes,official,drafts});
  assert.equal(week.story.episode,33);
  assert.equal(week.story.match,'Power rankers');
  assert.equal(week.rankings.episode,34);
  assert.equal(week.rankings.submitted,false);
  assert.equal(week.rankings.to.query.replay,undefined);
  assert.equal(week.story.to.query.replay,undefined);
  votes.rounds[0].status='open';
  assert.equal(byStage(season,3,{votes,official,drafts}).story,undefined);
});
