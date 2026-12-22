import assert from 'node:assert/strict';
import test from 'node:test';
import { aggregateRankings } from '../../src/shared/communityRankings.mjs';
import {
  closer, distancePoints, gapLabel, personalRanking, rankingHistory,
} from '../../src/.vuepress/theme/components/labs/rankingRecord.mjs';

const field = ['Tang','Portugal','France','Pakistan','Herero','Bjarmia','Seychelles'];
const five = [field[1],field[0],...field.slice(2,5)];
const official = field.map((name,i) => ({ name, rank:i + 1 }));
const rounds = (...episodes) => new Map(episodes.map(n => [n,official]));
const draft = JSON.stringify(field);
const shortlist = JSON.stringify({ five });
const partial = JSON.stringify({ five:five.slice(0,3) });
function poll(episode, mine = null, others = [five], status = 'open') {
  const ballots = mine ? [mine,...others] : others;
  return { episode, status, mine, count:ballots.length, rows:aggregateRankings(field,ballots) };
}

test('the submitted top five stays in history through private edits and can be compared to the draft', () => {
  const vote = poll(12,five);
  const saved = personalRanking(official,vote,field);
  assert.ok(saved.submitted && saved.differs);
  assert.deepEqual(saved.order,five);
  assert.equal(saved.result.count,5);
  assert.equal(saved.result.official.average,2/5);
  assert.equal(saved.result.community.average,0);
  assert.equal(closer(saved.result),'Community');

  const preview = personalRanking(official,vote,field,true);
  assert.ok(!preview.submitted && preview.differs);
  assert.equal(preview.result.count,7);
  assert.equal(preview.result.official.average,0);
  assert.equal(closer(preview.result),'Power rankers');
  assert.equal(personalRanking(official,vote,five,true).differs,false);
  assert.equal(personalRanking(official,vote,five.slice(0,3),true).submitted,true);

  const [week] = rankingHistory(rounds(12),{ rounds:[vote] },{12:draft},0);
  assert.ok(week.submitted && !week.full && !week.incomplete);
  assert.equal(week.count,5);
  assert.deepEqual(week.result,saved.result);
});

test('an identical ballot stays submitted and withdrawing returns history to the private order', () => {
  const shared = personalRanking(official,poll(0,field,[field]),field,true);
  assert.ok(shared.submitted && !shared.differs);
  assert.equal(closer(shared.result),'Tie');
  const [week] = rankingHistory(rounds(0),{ rounds:[poll(0)] },{0:draft},0);
  assert.ok(week.full && !week.submitted && !week.alone);
  assert.equal(week.result.official.exact,7);
  assert.equal(week.result.community.exact,4); // Sixth and seventh share community rank six.
  assert.deepEqual(week.to,{ path:'/labs/my-power-rankings/',query:{episode:0,view:'compare'} });
});

test('a sole voter gets a ranker score but no artificial perfect community result', () => {
  const vote = poll(4,five,[]);
  const [week] = rankingHistory(rounds(4),{rounds:[vote]},{},0);
  assert.ok(week.alone && week.submitted);
  assert.equal(week.result.official.average,0.4);
  assert.equal(week.result.community,null);
  assert.equal(closer(week.result),null);
  assert.ok(week.result.rows.every(row => row.community === null && row.communityGap === null));
  assert.equal(personalRanking(official,vote,field,true).result.community,null);

  // One ballot from somebody else is still a valid community reference.
  const visitor = personalRanking(official,poll(4),five);
  assert.ok(!visitor.alone && !visitor.submitted);
  assert.equal(visitor.result.community.average,0);
  assert.equal(personalRanking(official,poll(4,null,[]),five).result.community,null);
});

test('private incomplete picks resume without a score and invalid or absent picks never count', () => {
  const drafts = {0:partial, 1:'{', 2:JSON.stringify(five), 3:JSON.stringify({five:[...five.slice(0,4),five[0]]})};
  const archive = rounds(0,1,2,3,4);
  assert.deepEqual(rankingHistory(archive,null,drafts,4),[]);
  const history = rankingHistory(archive,{rounds:[poll(4)]},drafts,4);
  assert.equal(history.length,1);
  const [unfinished] = history;
  assert.ok(unfinished.incomplete && !unfinished.pending && !unfinished.submitted);
  assert.equal(unfinished.count,3);
  assert.equal(unfinished.result,null);
  assert.deepEqual(unfinished.to.query,{episode:0,view:'resume'});
  assert.deepEqual(distancePoints(history),[]);
  assert.equal(personalRanking(official,poll(3),five.slice(0,3)),null);
});

test('the chart spans scored weeks only, leaving skipped, unfinished and unscored comparisons blank', () => {
  const votes = {rounds:[poll(0),poll(1),poll(3,field,[]),poll(4)]};
  const history = rankingHistory(rounds(3,0,2,4,1,5),votes,{0:shortlist,2:partial,4:draft,5:partial},0);
  assert.deepEqual(history.map(week => week.episode),[5,4,3,2,0]);
  assert.deepEqual(distancePoints(history),[
    {episode:0,community:0,official:0.4},
    {episode:1,community:null,official:null},
    {episode:2,community:null,official:null},
    {episode:3,community:null,official:0},
    {episode:4,community:3/7,official:0},
  ]);
  assert.equal(gapLabel(0),'0.00');
  assert.equal(gapLabel(null),'—');
  assert.equal(gapLabel(3/7),'0.43');
});

test('the two replay episodes wait for their own voting windows before revealing either comparison', () => {
  const votes = {rounds:[poll(35),poll(36,five)]};
  for (const stage of [0,1,2,3,4,7]) {
    const history = rankingHistory(rounds(34,35,36),votes,{34:draft,35:shortlist},stage);
    for (const week of history) {
      const pending = week.episode === 35 ? stage < 2 : week.episode === 36 && stage < 4;
      assert.equal(week.pending,pending);
      assert.equal(week.to.query.replay,week.episode === 34 ? undefined : '1');
      assert.equal(week.to.query.view,pending ? 'resume' : 'compare');
      if (pending) assert.equal(week.result,null);
      else assert.ok(week.result?.official);
    }
    assert.deepEqual(distancePoints(history).map(p => p.episode),
      stage < 2 ? [34] : stage < 4 ? [34,35] : [34,35,36]);
  }
});

test('scheduled polls follow the server even if the reader advances the replay or the response includes early ranks', () => {
  const votes = {scheduled:true,rounds:[poll(34,field,[five],'pending'),poll(35,five),poll(36,five,[five],'closed')]};
  for (const stage of [0,7]) {
    const history = rankingHistory(rounds(33,34,35,36),votes,{33:draft},stage);
    const [closed,...unpublished] = history;
    assert.ok(!closed.pending && closed.result?.community);
    assert.deepEqual(closed.to.query,{episode:36,view:'compare'});
    assert.deepEqual(unpublished.map(r => r.episode),[35,34,33]);
    for (const week of unpublished) {
      assert.ok(week.pending);
      assert.equal(week.result,null);
      assert.deepEqual(week.to.query,{episode:week.episode,view:'resume'});
    }
    assert.deepEqual(distancePoints(history),[{episode:36,community:0,official:0.4}]);
  }
});
