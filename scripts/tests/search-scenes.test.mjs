import assert from 'node:assert/strict';
import { test } from 'node:test';
import { albumSeason, createSceneSearchHandler, createSceneSearchItems, matchesEpisode,
  parseEpisodeReference, searchHighlights, searchSceneItems } from '../../src/.vuepress/theme/components/nav/search/sceneSearch.mjs';
import { createSceneSearchClient } from '../../src/.vuepress/theme/components/nav/search/sceneSearchClient.mjs';

const episode = '/albums/s5/Episode15/';
const previous = '/albums/s4/Episode15/';
const rankings = '/albums/pr/s5pr15/';
const index = { version: 1, albums: [
  { path: episode, title: 'Episode 15: A long night', sortDate: 5,
    scenes: Array.from({ length: 53 }, (_, i) => ({
      number: i + 1, title: i === 5 ? 'Premature Glazing' : 'Campfires',
      narration: i === 5 ? 'Evening. Dál Riata crossed the river. Morning.' : 'A wide river.',
    })) },
  { path: previous, title: 'Episode 15: An early morning', sortDate: 4,
    scenes: [{ number: 1, title: 'Campfires', narration: 'A wide river.' }] },
  { path: rankings, title: 'Power Rankings: Episode 15', sortDate: 6,
    scenes: [{ number: 1, title: 'Campfires', narration: 'A wide river.' }] },
] };
const items = createSceneSearchItems(index);
const paths = hits => hits.map(item => item.path);

test('season, ranking and installment references point to the right archive route', () => {
  assert.equal(albumSeason(episode), 's5');
  assert.equal(albumSeason(rankings), 's5');
  assert.equal(albumSeason('/albums/pr/pr37/'), 's1');
  assert.equal(albumSeason('/albums/pr/prfinal/'), 's1');
  assert.equal(albumSeason('/albums/mk2/part3/'), 'mk2');
  assert.equal(albumSeason('/albums/others/CBRY/'), 'others');
  assert.equal(albumSeason('/about/'), '');
  assert.ok(matchesEpisode('/albums/pr/pr37/', parseEpisodeReference('S1PR37')));
  assert.ok(matchesEpisode('/albums/s4/Episode41.5/', parseEpisodeReference('S4E41.5')));
  assert.ok(matchesEpisode('/albums/s2/episode20part2/', parseEpisodeReference('s2e20 part 2')));
  assert.ok(!matchesEpisode('/albums/s2/episode20part1/', parseEpisodeReference('s2e20 part 2')));
  assert.ok(matchesEpisode('/albums/s5/Episode0/', parseEpisodeReference('S5E0')));
  assert.equal(parseEpisodeReference('s5e15 map'), null);
  assert.deepEqual(paths(searchSceneItems(items, 'S5PR15 #1')), [rankings + '#scene-1']);
  assert.deepEqual(paths(searchSceneItems(items, 'Episode 15', 100)).length, 54);
});

test('numbered scene shortcuts and first-page scene ordering use reader positions', () => {
  for (const query of ['S5E15 #6', 'S5E15:6', 'S5E15 SC06', 'Season 5 Episode 15 scene 6']) {
    const hits = searchSceneItems(items, query);
    assert.deepEqual(paths(hits), [episode + '#scene-6']);
    assert.equal(hits[0].sceneTitle, 'Premature Glazing');
    assert.equal(hits[0].albumTitle, index.albums[0].title);
    assert.equal(hits[0].sceneNumber, 6);
  }
  assert.deepEqual(searchSceneItems(items, 'S5E15 scene 0'), []);
  assert.deepEqual(searchSceneItems(items, 'S5E15 #54'), []);
  assert.deepEqual(searchSceneItems(items, 'S5E15').map(i => i.sceneNumber), Array.from({ length: 40 }, (_, i) => i + 1));
  assert.deepEqual(paths(searchSceneItems(items, '#6', 40, { episodePath: episode + '#scene-8' })), [episode + '#scene-6']);
});

