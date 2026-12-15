import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getEdition } from '../../src/.vuepress/data/editions.js';
import { compareOrder, rankKey, restoreOrder } from '../../src/.vuepress/theme/components/labs/rankings.mjs';

test('drafts keep all 61 competitors across the early Season 5 spelling changes', () => {
  const roster = getEdition('s5').competitors.map(c => c.name);
  let draft = roster.slice().reverse();
  for (const episode of [0, 1, 2]) {
    const { scenes } = JSON.parse(readFileSync('public/data/albums/pr/s5pr' + episode + '.json', 'utf8'));
    const names = scenes.map(scene => scene.scene_title.trim());
    const next = restoreOrder(JSON.stringify(draft), names);
    assert.equal(next.length, 61);
    assert.deepEqual(next.map(rankKey), draft.map(rankKey));
    assert.deepEqual(new Set(next), new Set(names));
    draft = next;
  }
});

test('corrupt, incomplete, unknown and duplicate rankings cannot replace the roster', () => {
  const names = ['Ket', 'Tang'];
  for (const raw of [null, '{', '{}', '["Ket"]', '["Tang","Other"]', '["Ket","The Ket"]', '[null,"Tang"]']) {
    assert.equal(restoreOrder(raw, names), null);
  }
});

test('comparison uses the whole list and counts gaps in either direction', () => {
  const official = ['A', 'B', 'C', 'D'];
  const stats = compareOrder(['C', 'B', 'D', 'A'], official);
  assert.equal(stats.ranks.get('A'), 1);
  assert.equal(stats.biggest, 'A');
  assert.equal(stats.gap, 3);
  assert.equal(stats.average, '1.5');
  assert.equal(stats.exact, 1);
  assert.equal(compareOrder(official, official).gap, 0);
});
