import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import yaml from 'yaml-front-matter';
import { sceneReference, sceneLabel } from '../../src/shared/episode.mjs';
import { safeLocalStorage, safeSessionStorage } from '../../src/.vuepress/theme/browserStorage.mjs';
import { albumAccountMethods } from '../../src/.vuepress/theme/components/albums/behavior/albumAccount.js';
import { albumProgressMethods } from '../../src/.vuepress/theme/components/albums/behavior/albumProgress.js';
import { albumViewingMethods } from '../../src/.vuepress/theme/components/albums/behavior/albumViewing.js';
import { localReadingReturn } from '../../src/.vuepress/theme/components/albums/library/readingReturn.js';
import { buildCollectionAlbums, collectionScenes } from '../../src/.vuepress/theme/components/collections/collectionModel.mjs';
import { createCollectionSceneLoader } from '../../src/.vuepress/theme/components/collections/collectionReading.mjs';
import { createSceneSearchItems, sceneSearchPayload, searchSceneItems } from '../../src/.vuepress/theme/components/nav/search/sceneSearch.mjs';
import { buildDiscovery, buildEpisodes } from '../../src/.vuepress/theme/components/spotlight/spotlightModel.mjs';

const readAlbum = name => yaml.loadFront(readFileSync(`src/albums/${name}.md`, 'utf8'));

test('scene search, reactions and saved selections use the reader position after an omitted slide', async () => {
  const source = readAlbum('s5/Episode15');
  const path = '/albums/s5/Episode15/';
  const catalog = [{ path, title: source.title, scene_data_url: '/episode.json' }];
  const index = [{ ...catalog[0], scenes: source.scenes.map(sceneReference) }];
  const items = createSceneSearchItems(sceneSearchPayload(index));
  const position = source.scenes.findIndex(s => s.scene_title === 'Premature Glazing');
  assert.equal(position, 5);
  const target = `${path}#${albumViewingMethods.sceneAnchor(position)}`;
  assert.equal(searchSceneItems(items, 'Premature Glazing')[0].path, target);
  assert.equal(searchSceneItems(items, 'S5E15 scene 6')[0].path, target);
  assert.equal(sceneLabel(source.scenes[position], position), 'Scene 6: Premature Glazing');
  const reaction = { page_path: path, scene_number: 6, reaction_key: 'star' };
  const { featured } = buildDiscovery(buildEpisodes(catalog, index), [reaction]);
  assert.equal(featured.to, target);
  assert.equal(featured.title, 'Premature Glazing');
  const albums = buildCollectionAlbums(catalog, index);
  const cards = collectionScenes(albums, [{ path, number: 6 }, { path, number: 7 }]);
  assert.deepEqual(cards.map(card => card.title), ['Premature Glazing', 'Rouran Thunder']);
  const loader = createCollectionSceneLoader(async () => source);
  for (const card of cards) {
    assert.equal((await loader.load(albums[0], card.sceneNumber)).scene_title, card.title);
  }
  await assert.rejects(loader.load(albums[0], source.scenes.length + 1), /unavailable/);
  loader.dispose();
});

test('duplicate source numbers produce distinct keys and numeric placeholders do not override reader labels', () => {
  const scenes = [{ scene_number: '04', scene_title: 4 }, { scene_number: 4, scene_title: 'A title' }];
  assert.deepEqual(scenes.map(albumViewingMethods.sceneKey), [1, 2]);
  assert.deepEqual(scenes.map(sceneLabel), ['Scene 1', 'Scene 2: A title']);
  assert.equal(scenes[0].scene_number, '04');
});

test('collections include Episode 0 and older rankings without the pr flag', () => {
  const catalog = ['s5/Episode0', 'pr/s2pr0', 'pr/s3pr46'].map(name => ({
    ...readAlbum(name), path: `/albums/${name}/`,
  }));
  const index = catalog.map(({ path, scenes }) => ({ path, scenes: scenes.map(sceneReference) }));
  const albums = buildCollectionAlbums(catalog, index, Date.parse('2026-03-01'));
  const entries = catalog.map(({ path }) => ({ path, number: 1 }));
  assert.deepEqual(collectionScenes(albums, entries).map(card => card.episodeNumber), [0, 0, 46]);
  assert.deepEqual(buildEpisodes(catalog, index).map(album => album.path), ['/albums/s5/Episode0/']);
});

function useWindow(t, value) {
  const previous = globalThis.window;
  globalThis.window = value;
  t.after(() => {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  });
}

test('blocked storage keeps settings, bookmarks and pending account progress usable in the tab', async t => {
  useWindow(t, {
    get localStorage() { throw new Error('Storage blocked'); },
    get sessionStorage() { throw new Error('Storage blocked'); },
    setTimeout: () => 1, clearTimeout() {},
  });
  const page = { path: '/albums/s5/unavailable-storage/', frontmatter: { title: 'Reader', scene_count: 12 } };
  const reader = {
    ...albumProgressMethods, ...albumAccountMethods, ...albumViewingMethods,
    $page: page, bookmarkKey: `albumsBookmark:${page.path}`, resumeKey: `albumsResume:${page.path}`,
    useCloud: true, authUser: { id: 'reader' }, getHashSceneNumber: () => 4,
  };
  reader.loadLocalUserSettings();
  reader.loadCinematicSettings();
  reader.setLocalSceneNumber(reader.bookmarkKey, 6);
  reader.loadBookmarkLocal();
  assert.equal(reader.bookmarkedScene, 6);
  assert.equal(localReadingReturn([page], safeLocalStorage).to.hash, '#scene-6');
  reader.setLocalSceneNumber(reader.bookmarkKey, null);
  assert.equal(localReadingReturn([page], safeLocalStorage), null);
  reader.queueCloudResumeUpdate(8);
  assert.equal(safeSessionStorage.getItem(reader.resumePendingKey()), '8');
  reader.upsertCloudState = async row => { assert.deepEqual(row, { resume_scene: 8 }); return true; };
  await reader.flushPendingResume();
  assert.equal(safeSessionStorage.getItem(reader.resumePendingKey()), null);
});

test('failed writes and removals shadow stale storage until the next successful write', t => {
  const storage = {
    stale: 'old', getItem(key) { return this[key] ?? null; },
    setItem() { throw new Error('Quota exceeded'); },
    removeItem() { throw new Error('Read only'); },
  };
  useWindow(t, { localStorage: storage });
  assert.ok(safeLocalStorage.matchesArea(storage));
  safeLocalStorage.setItem('stale', 'new');
  assert.equal(safeLocalStorage.getItem('stale'), 'new');
  safeLocalStorage.removeItem('stale');
  assert.equal(safeLocalStorage.getItem('stale'), null);
  assert.ok(!safeLocalStorage.keys().includes('stale'));
  storage.setItem = (key, value) => { storage[key] = value; };
  safeLocalStorage.setItem('stale', 'saved');
  storage.stale = 'changed elsewhere';
  assert.equal(safeLocalStorage.getItem('stale'), 'changed elsewhere');
});
