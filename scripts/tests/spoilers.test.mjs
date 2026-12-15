import assert from 'node:assert/strict';
import { test } from 'node:test';
import { reactive } from 'vue';
import { runInNewContext } from 'node:vm';
import { availablePreviews, previewIndex, spoilerDestination } from '../../src/.vuepress/theme/components/spoilers/previewModel.mjs';
import { readSpoilerChoice, spoilerHeadScript, spoilerKey } from '../../src/.vuepress/theme/components/spoilers/preferences.mjs';
import { createSpoilers } from '../../src/.vuepress/theme/components/spoilers/spoilers.js';
import { albumProgressMethods } from '../../src/.vuepress/theme/components/albums/behavior/albumProgress.js';
import { guestProgress } from '../../src/.vuepress/theme/components/albums/library/readingStorage.js';
import { homeCard, homeFeed, homeReading } from '../../src/.vuepress/theme/components/home/homeModel.mjs';
import { archiveEntry, concealEntry, filterArchive } from '../../src/.vuepress/theme/components/albums/archiveModel.mjs';
import { readingSearch } from '../../src/.vuepress/theme/components/nav/search/readingSearch.mjs';
import { readingTimeline } from '../../src/.vuepress/theme/components/community/official/readingTimeline.mjs';
import { protectSpotlight } from '../../src/.vuepress/theme/components/spotlight/spotlightState.mjs';
import { activeEditionId } from '../../src/shared/seasons.mjs';

const ep = n => `/albums/${activeEditionId}/Episode${n}/`;
const pr = n => `/albums/pr/${activeEditionId}pr${n}/`;
const page = (path, i) => ({ path, frontmatter: {
  date: '2026-10-' + (10 + i), scene_count: 80, title: 'Episode 42: Return of the penguins',
  edition: activeEditionId, narrated_by: 'Narrator', image: 'secret.jpg',
} });
const pages = [ep(0), ep(1), ep(39), ep(40), ep(41), pr(41), ep(42), pr(42), ep(43)].map(page);
const index = previewIndex(pages);
const finished = { reading_status: 'finished' };
const visible = records => availablePreviews(index, records);

test('Protected views follow story progress independently of rankings and unlocked previews', () => {
  const library = reactive({ authReady: true, userId: 'reader', loaded: false, records: {} });
  const state = createSpoilers(pages, library);
  state.ready = true;
  assert.equal(state.progressReady, false);
  library.records = { [ep(40)]: finished, [pr(42)]: finished };
  library.loaded = true;
  assert.equal(state.progressReady, true);
  assert.equal(state.reached[activeEditionId], 40);
  library.records[ep(41)] = { resume_scene: 4 };
  assert.equal(state.reached[activeEditionId], 41);
  library.userId = null;
  assert.equal(state.reached[activeEditionId], null);
});

test('Protected maps bound direct links and comparisons to published episode endpoints', () => {
  const markers = [{ episode: '1', turn: 30 }, { episode: '4', turn: 75 }, { episode: '41', turn: 914 }];
  assert.deepEqual(readingTimeline(markers, null, 1), { episode: '1', limit: 30, turn: 30, comparison: null });
  assert.deepEqual(readingTimeline(markers, 5, 1, 914, 900), { episode: '4', limit: 75, turn: 75, comparison: null });
  assert.deepEqual(readingTimeline(markers, 41, 1, 75, 30), { episode: '41', limit: 914, turn: 75, comparison: 30 });
  assert.deepEqual(readingTimeline(markers.slice(1), 2, 1, 75), { episode: null, limit: 1, turn: 1, comparison: null });
});

