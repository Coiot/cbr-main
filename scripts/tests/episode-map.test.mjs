import { test } from 'node:test';
import assert from 'node:assert/strict';
import { episodeMapRoute, episodeMapTurn } from '../../src/shared/episodeMap.mjs';
import { createTimeline } from '../../src/shared/mapRelease.mjs';
import { albumSnapshotComputed } from '../../src/.vuepress/theme/components/albums/behavior/albumSnapshot.js';
import { albumViewingMethods } from '../../src/.vuepress/theme/components/albums/behavior/albumViewing.js';
import { mapNavigationMethods } from '../../src/.vuepress/theme/components/community/map/mapNavigation.js';
import { s5OwnerList } from '../../src/.vuepress/theme/components/community/communityTileMapConstants.js';
import { mapViewportMethods } from '../../src/.vuepress/theme/components/community/map/mapViewport.js';
import { mapPinsMethods } from '../../src/.vuepress/theme/components/community/map/mapPins.js';
import { mapContrastMethods } from '../../src/.vuepress/theme/components/community/map/mapContrast.js';
import { mapSearchSnapshot } from '../../src/.vuepress/theme/components/community/official/mapSearchScope.mjs';
import { loadOfficialMap } from '../../src/.vuepress/theme/components/community/official/loadOfficialMap.mjs';
import { baseIdentity } from '../../src/.vuepress/theme/components/community/replay/replayModel.mjs';

const base = { width: 180, height: 94, mapTiles: [] };
const history = '00000000-0000-4000-8000-000000000001';
const bookmarks = [{ episode: '10', turn: 145 }, { episode: '10.5', turn: 149 }, { episode: '11', turn: 155 }];
const active = { id: 'a'.repeat(64), history, bookmarks, first_turn: 0, last_turn: 155 };
const release = {
  format: 'cbr-published-map', version: 1, history, firstTurn: 0, lastTurn: 155, bookmarks,
  map: { id: 's5', width: 180, height: 94, fingerprint: baseIdentity(base).fingerprint },
  civilizations: [{ name: 'Japan', ownerId: 0 }], availability: 'historical-events-with-gaps',
  catalog: { wonders: [], religions: [] },
  events: [
    { kind: 'found', city: 1, owner: 0, name: 'First city', turn: 145, tiles: [183] },
    { kind: 'found', city: 2, owner: 0, name: 'Later city', turn: 146, tiles: [184] },
  ],
};

test('episode map links use an exact published endpoint and never fall forward', () => {
  assert.deepEqual(episodeMapRoute(10), { path: '/community-tile-map/', query: { episode: '10' } });
  assert.deepEqual(episodeMapRoute(15, 'New South Wales'), {
    path: '/community-tile-map/', query: { episode: '15', owner: 'New South Wales' }
  });
  assert.equal(episodeMapTurn('010', active, release), 145);
  assert.equal(episodeMapTurn('10.50', active, release), 149);
  for (const episode of [0, '12', null, '', '-1', '10abc', ['10'], '1e1']) {
    assert.equal(episodeMapTurn(episode, active, release), null);
  }
  assert.equal(episodeMapTurn('10', null), null);
  assert.equal(episodeMapTurn('10', { ...active, last_turn: 144 }), null);
  assert.equal(episodeMapTurn('10', { ...active, bookmarks: [] }, release), null);
  assert.equal(episodeMapTurn('10', active, { ...release, bookmarks: [{ episode: '10', turn: 155 }] }), null);
  assert.equal(episodeMapTurn('10', active, { ...release, history: 'another-season' }), null);
});

test('the map waits for the end of a Season 5 episode in each reader mode', () => {
  const ctx = { $page: { path: '/albums/s5/Episode10/', frontmatter: { edition: 'S5', title: 'Episode 10' } },
    hasScenes: true, sceneCount: 42, activeSceneIndex: 0, isToggle: true, snapshotInView: false };
  for (const [key, get] of Object.entries(albumSnapshotComputed)) Object.defineProperty(ctx, key, { get: get.bind(ctx) });
  assert.equal(ctx.shouldRenderSnapshot, false);
  ctx.activeSceneIndex = 41;
  assert.equal(ctx.shouldRenderSnapshot, true);
  ctx.isToggle = false;
  assert.equal(ctx.shouldRenderSnapshot, false);
  ctx.snapshotInView = true;
  assert.equal(ctx.shouldRenderSnapshot, true);
  ctx.isPowerRanking = true;
  assert.equal(ctx.shouldRenderSnapshot, false);
  ctx.isPowerRanking = false;
  ctx.$page.frontmatter.title = 'Episode 00';
  assert.equal(ctx.shouldRenderSnapshot, false);
  ctx.$page = { path: '/albums/s4/Episode10/', frontmatter: { edition: 'S4', title: 'Episode 10' } };
  assert.equal(ctx.shouldRenderSnapshot, false);
});