test('season, episode and spoiler filters apply before ranking titles and narration', () => {
  const hit = [previous + '#scene-1'];
  assert.deepEqual(paths(searchSceneItems(items, 'river', 1, { season: 's4' })), hit);
  assert.deepEqual(paths(searchSceneItems(items, 'river', 40, { season: 'pr' })), [rankings + '#scene-1']);
  assert.deepEqual(paths(searchSceneItems(items, 'river', 1, { episodePath: previous })), hit);
  assert.deepEqual(paths(searchSceneItems(items, 'river', 1, { sceneLimits: { [previous]: 1 } })), hit);
  assert.deepEqual(paths(searchSceneItems(items, 'river', 1, { season: 's5' })), [rankings + '#scene-1']);
  assert.deepEqual(paths(searchSceneItems(items, 'S5E15', 10, { sceneLimits: { [episode]: 1 } })), [episode + '#scene-1']);
  assert.deepEqual(searchSceneItems(items, 'S5E15 #6', 10, { sceneLimits: { [episode]: 5 } }), []);
  assert.deepEqual(searchSceneItems(items, 'river', 10, { sceneLimits: {} }), []);
  assert.deepEqual(searchSceneItems(items, 'Glazing', 10, { season: 's4' }), []);
});

test('typo fallback only checks visible scene titles', () => {
  const corrected = searchSceneItems(items, 'Premature Glaznig');
  assert.deepEqual(paths(corrected), [episode + '#scene-6']);
  assert.deepEqual(searchSceneItems(items, 'Glaznig', 40, { sceneLimits: { [episode]: 5 } }), []);
  assert.deepEqual(searchSceneItems(items, 'crossde'), []);
});

test('highlight chunks retain punctuation, accents and literal markup in the original text', () => {
  const text = '  Da\u0301l Riata, Chang’an <b>Tang</b> & Tang.';
  const chunks = searchHighlights(text, 'Dal changan Tang ang');
  assert.equal(chunks.map(c => c.text).join(''), text);
  assert.deepEqual(chunks.filter(c => c.match).map(c => c.text), ['Da\u0301l', 'Chang’an', 'Tang', 'Tang']);
  assert.deepEqual(searchHighlights('One.', ''), [{ text: 'One.', match: false }]);
  assert.deepEqual(searchHighlights('a+b a+b', 'a+b').filter(c => c.match).map(c => c.text), ['a+b', 'a+b']);
});

test('narration excerpts stay short and contain the match even near the end of a long sentence', () => {
  const narration = 'Earlier. ' + 'They’ve waited '.repeat(45) + 'for Dál Riata. A secret.';
  const data = { version: 1, albums: [{ path: episode, title: 'Episode 15', scenes: [{ title: 'Dál Riata', narration }] }] };
  const [hit] = searchSceneItems(createSceneSearchItems(data), 'Dal Riata');
  assert.ok(hit.snippet.length <= 180);
  assert.match(hit.snippet, /^….*Dál Riata\.$/);
  for (const field of ['narration', 'narrationText', 'searchText']) assert.ok(!(field in hit));
});

test('requesting more scenes reuses the cached index and reports when the last match is included', async () => {
  const responses = [], editions = [];
  const handler = createSceneSearchHandler({
    fetchIndex: async (_, edition) => { editions.push(edition); return index; },
    respond: result => responses.push(result),
  });
  await handler({ id: 1, query: 'S5E15', edition: 's5' });
  await handler({ id: 2, query: 'S5E15', edition: 's5', limit: 80 });
  await handler({ id: 3, query: 'river', edition: 's5', limit: 1, sceneLimits: { [episode]: 1 } });
  await handler({ id: 4, query: 'river', edition: 'pr', episodePath: rankings });
  assert.deepEqual(editions, ['s5', 'pr']);
  assert.deepEqual(responses.map(r => [r.results.length, r.hasMore]), [[40, true], [53, false], [1, false], [1, false]]);
  assert.deepEqual(responses[1].results.slice(0, 40), responses[0].results);
  assert.equal(responses[1].results.at(-1).sceneNumber, 53);
  assert.deepEqual(paths(responses[2].results), [episode + '#scene-1']);
  assert.deepEqual(paths(responses[3].results), [rankings + '#scene-1']);
});

test('client sends plain worker scope settings and exposes pagination state', () => {
  let request, response, fire;
  const worker = { postMessage: message => { request = structuredClone(message); }, terminate() {} };
  const client = createSceneSearchClient({
    createWorker: () => worker, onState() {}, setTimer: fn => { fire = fn; },
    onResults: (...args) => { response = args; },
  });
  const options = { limit: 60, season: 's5', episodePath: episode, sceneLimits: new Proxy({ [episode]: 12 }, {}) };
  client.search('river', 'manifest', 's5', options);
  fire();
  assert.deepEqual(request, { id: 1, query: 'river', manifestUrl: 'manifest', edition: 's5', ...options });
  worker.onmessage({ data: { id: 1, query: 'river', results: [], hasMore: true } });
  assert.deepEqual(response, [[], 'river', true]);
  client.dispose();
});
