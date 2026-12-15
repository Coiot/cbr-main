import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadSpotlightCatalog } from '../../src/.vuepress/theme/components/spotlight/spotlightData.mjs';
import { buildDiscovery, eligibleEpisodes, readFilters, spotlightIndexes } from '../../src/.vuepress/theme/components/spotlight/spotlightModel.mjs';

const episode = (season, number) => ({ path: `/albums/${season}/Episode${number}/`, title: `Episode ${number}`, date: '2025-01-01' });
const albums = [episode('s4', 1), episode('s5', 0), episode('s5', 1), { path: '/albums/pr/s5pr1/', pr: 'S5' }];
const index = albums.map(({ path }) => ({ path, title: 'Unneeded album metadata', scenes: [{ number: 1, title: 'A scene', previewUrl: 'preview.jpg' }] }));
const split = spotlightIndexes(index);
const spotlight = { s4: 'spotlight/s4-hash.json', s5: 'spotlight/s5-hash.json' };
const base = '/site/data/albums/';
const json = data => ({ ok: true, json: async () => data });
async function fixture(respond, manifest = spotlight) {
  const requests = [];
  const catalog = await loadSpotlightCatalog(path => '/site' + path, async url => {
    requests.push(url);
    return url === base + 'index.json' ? json({ albums, spotlight: manifest }) : respond(url);
  });
  return { catalog, requests };
}

test('Spotlight deep links fetch only the requested season and reuse previous previews', async () => {
  assert.deepEqual([...split.keys()], ['s4', 's5']);
  assert.deepEqual(Object.keys(split.get('s4')[0]), ['path', 'scenes']);
  const { catalog, requests } = await fixture(url => json({ albums: split.get(url.includes('s4-') ? 's4' : 's5') }));
  assert.deepEqual(requests, [base + 'index.json']);
  const filters = readFilters({ season: 's4', through: '1', mood: 'funny', view: 'favourites' }, catalog.episodes);
  assert.deepEqual(filters, { season: 's4', through: '1', mood: 'funny', tab: 'favourites' });
  const [first, second] = await Promise.all([catalog.loadSeason(filters.season), catalog.loadSeason('s4')]);
  assert.deepEqual(first, second);
  assert.deepEqual(first.map(e => e.season), ['s4']);
  assert.deepEqual(requests, [base + 'index.json', base + spotlight.s4]);
  const current = await catalog.loadSeason('s5');
  await catalog.loadSeason('s4');
  assert.deepEqual(requests, [base + 'index.json', base + spotlight.s4, base + spotlight.s5]);
  const throughZero = readFilters({ through: '0' }, catalog.episodes);
  const eligible = eligibleEpisodes(current, throughZero);
  assert.deepEqual(eligible.map(e => e.number), [0]);
  const pick = buildDiscovery(eligible, [], 'all', { path: albums[1].path, scene: 1 }).featured;
  assert.equal(pick.to, '/albums/s5/Episode0/#scene-1');
  assert.equal(pick.previewUrl, 'preview.jpg');
});

test('old catalogs and missing season files fall back to the shared index without mixing seasons', async () => {
  for (const manifest of [null, spotlight]) {
    const { catalog, requests } = await fixture(url => url.endsWith('scene-index.json') ? json({ albums: index }) : { status: 404 }, manifest);
    assert.deepEqual((await catalog.loadSeason('s4')).map(e => e.season), ['s4']);
    assert.deepEqual((await catalog.loadSeason('s5')).map(e => e.season), ['s5', 's5']);
    assert.equal(requests.filter(url => url.endsWith('scene-index.json')).length, 1);
  }
});

test('network errors and incomplete previews are retryable without downloading the full archive', async () => {
  for (const failure of [{ status: 503 }, json({ albums: [] }), json({ albums: 'invalid' })]) {
    let failed = false;
    const { catalog, requests } = await fixture(() => {
      if (failed) return json({ albums: split.get('s4') });
      failed = true;
      return failure;
    });
    await assert.rejects(catalog.loadSeason('s4'));
    assert.equal((await catalog.loadSeason('s4')).length, 1);
    assert.deepEqual(requests, [base + 'index.json', base + spotlight.s4, base + spotlight.s4]);
  }
});
