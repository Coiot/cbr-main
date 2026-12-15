import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildEpisodeCatalog, buildFavouriteCatalog, parseSpotlightFilters, buildHighlights,
  buildFavourites, eligibleEpisodes, sceneAlbumLabel, spotlightIndexes, episodeOptions,
} from '../../src/.vuepress/theme/components/spotlight/spotlightModel.mjs';
import { loadSpotlightCatalog, fetchReactionRows } from '../../src/.vuepress/theme/components/spotlight/spotlightData.mjs';

import { collectionRoute, leaveCollections, legacyCollectionRoute } from '../../src/.vuepress/theme/components/spotlight/collectionRoutes.mjs';

const episode = (path, title, day = 1) => ({
  path, title, date: '2025-01-0' + day,
  scenes: [1, 2, 3].map(number => ({ number, title: 'Scene ' + number, previewUrl: 'slide.jpg', excerpt: 'First sentence.' })),
});
const first = episode('/albums/s5/Episode0/', 'Setting the stage');
const older = episode('/albums/s5/Episode1/', 'First impressions', 2);
const newer = episode('/albums/s5/Episode2/', 'Onto the next', 3);
const ranking = episode('/albums/pr/s5pr1/', 'Power Rankings', 4);
const legacy = episode('/albums/pr/pr37/', 'Power Rankings', 5);
const final = episode('/albums/pr/prfinal/', 'Final Rankings', 6);
const markTwo = episode('/albums/mk2/part10/', 'Part 10');
const raw = [first, older, newer, ranking, legacy, final, markTwo, episode('/albums/others/other/', 'Other game')];
const personal = buildFavouriteCatalog(raw);
const episodes = buildEpisodeCatalog(raw);
const row = (album, number, key, count = 1) => ({
  page_path: album.path, scene_number: number, reaction_key: key, reaction_count: count,
});
const votes = [
  row(first, 1, 'heart'), row(older, 1, 'mind-blown', 7), row(older, 1, 'star', 3), row(older, 1, 'heart', 1),
  row(older, 2, 'tears', 2), row(older, 2, 'rip', 3), row(newer, 1, 'laugh', 4), row(newer, 2, 'laugh', 3),
  row(newer, 2, 'tears'), row(newer, 3, 'facepalm', 1),
];
const id = (album, n) => album.path + '#scene-' + n;

test('Spotlight ranks community, editorial, recent and random picks independently of gallery ordering', () => {
  const opts = { sort:'popular', pick: { path: first.path, scene: 2 }, seed: 'test' };
  const { features, scenes, counts } = buildHighlights(episodes, votes, opts);
  assert.deepEqual(features.map(item => item.key), ['editor', 'community', 'latest', 'random']);
  assert.deepEqual(features.slice(0, 3).map(item => item.scene.id), [id(first, 2), id(older, 1), id(newer, 1)]);
  assert.equal(new Set(features.map(item => item.scene.id)).size, features.length);
  assert.equal(scenes[0].total, 11);
  assert.deepEqual(Object.fromEntries(Object.entries(counts).filter(([, count]) => count)), {
    all: 7, surprises: 1, facepalms: 1, funny: 2, heartbreak: 2, favourites: 2,
    tears: 2, rip: 1, heart: 2, star: 1,
  });
  assert.deepEqual(buildHighlights(episodes, votes, { ...opts, mood: 'heartbreak' }).scenes.map(card => card.score), [5, 1]);
  assert.deepEqual(buildHighlights(episodes, votes, { ...opts, mood: 'heartbreak' }).counts, counts);
  assert.equal(buildHighlights(episodes, votes, { ...opts, sort: 'newest' }).scenes[0].id, id(newer, 1));
  assert.equal(buildHighlights(episodes, votes, { ...opts, sort: 'oldest' }).scenes[0].id, id(first, 1));
  const random = { ...opts, sort: 'random' };
  assert.deepEqual(buildHighlights(episodes, votes, random), buildHighlights(episodes, votes, random));
  assert.notDeepEqual(buildHighlights(episodes, votes, random).scenes, buildHighlights(episodes, votes, { ...random, seed: 'other' }).scenes);
});

