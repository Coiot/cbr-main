import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import yaml from 'yaml-front-matter';
import { historyAlbum, historyVocabulary } from '../season5-history.mjs';
import { compileHistoryVocabulary, defaultHistoryThrough, historyEpisodeAssets, historyEpisodes }
  from '../../src/.vuepress/theme/components/nav/search/historySearch.mjs';
import { createSceneSearchHandler, createSceneSearchItems, searchHistoryItems }
  from '../../src/.vuepress/theme/components/nav/search/sceneSearch.mjs';

const pathFor = episode => `/albums/s5/Episode${episode}/`;
const albums = [0, 40, 41, 42].map(episode => {
  const { title, scenes } = yaml.loadFront(readFileSync(`src${pathFor(episode).slice(0, -1)}.md`, 'utf8'));
  return historyAlbum({ path: pathFor(episode), title, sortDate: episode }, episode, scenes);
});
const items = createSceneSearchItems({ version: 1, albums });
const vocabulary = compileHistoryVocabulary(historyVocabulary);
const search = (query, historyThrough, sceneLimits) =>
  searchHistoryItems(items, query, 8, { historyThrough, sceneLimits, vocabulary });

test('History finds a narration passage by question and uses the exact reader anchor', () => {
  const [captured] = search('Who seized Kellog?', 40);
  assert.equal(captured.path, pathFor(40) + '#scene-43');
  assert.match(captured.snippet, /Bjarmia captures the Ket capital of Kellog/);
  assert.ok(!('historyIndex' in captured));
  assert.ok(search('New South Wales', 40).some(match => /\bNSW\b/i.test(match.snippet)));
  assert.ok(search('voted roster', 0).every(item => item.albumPath === pathFor(0)));
  assert.ok(search('voted roster', 0).some(item => item.path === pathFor(0) + '#scene-1'));
  assert.equal(search('Who captured Kellog in Episode 40?', 41)[0].path, pathFor(40) + '#scene-43');
  assert.deepEqual(search('Who captured Kellog in Episode 40?', 39), []);
});

test('the season outcome is withheld until the exact eligible finale scene', () => {
  const question = 'Who won Season 5?';
  assert.deepEqual(search(question, 40), []);
  assert.deepEqual(search(question, 41), []);
  assert.deepEqual(search(question, 42, { [pathFor(42)]: 196 }), []);
  const results = search(question, 42, { [pathFor(42)]: 197 });
  assert.deepEqual(results.map(item => item.path), [pathFor(42) + '#scene-197']);
  assert.match(results[0].snippet, /Bjarmia is victorious/);
  assert.equal(search(question, 42)[0].path, pathFor(42) + '#scene-197');
  assert.equal(search('S5E42 #197', 42)[0].path, pathFor(42) + '#scene-197');
  assert.deepEqual(search('S5E42 #197', 41), []);
  assert.deepEqual(search('S5E42 #197', 42, { [pathFor(42)]: 196 }), []);
  assert.deepEqual(search('Who seized Kellog?', null), []);
});

test('History archive requests omit episodes past the explicit and saved limits', () => {
  const entries = albums.map(({ path }) => ({ path, episode: Number(path.match(/Episode(\d+)/)[1]) }));
  assert.deepEqual(historyEpisodeAssets(entries, 41).map(entry => entry.episode), [0, 40, 41]);
  assert.deepEqual(historyEpisodeAssets(entries, 41, { [pathFor(40)]: 8, [pathFor(42)]: 197 })
    .map(entry => entry.episode), [40]);
  assert.deepEqual(historyEpisodeAssets(entries, undefined), []);
});

test('the default cutoff uses the last fully read episode and includes Episode 0', () => {
  const entries = historyEpisodes([
    ...albums.map(({ path, scenes }) => ({ path, frontmatter: { scene_count: scenes.length } })),
    { path: '/albums/pr/s5pr42/', frontmatter: { scene_count: 24 } },
  ]);
  assert.deepEqual(entries.map(entry => entry.episode), [0, 40, 41, 42]);
  assert.equal(defaultHistoryThrough(entries, {}), 0);
  assert.equal(defaultHistoryThrough(entries, { [pathFor(40)]: 74, [pathFor(41)]: 10 }), 40);
});

test('a slow wider History result cannot replace a newer request with a lower cutoff', async () => {
  let finishWide;
  const responses = [];
  const handler = createSceneSearchHandler({
    fetchHistory: async (_, through) => {
      if (through === 42) await new Promise(resolve => { finishWide = resolve; });
      return { items, vocabulary };
    },
    respond: response => responses.push(response),
  });
  const wide = handler({ id: 1, query: 'Who won Season 5?', historyThrough: 42 });
  await handler({ id: 2, query: 'Who won Season 5?', historyThrough: 41 });
  finishWide();
  await wide;
  assert.deepEqual(responses, [{ id: 2, query: 'Who won Season 5?', results: [], hasMore: false, historyThrough: 41 }]);
});
