import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  readPreferences, recordViewed, saveLimits, scopeFor, setAutoLoad, openSpotlightScene, spotlightVisit,
} from '../../src/.vuepress/theme/components/spotlight/spotlightState.mjs';
import {
  isFavourite, personalReactions, reactionId, toggleFavourite,
} from '../../src/.vuepress/theme/components/spotlight/spotlightStars.mjs';
import {
  completeThrough, idsForCivilization, narrationPreview, thumbnailUrl,
} from '../../src/.vuepress/theme/components/spotlight/spotlightPresentation.mjs';

const path = '/albums/s5/Episode15/';
const scene = { id: path + '#scene-6', path, sceneNumber: 6 };
const route = { path: '/spotlight/', fullPath: '/spotlight/?season=s5&sort=random&q=tang' };
const storage = () => {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)) };
};

test('Spotlight remembers private, per-season limits and lets explicit filter links take precedence', () => {
  const store = storage();
  store.setItem('cbr.search.hideSpoilers.v1', 'true');
  saveLimits('ada', { s5: { through: '0', progress: false } }, store);
  setAutoLoad('ada', true, store);
  const prefs = readPreferences('ada', store);
  assert.equal(prefs.autoLoad, true);
  assert.deepEqual(scopeFor('s5', {}, prefs), { through: '0', progress: false });
  assert.deepEqual(scopeFor('s4', {}, prefs), { through: 'all', progress: true });
  assert.deepEqual(scopeFor('s5', { through: '8', progress: '1' }, prefs), { through: '8', progress: true });
  assert.deepEqual(scopeFor('s4', { progress: '0' }, prefs), { through: 'all', progress: false });
  for (const user of ['', 'another']) {
    const other = readPreferences(user, store);
    assert.deepEqual(other.limits, {});
    assert.equal(other.autoLoad, false);
  }
  store.setItem('cbr.spotlight.limits.v1', '{broken');
  assert.deepEqual(readPreferences('', store).limits, {});
});

test('stopping automatic loading persists without changing other readers or spoiler limits', () => {
  const store = storage();
  setAutoLoad('ada', true, store);
  setAutoLoad('', true, store);
  saveLimits('ada', { s5: { through: '4' } }, store);
  setAutoLoad('ada', false, store);
  assert.equal(readPreferences('ada', store).autoLoad, false);
  assert.equal(readPreferences('', store).autoLoad, true);
  assert.equal(readPreferences('ada', store).limits.s5.through, '4');
});

test('recently viewed scenes ignore invalid links, refresh repeats and cap history at 500 per reader', () => {
  const store = storage();
  const ids = Array.from({ length: 500 }, (_, index) => path + '#scene-' + (index + 1));
  const viewed = new Set(ids);
  const extra = '/albums/pr/s5pr5/#scene-1';
  recordViewed('ada', viewed, ids[0], store);
  recordViewed('ada', viewed, extra, store);
  recordViewed('ada', viewed, '/outside/#scene-1', store);
  assert.deepEqual([...readPreferences('ada', store).viewed], [...ids.slice(2), ids[0], extra]);
  assert.equal(readPreferences('', store).viewed.size, 0);
  store.setItem('cbr.spotlight.viewed.v1', JSON.stringify(['/outside/', scene.id]));
  assert.deepEqual([...readPreferences('', store).viewed], [scene.id]);
});

test('opening a reader keeps filtered gallery depth, order, scroll and featured pick on both history entries', () => {
  const calls = [];
  const router = {
    options: { history: { replace: (url, state) => calls.push({ url, state }) } },
    push: target => calls.push(target),
  };
  const context = { top: 935, offset: -22, seed: 'a23', count: 72, feature: 'random' };
  openSpotlightScene(router, route, scene.id, context);
  const visit = { ...context, origin: route.fullPath, scene: scene.id };
  const state = { cbrSpotlight: visit };
  assert.deepEqual(calls, [{ url: route.fullPath, state }, { path, hash: '#scene-6', state }]);
  assert.deepEqual(spotlightVisit({ path }, state), visit);
  assert.deepEqual(spotlightVisit(route, state), visit);
  assert.equal(spotlightVisit({ ...route, fullPath: '/spotlight/' }, state), null);
  assert.equal(spotlightVisit({ path: '/albums/s4/Episode15/' }, state), null);
});

test('Spotlight return state rejects unrelated URLs and invalid scenes and bounds restored values', () => {
  const restore = overrides => spotlightVisit({ path }, {
    cbrSpotlight: { origin: route.fullPath, scene: scene.id, ...overrides },
  });
  for (const origin of ['https://example.org/', '//example.org/', '/spotlight/#redirect', '/albums/']) {
    assert.equal(restore({ origin }), null);
  }
  for (const anchor of ['#scene-0', '#scene-1?url=other', '', '#scene-1/']) {
    assert.equal(restore({ scene: path + anchor }), null);
  }
  assert.deepEqual(restore({ top: -50, offset: Infinity, count: 2, feature: [], seed: 3 }), {
    origin: route.fullPath, scene: scene.id, top: 0, offset: null, count: 12, feature: '', seed: '',
  });
  assert.equal(restore({ count: 60000 }).count, 50000);
});

