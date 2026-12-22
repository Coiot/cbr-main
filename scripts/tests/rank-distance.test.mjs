import assert from 'node:assert/strict';
import test from 'node:test';
import { aggregateRankings } from '../../src/shared/communityRankings.mjs';
import { rankDistance, distanceSummary } from '../../src/.vuepress/theme/components/labs/rankDistance.mjs';

const field = Object.freeze(['A','B','C','D','E','F','G']);
const top = Object.freeze(field.slice(0,5));
const ranked = names => names.map((name, i) => ({ name, rank:i + 1 }));
const published = Object.freeze(ranked(field).reverse());
const alternate = Object.freeze(ranked(['B','C','A','D','E','G','F']));

test('weekly distance follows explicit positions even with rows out of order', () => {
  const week = rankDistance(field,published,alternate);
  assert.equal(week.count,7);
  assert.equal(week.full,true);
  assert.deepEqual(week.official,{ average:0, exact:7, shared:5 });
  assert.deepEqual(week.community,{ average:6/7, exact:2, shared:5 });
  assert.deepEqual(week.rows[0],{ name:'A', mine:1, official:1, community:3, officialGap:0, communityGap:2 });
  assert.deepEqual(week.rows[1],{ name:'B', mine:2, official:2, community:1, officialGap:0, communityGap:-1 });
});

test('top five distances use five picks and keep the references’ actual places', () => {
  const week = rankDistance(['G','A','B','C','D'],published,alternate);
  assert.equal(week.count,5);
  assert.equal(week.rows.length,5);
  assert.equal(week.full,false);
  assert.deepEqual(week.official,{ average:10/5, exact:0, shared:4 });
  assert.deepEqual(week.community,{ average:11/5, exact:0, shared:4 });
  assert.equal(week.rows[0].officialGap,6);
  assert.equal(week.rows[4].officialGap,-1);
});

test('shared fifth place counts in top five comparisons without imposing tiebreaks', () => {
  const community = aggregateRankings(field, [field,['A','B','C','D','F','E','G']]);
  const week = rankDistance(['A','B','C','D','F'],published,community);
  assert.deepEqual(week.official,{ average:1/5, exact:4, shared:4 });
  assert.deepEqual(week.community,{ average:0, exact:5, shared:5 });
  assert.equal(week.rows[4].community,5);
  assert.equal(rankDistance(field,published,community).rows[5].communityGap,-1);
});

test('short endgame fields still support full rankings', () => {
  for (const size of [1,3,5]) {
    const names = field.slice(0,size);
    const week = rankDistance(names,ranked(names),ranked(names));
    assert.equal(week.full,true);
    assert.deepEqual(week.official,{ average:0, exact:size, shared:size });
    assert.deepEqual(week.official,week.community);
  }
});

test('invalid personal orders or invalid official fields cannot produce an accuracy score', () => {
  for (const invalid of [null,[],{},field.slice(0,4),field.slice(0,6),['A','A','B','C','D'],
    ['A','B','C','D','X'],['A','B','C','D',null],Array(5)]) {
    assert.equal(rankDistance(invalid,published,alternate),null);
  }
  for (const invalid of [null,[],{},Array(7),published.slice(1),[...published,{name:'A',rank:8}],
    [...published,{name:'H',rank:7}],[...published,{name:'H',rank:9}],ranked([...field,' '])]) {
    assert.equal(rankDistance(field,invalid,alternate),null);
  }
});

test('missing or malformed community results leave only the official comparison', () => {
  const expected = rankDistance(top,published);
  assert.equal(expected.community,null);
  assert.equal(expected.official.average,0);
  assert.ok(expected.rows.every(row => row.community === null && row.communityGap === null));
  for (const invalid of [null,{},[],Array(7),ranked(top),ranked([...field,'H']),ranked([...top,'F','F']),
    ranked([...top,'F','X']),[...ranked(top),{name:'F',rank:5},{name:'G',rank:6}],
    [...ranked(top),{name:'F',rank:6.1},{name:'G',rank:7}]]) {
    assert.deepEqual(rankDistance(top,published,invalid),expected);
  }
});

test('season averages weight each ranked episode equally and compare only matched weeks', () => {
  const weeks = [
    rankDistance(field,published,alternate),
    rankDistance(['B','C','A','D','E'],published,alternate),
    null,
    rankDistance(top,published,published),
    rankDistance(['G','A','B','C','D'],published),
  ];
  assert.deepEqual(distanceSummary(weeks),{
    official:{ average:(4/5 + 2)/4, weeks:4, exact:14, count:22 },
    community:{ average:(6/7)/3, weeks:3, exact:12, count:17 },
    paired:{ weeks:3, official:1, community:1, tied:1 },
  });
});

test('a missing season or source has no average, distinct from a perfect zero', () => {
  const empty = { average:null, weeks:0, exact:0, count:0 };
  const paired = { weeks:0, official:0, community:0, tied:0 };
  assert.deepEqual(distanceSummary([null]),{official:empty,community:empty,paired});
  assert.deepEqual(distanceSummary([rankDistance(top,published)]),{
    official:{average:0,weeks:1,exact:5,count:5}, community:empty, paired,
  });
});