test('map search reflects the displayed frame and omits cities founded later', () => {
  const timeline = createTimeline(release);
  const snapshot = turn => mapSearchSnapshot({ frame: timeline.frame(turn), history, map: release.map });
  const episode = snapshot(episodeMapTurn('10', active, release));
  assert.equal(episode.id, 'timeline:' + history + ':145');
  assert.equal(episode.payload[0].tile_key, '3,92');
  assert.deepEqual(episode.payload.map(row => row.payload.city.name), ['First city']);
  assert.equal(snapshot(146).payload.length, 2);
  assert.equal(snapshot(144).payload.length, 0);
});

test('both Quick Jump and direct links distinguish the two Liverpools by tile', async () => {
  const tiles = ['92,83', '107,12'].map(key => ({ key, city: { name: 'Liverpool' } }));
  const map = { ...mapNavigationMethods, tiles, tileLookup: new Map(tiles.map(t => [t.key, t])),
    $route: { path: '/community-tile-map/', query: {} }, applySharedMapView: () => false,
    focusTileByKey(key) { this.focused = key; return true; } };
  for (const { key } of tiles) {
    map.$route.query = { city: 'Liverpool', tile: key };
    await map.applyRequestedTileFromRoute();
    assert.equal(map.focused, key);
    map.focused = null;
    await map.handleQuickJumpTile({ detail: { cityName: 'Liverpool', tileKey: key } });
    assert.equal(map.focused, key);
  }
  map.$route.query = { city: 'Liverpool' };
  await map.applyRequestedTileFromRoute();
  assert.equal(map.focused, tiles[0].key);
  map.$route.query = { episode: '33' };
  map.$route.hash = '#tile-107%2C12';
  await map.applyRequestedTileFromRoute();
  assert.equal(map.focused, '107,12');
});

test('a civilization jump uses its current land, then its former capital when eliminated', () => {
  const capital = { key: '93,42', city: { name: 'First', owner: 2, originalOwner: 0, isOriginalCapital: true } };
  const map = {
    ...mapNavigationMethods, officialSource: { frame: { turn: 50 } },
    tiles: [capital, { key: '10,55', owner: 0 }], ownerIdForCity: tile => tile.city.owner,
    focusTileByKey(key) { this.focused = key; return true; },
  };
  assert.equal(map.focusOwnerByName(s5OwnerList[0].name), true);
  assert.equal(map.focused, '10,55');
  map.tiles.pop();
  assert.equal(map.focusOwnerByName(s5OwnerList[0].name), true);
  assert.equal(map.focused, capital.key);
  assert.equal(map.officialSource.frame.turn, 50);
  map.officialSource = null;
  assert.equal(map.focusOwnerByName(s5OwnerList[0].name), false);
});

test('published history and base geography start together after the manifest', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', (url, options) => new Promise(resolve => {
    requests.push({ url, options, respond: body => resolve(Response.json(body)) });
  }));
  const signal = new AbortController().signal;
  const loading = loadOfficialMap(active, path => path, signal);
  assert.equal(requests.length, 2);
  const api = requests.find(r => r.options.method === 'POST');
  const geography = requests.find(r => r.url.endsWith('.base.json'));
  assert.equal(JSON.parse(api.options.body).id, active.id);
  assert.ok(requests.every(r => r.options.signal === signal));
  geography.respond(base);
  api.respond({ id: active.id, release });
  const loaded = await loading;
  assert.equal(episodeMapTurn('10', loaded.active, loaded.release), 145);
});

test('the map can load when a browser denies access to the storage getter', t => {
  const prior = globalThis.window;
  globalThis.window = { get localStorage() { throw new Error('Access denied'); } };
  t.after(() => { if (prior === undefined) delete globalThis.window; else globalThis.window = prior; });
  assert.deepEqual(mapPinsMethods.readMapPinsFromStorage(), []);
  assert.equal(mapContrastMethods.readLocalContrastSettings('test'), null);
  assert.equal(mapPinsMethods.persistMapPins([]), false);
  assert.equal(mapContrastMethods.writeLocalContrastSettings('test', {}), false);
});

test('ordinary scrolling passes through the album map while full map zoom stays available', () => {
  const target = { closest: selector => selector === '.episode-snapshot' };
  for (const key of ['ArrowLeft', 'ArrowRight', 'f']) {
    albumViewingMethods.handleKeydown.call({ hasScenes: true }, { key, target, preventDefault: () => assert.fail('Map key intercepted by reader') });
  }
  const map = { embedded: true, gridWidth: 100, gridHeight: 100,
    $refs: { viewport: { getBoundingClientRect: () => ({ left: 0, top: 0 }) } },
    wheelZoomDelta: 0, lockZoomRenderer() {}, scheduleWheelZoomFrame() {}, scheduleZoomRendererRelease() {} };
  const event = { deltaY: 1, preventDefault() { this.prevented = true; } };
  mapViewportMethods.onWheel.call(map, event);
  assert.equal(map.wheelZoomDelta, 0);
  assert.ok(!event.prevented);
  map.embedded = false;
  mapViewportMethods.onWheel.call(map, event);
  assert.equal(map.wheelZoomDelta, 1);
  assert.ok(event.prevented);
});
