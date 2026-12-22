import assert from 'node:assert/strict';
import test from 'node:test';
import { aggregateRankings, comparisonSeries, validRankingOrder } from '../../src/shared/communityRankings.mjs';

const field = Object.freeze(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
const five = Object.freeze(field.slice(0, 5));

test('no submissions leave the board empty, even when the field has a clear order', () => {
  assert.deepEqual(aggregateRankings(field, []), []);
  assert.deepEqual(aggregateRankings([], []), []);
  assert.deepEqual(aggregateRankings(['Tang'], [['Tang']]),
    [{ name:'Tang', rank:1, average:1, score:100, firsts:1 }]);
});

test('only distinct eligible names in a full field or a complete top five count', () => {
  assert.ok(validRankingOrder(field, five));
  assert.ok(validRankingOrder(field, field));
  assert.ok(validRankingOrder(['Tang', 'France'], ['France', 'Tang']));
  for (const order of [null, 'ABCDE', [], { five }, field.slice(0, 4), field.slice(1),
    ['A', 'B', 'C', 'D', 'D'], ['A', 'B', 'C', 'D', 'X'], ['A', 'B', 'C', 'D', null],
    ['A', 'B', 'C', 'D', , 'F', 'G'], [...five, 'F', 'A'], [...field, 'X']]) {
    assert.equal(validRankingOrder(field, order), false);
    assert.throws(() => aggregateRankings(field, [five, order]), TypeError);
  }
  for (const invalid of [null, 'ABC', ['A', 'A'], ['  '], [null]]) {
    assert.equal(validRankingOrder(invalid, five), false);
    assert.throws(() => aggregateRankings(invalid, [five]), TypeError);
  }
  assert.equal(validRankingOrder([], []), false);
  assert.throws(() => aggregateRankings(field, 'ABCDE'), TypeError);
});

test('a top five shares unassigned places, preserving the full ballot weight', () => {
  const rows = aggregateRankings(field, [five]);
  assert.deepEqual(rows.slice(5), [
    { name:'F', rank:6, average:6.5, score:8.33, firsts:0 },
    { name:'G', rank:6, average:6.5, score:8.33, firsts:0 },
  ]);
  assert.equal(rows.reduce((sum, row) => sum + row.average, 0), 28);
  assert.equal(aggregateRankings(field, [field]).at(-1).score, 0);
});

test('full orders and top fives contribute equally, regardless of field or submission order', () => {
  const full = Object.freeze(['G', 'F', ...five]);
  const rows = aggregateRankings(field, Object.freeze([full, five]));
  assert.deepEqual(rows, [
    { name:'A', rank:1, average:2, score:83.33, firsts:1 },
    { name:'B', rank:2, average:3, score:66.67, firsts:0 },
    { name:'G', rank:3, average:3.75, score:54.17, firsts:1 },
    { name:'C', rank:4, average:4, score:50, firsts:0 },
    { name:'F', rank:5, average:4.25, score:45.83, firsts:0 },
    { name:'D', rank:6, average:5, score:33.33, firsts:0 },
    { name:'E', rank:7, average:6, score:16.67, firsts:0 },
  ]);
  assert.deepEqual(aggregateRankings([...field].reverse(), [five, full]), rows);
});

test('ties share a competition rank, including when first-place vote counts differ', () => {
  const voters = [['Tang', 'Portugal', 'France', 'Ket'], ['France', 'Portugal', 'Tang', 'Ket']];
  const rows = aggregateRankings(voters[0], voters);
  assert.deepEqual(rows.map(({ name, rank, firsts }) => [name, rank, firsts]), [
    ['France', 1, 1], ['Portugal', 1, 0], ['Tang', 1, 1], ['Ket', 4, 0],
  ]);
});

test('identical rounded scores and averages do not force a tie', () => {
  const roster = Array.from({ length:61 }, (_, i) => 'Civ ' + i);
  const a = roster.slice(0, 5), b = [a[1], a[0], ...a.slice(2)];
  const [first, second] = aggregateRankings(roster, Array.from({ length:501 }, (_, i) => i % 2 ? a : b));
  assert.equal(first.score, second.score);
  assert.equal(first.average, second.average);
  assert.deepEqual([first.name, first.rank, first.firsts], ['Civ 1', 1, 251]);
  assert.deepEqual([second.name, second.rank, second.firsts], ['Civ 0', 2, 250]);
});

test('season history follows the requested weeks and preserves independent gaps and zero scores', () => {
  const voted = aggregateRankings(['A', 'B'], [['A', 'B']]);
  const rounds = Object.freeze([
    { episode:10, count:3, rows:aggregateRankings(['A'], [['A'], ['A'], ['A']]) },
    { episode:3, count:1, rows:voted },
    { episode:0, count:0, rows:[] },
    { episode:1, count:1, rows:voted },
    { episode:2, count:4, rows:[] },
  ]);
  const published = new Map([
    [0, [{ name:'B', rank:1 }]], [1, [{ name:'B', rank:1 }, { name:'A', rank:2 }]],
    [2, [{ name:'B', rank:2 }]], [10, [{ name:'A', rank:1 }]], [11, [{ name:'B', rank:3 }]],
  ]);
  assert.deepEqual(comparisonSeries(rounds, published, 'B'), [
    { episode:0, community:null, official:1, score:null, count:0 },
    { episode:1, community:2, official:1, score:0, count:1 },
    { episode:2, community:null, official:2, score:null, count:4 },
    { episode:3, community:2, official:null, score:0, count:1 },
    { episode:10, community:null, official:null, score:null, count:3 },
  ]);
  assert.deepEqual(comparisonSeries([], published, 'B'), []);
});
