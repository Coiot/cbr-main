import assert from 'node:assert/strict';
import test from 'node:test';
import { rankingSummary } from '../../src/.vuepress/theme/components/labs/rankingSummary.mjs';

const field = ['Ket', 'Tang', 'Pakistan', 'France', 'Portugal', 'Seychelles'];
const profiles = Object.freeze(field.map((name, i) => Object.freeze({
  name,
  ranks: Object.freeze([
    Object.freeze({ episode: 35, rank: i + 1, to: '/35/' }),
    ...(i < 5 ? [Object.freeze({ episode: 36, rank: 5 - i, to: '/36/' })] : []),
  ]),
})).reverse());
const five = picks => JSON.stringify({ five: picks });
const hidden = { exact: null, shared: null, average: null };
const empty = { total: 6, count: 0, complete: false, ...hidden };

test('missing or unnumbered rounds return null without substituting another episode', () => {
  assert.equal(rankingSummary(profiles, 37, null, true), null);
  assert.equal(rankingSummary(profiles.slice(0, 5), 35, null, true), null);
  assert.equal(rankingSummary([], 0, null, false), null);
});

test('malformed, duplicate and truncated full drafts count as no saved picks', () => {
  for (const raw of [null, '', '{', '{}', 'false', '["Ket"]', JSON.stringify(field.slice(0, 5)),
    five(field), five(['Ket', 'The Ket']), five(['Unknown']), five([null]), five('Tang')]) {
    assert.deepEqual(rankingSummary(profiles, 35, raw, true), empty);
  }
  assert.deepEqual(rankingSummary(profiles, 36, five(['Seychelles']), true), { ...empty, total: 5 });
});

test('partial picks retain their count and reveal no scores after settlement', () => {
  const raw = five(['The Ket', 'Tang', 'France']);
  assert.deepEqual(rankingSummary(profiles, 35, raw, true), { ...empty, count: 3 });
});

test('completed short and full drafts reveal no scores before comparison is allowed', () => {
  for (const settled of [false, undefined, 'false']) {
    for (const [raw, count] of [[five(field.slice(0, 5)), 5], [JSON.stringify(field), 6]]) {
      assert.deepEqual(rankingSummary(profiles, 35, raw, settled), { total: 6, count, complete: true, ...hidden });
    }
  }
});

test('settled results include only aggregate scores for the requested episode and saved order', () => {
  const picks = ['Tang', 'The Ket', 'Pakistan', 'France', 'Seychelles'];
  assert.deepEqual(rankingSummary(profiles, 35, five(picks), true),
    { total: 6, count: 5, complete: true, exact: 2, shared: 4, average: '0.6' });
  assert.deepEqual(rankingSummary(profiles, 35, JSON.stringify([...picks, 'Portugal']), true),
    { total: 6, count: 6, complete: true, exact: 2, shared: 4, average: '0.7' });
  assert.deepEqual(rankingSummary(profiles, 36, JSON.stringify(field.slice(0, 5).reverse()), true),
    { total: 5, count: 5, complete: true, exact: 5, shared: 5, average: '0.0' });
});

test('Exchange results use the submitted ballot even when the private draft has changed or disappeared', () => {
  const mine = field.slice(0,5);
  const poll = { count:2, mine, rows:[field[1],field[0],...field.slice(2)].map((name,i) => ({name,rank:i+1})) };
  for (const raw of [null,JSON.stringify([...field].reverse())]) {
    const result = rankingSummary(profiles,35,raw,true,poll);
    assert.equal(result.count,5);
    assert.deepEqual(result.gaps,{community:'0.40',official:'0.00'});
    assert.equal(rankingSummary(profiles,35,raw,false,poll).gaps,undefined);
    assert.equal(rankingSummary(profiles,35,raw,true,{...poll,count:1}).gaps,undefined);
  }
});