test('season, episode and range URL options respect the episode ceiling and restrict all-season browsing to personal scenes and collections', () => {
  const parsed = query => parseSpotlightFilters(query, episodes, personal);
  const filters = parsed({ season: 's5', view: 'statistics', through: '2', from: '0', episode: '1', q: '  Taizong ', civ: 'Tang', mood: 'funny', sort: 'mixed' });
  assert.deepEqual(filters, { season: 's5', tab: 'statistics', through: '2', from: '0', episode: '1', query: 'Taizong', civ: 'Tang', mood: 'funny', sort: 'mixed' });
  assert.deepEqual(eligibleEpisodes(episodes, filters).map(e => e.path), [older.path]);
  assert.deepEqual(eligibleEpisodes(episodes, parsed({ from: '0', through: '1' })).map(e => e.number), [1, 0]);
  assert.equal(eligibleEpisodes(episodes, parsed({ episode: '2', through: '1' })).length, 0);
  assert.equal(parsed({ season: 'mk2' }).season, 's5');
  assert.equal(parsed({ season: 'mk2', view: 'favourites' }).season, 'mk2');
  assert.equal(parsed({ season: 'all', view: 'favourites' }).season, 'all');
  assert.equal(parsed({ season: 'all' }).season, 's5');
  assert.equal(parsed({ sort: 'hacked' }).sort, 'newest');
  assert.deepEqual(episodeOptions(personal, 's1').map(e => e.number), [37]);
});

test('progress limits hide later scenes and parts from featured picks, reaction counts and narration searches', () => {
  const split = episode('/albums/s5/Episode2part2/', 'Spoiler', 4);
  const allowed = eligibleEpisodes(buildEpisodeCatalog([...raw, split]), {
    season: 's5', sceneLimits: { [older.path]: 1, [newer.path]: 1 },
  });
  const { scenes, counts, features } = buildHighlights(allowed, [...votes, row(split, 1, 'heart', 600)], {
    pick: { path: newer.path, scene: 2 },
  });
  assert.equal(counts.all, 2);
  assert.deepEqual(scenes.map(card => card.id), [id(newer, 1), id(older, 1)]);
  assert.ok(features.every(item => item.key !== 'editor'));
  assert.equal(buildHighlights(allowed, votes, { query:'spoiler', narration: new Map([[id(newer, 2), 'spoiler']]) }).counts.all, 0);
  assert.equal(eligibleEpisodes(episodes, {season:'s5', sceneLimits:{}}).length, 0);
});

test('narration and title searches combine with civilization matches and keep the relevant text in the excerpt', () => {
  const narration = new Map([[id(older, 1), 'An introduction. '.repeat(20) + 'Taizong of the Táng dynasty has arrived.']]);
  const civScenes = new Set([id(older, 1)]);
  const { scenes, counts } = buildHighlights(episodes, votes, { narration, civScenes, query:'Tang impressions' });
  assert.equal(scenes.length, 1);
  assert.equal(scenes[0].id, id(older, 1));
  assert.match(scenes[0].excerpt, /Táng/);
  assert.equal(counts.surprises, 1);
  assert.equal(counts.funny, 0);
  assert.equal(buildHighlights(episodes, votes, { query:'S5E2 #1' }).scenes[0].id, id(newer, 1));
  assert.equal(buildHighlights(episodes, votes, { query:'impressions', civScenes:new Set() }).scenes.length, 0);
  assert.equal(buildHighlights(episodes, votes).scenes[0].excerpt, 'First sentence.');
});

test('private favourites span ordinary episodes, Mark 2 and both numbered and unnumbered rankings', () => {
  const mine = [row(older, 1, 'heart'), row(older, 2, 'laugh'), row(ranking, 2, 'star'), row(markTwo, 1, 'star'), row(legacy, 1, 'heart'), row(final, 2, 'star')];
  const all = buildFavourites(eligibleEpisodes(personal, {season:'all'}), mine, {sort:'newest'});
  assert.deepEqual(all.map(scene => sceneAlbumLabel(scene, true)), ['S1 · Final Power Rankings', 'S1 · Power Rankings 37', 'S5 · Power Rankings 1', 'S5 · Episode 1', 'Mark 2 · Part 10']);
  assert.deepEqual(eligibleEpisodes(personal, { season:'s1', through:'37' }).map(e => e.path), [legacy.path]);
  assert.equal(sceneAlbumLabel(all[1]), 'Power Rankings 37');
  assert.ok(all.every(scene => scene.personal));
  assert.equal(buildFavouriteCatalog([{ ...ranking, exclude:true }, { ...markTwo, date:'2120-01-01' }]).length, 0);
});