function reactionsClient(error = null) {
  const writes = [];
  return { writes, from(table) {
    const write = { table };
    writes.push(write);
    return {
      error,
      upsert(row, options) { Object.assign(write, { row, options }); return this; },
      delete() { write.filters = {}; return this; },
      eq(key, value) { write.filters[key] = value; return this; },
      in(key, values) { write.filters[key] = values; return this; },
    };
  } };
}
const table = 'album_reactions';
const old = { page_path: '/albums/s5/Episode15.html', scene_number: 6, reaction_key: 'Mind-Blown' };
const other = { page_path: path, scene_number: 9, reaction_key: 'heart' };

test('adding a star or replacing a reaction upserts a single user scene with its original path spelling', async () => {
  assert.equal(reactionId(old), scene.id);
  assert.equal(personalReactions([old]).get(scene.id), 'mindblown');
  assert.equal(isFavourite('mindblown'), false);
  for (const previous of [[], [old]]) {
    const client = reactionsClient();
    const before = [other, ...previous];
    const after = await toggleFavourite(client, table, 'ada', scene, before);
    const star = { page_path: previous.length ? old.page_path : path, scene_number: 6, reaction_key: 'star' };
    assert.deepEqual(client.writes, [{ table, row: { ...star, user_id: 'ada' }, options: { onConflict: 'user_id,page_path,scene_number' } }]);
    assert.deepEqual(after, [other, star]);
    assert.deepEqual(before, [other, ...previous]);
  }
});

test('removing a favourite limits the delete to the reader, scene and existing star or heart spellings', async () => {
  const client = reactionsClient();
  const rows = [other, { ...old, reaction_key: 'Heart' }, { ...old, page_path: path, reaction_key: 'star' }];
  assert.equal(isFavourite(personalReactions(rows).get(scene.id)), true);
  assert.equal(isFavourite(personalReactions(rows.slice(0, 2)).get(scene.id)), true);
  assert.deepEqual(await toggleFavourite(client, table, 'ada', scene, rows), [other]);
  assert.deepEqual(client.writes, [{ table, filters: {
    user_id: 'ada', page_path: [old.page_path, path], scene_number: 6, reaction_key: ['Heart', 'star'],
  } }]);
});

test('failed star additions and removals leave the local reaction list unchanged', async () => {
  const client = reactionsClient(new Error('Offline'));
  for (const reaction_key of ['laugh', 'heart']) {
    const rows = [other, { ...old, reaction_key }];
    await assert.rejects(toggleFavourite(client, table, 'ada', scene, rows), /Offline/);
    assert.deepEqual(rows, [other, { ...old, reaction_key }]);
  }
});

test('Spotlight map and standings links wait for the final scene of every split episode part', () => {
  const episodes = [
    { path: 'part-one', number: 1, scene_count: 5 },
    { path: 'part-two', number: 1, scene_count: 8 },
    { path: 'opening', number: 0, scene_count: 3 },
  ];
  assert.equal(completeThrough(episodes, {}), null);
  assert.equal(completeThrough(episodes, { opening: 3, 'part-one': 5 }), 0);
  assert.equal(completeThrough(episodes, { opening: 3, 'part-one': 5, 'part-two': 7 }), 0);
  assert.equal(completeThrough(episodes, { opening: 3, 'part-one': 5, 'part-two': 8 }), 1);
  assert.equal(completeThrough(episodes, null), 1);
});

test('civilization filtering uses scene numbers and album paths and deduplicates appearances', () => {
  const next = '/albums/s5/Episode16/';
  const profile = { appearances: [{ path, scenes: [6, 6] }, { path: next, scenes: [6, 9] }] };
  assert.deepEqual(idsForCivilization(profile), new Set([scene.id, next + '#scene-6', next + '#scene-9']));
});

test('only hosted CBR images request thumbnails and scene narration is condensed to plain text', () => {
  const image = 'https://cdn.civbattleroyale.tv/s5/scene.png?x=1&y=2';
  assert.equal(thumbnailUrl(image, false), image);
  const thumbnail = new URL(thumbnailUrl(image, true), 'https://civbattleroyale.tv');
  assert.equal(thumbnail.pathname, '/.netlify/images');
  assert.equal(thumbnail.searchParams.get('url'), image);
  assert.equal(thumbnail.searchParams.get('w'), '600');
  for (const source of ['https://cdn.civbattleroyale.tv.example.org/image.png', '/preview.jpg', '']) {
    assert.equal(thumbnailUrl(source, true), source);
  }
  assert.equal(narrationPreview(' <b>One</b>&nbsp; &amp;\n two&#39;s   '), 'One & two’s');
  const excerpt = narrationPreview('More words. '.repeat(40));
  assert.ok(excerpt.length <= 200);
  assert.match(excerpt, /(?:More|words\.)…$/);
});

test('removing a star preserves an unrelated legacy reaction for the same normalized scene', async () => {
  const star = { ...old, page_path: path, reaction_key: 'star' };
  for (const rows of [[star, old], [old, star]]) {
    const client = reactionsClient();
    assert.equal(personalReactions(rows).get(scene.id), 'star');
    assert.deepEqual(await toggleFavourite(client, table, 'ada', scene, rows), [old]);
    assert.deepEqual(client.writes[0].filters, {
      user_id: 'ada', page_path: [path], scene_number: 6, reaction_key: ['star'],
    });
  }
});

test('civilization matching also finds a personal favourite on a ranking slide', () => {
  const ranking = '/albums/pr/s5pr1/#scene-8';
  const matches = idsForCivilization({ appearances: [{ path, scenes: [6] }], rankings: [ranking] });
  assert.deepEqual(matches, new Set([ranking, scene.id]));
});