test('Spotlight protects stale links, respects earlier cutoffs and handles unread seasons', () => {
  const filters = { from: 'all', through: 'all', episode: 'all' };
  const stale = { from: '42', through: '43', episode: '42' };
  assert.deepEqual(protectSpotlight(stale, 41), {
    ...filters, progress: true, limit: 41, manual: 'all', through: '41',
  });
  assert.equal(protectSpotlight(filters, 42).through, '42');
  assert.equal(protectSpotlight({ ...filters, through: '39' }, 41).through, '39');
  assert.equal(protectSpotlight(filters, 0).through, '0');
  assert.equal(protectSpotlight(filters, null).limit, -1);
});

test('Finishing 41 reveals episode 42 and rankings 41 independently, but no later releases', () => {
  for (const row of [finished, { resume_scene: 80 }, { reading_status: 'in_progress', resume_scene: 80 }]) {
    const allowed = visible({ [ep(41)]: row });
    assert.deepEqual([...allowed], [ep(0), ep(1), ep(39), ep(40), ep(41), ep(42), pr(41)]);
    const home = homeFeed(pages.slice(0, 7));
    for (const entry of [home.latest, home.ranking]) {
      const card = homeCard(entry, {}, spoilerDestination(entry.path, allowed), []);
      assert.equal(card.hidden, false);
    }
  }
  assert.equal(visible({ [ep(41)]: finished, [pr(41)]: { reading_status: 'not_started' } }).has(ep(42)), true);
  assert.equal(visible({ [ep(42)]: finished }).has(pr(42)), true);
});

test('A final scene offers Up next on Home, but a deliberate bookmark still takes priority', () => {
  const { episodes } = homeFeed(pages);
  const row = { resume_scene: 80, resumeTime: 1000 };
  const reading = () => homeReading(pages, episodes, { [ep(41)]: row }, null);
  assert.equal(reading().to, ep(42));
  assert.equal(reading().label, 'Up next');
  row.bookmark_scene = 20;
  row.bookmarkTime = 2000;
  assert.deepEqual(reading().to, { path: ep(41), hash: '#scene-20' });
});

test('Finishing a power ranking returns Home to the next story without advancing the story', () => {
  const { episodes } = homeFeed(pages);
  const records = { [ep(41)]: finished, [pr(41)]: { resume_scene: 80, resumeTime: 2000 } };
  assert.equal(homeReading(pages, episodes, records, null).to, ep(42));
  delete records[ep(41)];
  assert.equal(homeReading(pages, episodes, records, null).to.path, pr(41));
});

test('Guest rereads preserve the next preview without changing the saved scene or another account', t => {
  const prior = globalThis.window;
  t.after(() => { if (prior === undefined) delete globalThis.window; else globalThis.window = prior; });
  const localStorage = {
    getItem(key) { return this[key] ?? null; },
    setItem(key, value) { this[key] = String(value); },
    removeItem(key) { delete this[key]; },
  };
  globalThis.window = { localStorage };
  const resume = 'albumsResume:' + ep(41);
  const set = (key, scene) => albumProgressMethods.setLocalSceneNumber.call({ sceneCount: 80 }, key, scene);
  set('cbr.reading:reader:' + resume, 80);
  assert.equal(visible(guestProgress(localStorage)).has(ep(42)), false);
  set(resume, 80);
  set(resume, 6);
  assert.equal(guestProgress(localStorage)[ep(41)].resume_scene, 6);
  assert.equal(visible(guestProgress(localStorage)).has(ep(42)), true);
  set(resume, null);
  assert.equal(visible(guestProgress(localStorage)).has(ep(42)), false);
});

test('An introduction, partially read episode, bookmark or reset never advances the next episode', () => {
  assert.deepEqual([...visible({})], [ep(0), ep(1)]);
  for (const row of [{ resume_scene: 79 }, { bookmark_scene: 80 }, { reading_status: 'not_started', resume_scene: 80 }]) {
    const allowed = visible({ [ep(40)]: finished, [ep(41)]: row });
    assert.ok(allowed.has(ep(41)) && !allowed.has(ep(42)) && !allowed.has(pr(41)));
  }
});