test('lazy favourites and narration indexes share downloads while restricting returned text to requested scenes', async () => {
  const indexes = spotlightIndexes(raw, {includePersonal:true});
  const files = new Map();
  const spotlight = {};
  for (const [key, albums] of indexes) {
    spotlight[key] = 'spotlight/' + key;
    files.set(spotlight[key], { albums });
  }
  files.set('index.json', { albums:raw, spotlight });
  files.set('search-manifest.json', { narration:{s5:'search/s5'} });
  files.set('search/s5', { albums:[older, newer, ranking].map(album => ({
    path:album.path, scenes:album.scenes.map(scene => ({ number:scene.number, narration:'Some story.' })),
  })) });
  const requests = [];
  const catalog = await loadSpotlightCatalog(s => s, async url => {
    const file = url.split('/data/albums/')[1];
    requests.push(file);
    return { ok:files.has(file), json:async () => files.get(file) };
  });
  const mine = [row(older, 2, 'heart'), row(ranking, 1, 'star'), row(markTwo, 1, 'laugh')];
  const [favourites, regular] = await Promise.all([catalog.loadFavourites('all', mine), catalog.loadSeason('s5')]);
  assert.equal(favourites.length, 2);
  assert.equal(regular.length, 3);
  const collection = await catalog.loadCollection([{path:ranking.path,number:2}, {path:older.path,number:1}]);
  assert.deepEqual(collection.map(album => album.path), [ranking.path, older.path]);
  assert.deepEqual(await catalog.loadCollection([]), []);
  assert.deepEqual(requests.sort(), ['index.json', 'spotlight/pr', 'spotlight/s5']);
  assert.deepEqual(await catalog.loadFavourites('all', []), []);
  const [text, partial] = await Promise.all([catalog.loadNarration('all', favourites), catalog.loadNarration('s5', regular.slice(0,1))]);
  assert.deepEqual([...text.keys()].sort(), [id(ranking, 1), id(older, 2)]);
  assert.equal(partial.size, 3);
  assert.equal(requests.filter(file => file === 'search-manifest.json').length, 1);
  assert.equal(requests.filter(file => file === 'search/s5').length, 1);
});

test('all-season reaction loading remains restricted to the signed-in account', async () => {
  const calls = [];
  const query = {
    select() { return this; }, order() { return this; },
    ilike(key, value) { calls.push([key, value]); return this; },
    eq(key, value) { calls.push([key, value]); return this; },
    async range() { return { data:[row(older, 2, 'laugh')] }; },
  };
  const client = {from(table) { assert.equal(table, 'album_reactions'); return query; }};
  await assert.rejects(fetchReactionRows(client, 'all'));
  const rows = await fetchReactionRows(client, 'all', {userId:'reader'});
  assert.deepEqual(calls, [['page_path', '/albums/%'], ['user_id','reader']]);
  assert.equal(rows[0].reaction_key, 'laugh');
});

test('opening Power Rankings can limit every tab even in seasons that start with Episode 1', () => {
  const first = episode('/albums/s4/Episode1/', 'Opening episode');
  const poll = episode('/albums/pr/s4pr0/', 'Opening rankings');
  const regular = buildEpisodeCatalog([first, poll]);
  const personal = buildFavouriteCatalog([first, poll]);
  for (const view of ['discover', 'statistics', 'favourites']) {
    const filters = parseSpotlightFilters({ view, season:'s4', through:'0' }, regular, personal);
    assert.equal(filters.through, '0');
    assert.deepEqual(eligibleEpisodes(regular, filters), []);
    assert.deepEqual(eligibleEpisodes(personal, filters).map(e => e.path), [poll.path]);
  }
});

test('the gallery starts with the newest episode while the Community Pick stays vote-based', () => {
  const { features, scenes } = buildHighlights(episodes, votes);
  assert.equal(features[0].scene.id, id(older, 1));
  assert.equal(scenes[0].id, id(newer, 1));
  assert.equal(parseSpotlightFilters({}, episodes).sort, 'newest');
  assert.equal(parseSpotlightFilters({sort:'popular'}, episodes).sort, 'popular');
  assert.equal(parseSpotlightFilters({view:'collections',season:'all'}, episodes, personal).season, 'all');
});

test('collection routes retain Spotlight state and old entry bookmarks while keeping the searches separate', () => {
  const gallery = { season:'s5', through:'1', q:'Tang', sort:'oldest' };
  const library = collectionRoute(gallery, { search:'Hyksos', offset:'24' });
  const detail = collectionRoute(library.query,{ id:'example' });
  assert.equal(detail.path, '/spotlight/');
  assert.equal(detail.query.view, 'collections');
  assert.deepEqual(collectionRoute(detail.query, { id:null }), library);
  assert.deepEqual(leaveCollections(detail.query), { ...gallery, view:'collections' });
  assert.deepEqual(legacyCollectionRoute({query:{view:'mine',id:'example',edit:'1'}, hash:'#entry-3'}), {
    path:'/spotlight/', query:{view:'collections',library:'mine',id:'example',edit:'1'}, hash:'#entry-3', replace:true,
  });
});