test('A ranking alone does not unlock future episodes or story scenes in Quick Jump or Spotlight', () => {
  const records = { [pr(41)]: { ...finished, page_path: pr(41) } };
  const allowed = visible(records);
  assert.ok(allowed.has(pr(41)) && !allowed.has(ep(41)) && !allowed.has(ep(42)));
  const items = pages.map(({ path }) => ({ path, season: activeEditionId, type: 'episode', isRanking: path.startsWith('/albums/pr/') }));
  const search = readingSearch(pages, items, { userId: 'one', authReady: true, records });
  assert.deepEqual(search.sceneLimits, { [pr(41)]: 80 });
  const story = readingSearch(pages, items, { userId: 'one', authReady: true, records: { [ep(41)]: finished } });
  assert.equal(story.sceneLimits[ep(41)], 80);
  assert.equal(story.sceneLimits[ep(42)], undefined);
  assert.equal(story.sceneLimits[pr(41)], undefined);
});

test('Each season reveals only the next published installment, with rankings after all parts', () => {
  const paths = ['/albums/s2/episode19.5/', '/albums/s2/episode20part1/', '/albums/s2/episode20part2/',
    '/albums/s2/episode21/', '/albums/pr/s2pr20/', '/albums/s3/Episode1/', '/albums/s3/Episode2/'];
  const split = previewIndex(paths.map(page).reverse());
  const first = availablePreviews(split, { [paths[1]]: finished });
  assert.ok(first.has(paths[0]) && first.has(paths[2]) && !first.has(paths[3]) && !first.has(paths[4]));
  const second = availablePreviews(split, { [paths[2]]: finished });
  assert.ok(second.has(paths[3]) && second.has(paths[4]) && second.has(paths[5]) && !second.has(paths[6]));
});

test('Warning badges identify map, history, Spotlight, collections, and unrevealed album destinations', () => {
  const allowed = visible({ [ep(41)]: finished });
  for (const target of ['/community-tile-map/?episode=41', '/civilizations/s5/', '/civilizations/s5/tang/',
    '/spotlight/', '/collections/', '/albums/pr/', { path: '/albums/', query: { edition: 'pr' } }, ep(43), pr(42)]) {
    assert.equal(spoilerDestination(target, allowed), true);
  }
  for (const target of ['/support/', '/start-here/', '/albums/', ep(42), { path: pr(41) }]) {
    assert.equal(spoilerDestination(target, allowed), false);
  }
});

test('Concealed archive entries remain findable by episode and narrator without leaking title matches', () => {
  const item = concealEntry(archiveEntry(pages[6], { id: activeEditionId }));
  assert.equal(item.title, 'Episode 42');
  assert.equal(filterArchive([item], 'penguins').length, 0);
  assert.equal(filterArchive([item], '42').length, 1);
  assert.equal(filterArchive([item], 'Narrator').length, 1);
});

test('The first paint and all spoiler controls share the saved choice, including legacy preferences', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const check = expected => {
    const attributes = {};
    runInNewContext(spoilerHeadScript, { window: { localStorage: storage }, document: {
      documentElement: { setAttribute(name, value) { attributes[name] = value; } },
    } });
    assert.equal('data-hide-spoilers' in attributes, expected === true);
    assert.equal(readSpoilerChoice(storage), expected);
  };
  check(null);
  data.set('cbr.search.hideSpoilers.v1', 'true');
  check(true);
  data.set('cbr.home.hideSpoilers', 'false');
  check(false);
  const library = reactive({ userId: 'one', authReady: true, records: { [ep(41)]: finished } });
  const state = createSpoilers(pages, library, storage);
  state.ready = true;
  state.setHidden(true);
  check(true);
  assert.equal(state.warns(ep(42)), false);
  library.userId = 'two';
  library.records = {};
  assert.equal(state.warns(ep(42)), true);
  state.setHidden(false);
  check(false);
  assert.equal(data.get(spoilerKey), 'false');
  assert.equal(state.warns('/community-tile-map/'), false);
});
