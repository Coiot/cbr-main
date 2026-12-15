import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readingSearch, rememberSearchVisit } from '../../src/.vuepress/theme/components/nav/search/readingSearch.mjs';

const guest = { authReady: true, userId: null };
function store(values = {}) {
  return {
    keys: () => Object.keys(values),
    getItem: key => values[key] ?? null,
    setItem: (key, value) => values[key] = value,
  };
}
const album = (season, name, isRanking = false) => ({
  id: name, type: 'episode', title: name, season, isRanking,
  path: `/albums/${isRanking ? 'pr' : season}/${name}/`,
});
const early = album('s5', 'Episode0');
const earlierPR = album('s5', 's5pr0', true);
const current = album('s5', 'Episode1');
const currentPR = album('s5', 's5pr1', true);
const later = album('s5', 'Episode2');
const other = album('s4', 'Episode1');
const civ = { type: 'competitor', season: 's5', title: 'Tang', to: '/civilizations/s5/tang/' };
const scene = (item, n) => ({ type: 'scene', path: item.path + '#scene-' + n });
const search = (library, storage, albums = [early, earlierPR, current, currentPR, later, other]) =>
  readingSearch(albums.map(({ path }) => ({ path, frontmatter: { scene_count: 20 } })), [...albums, civ], library, storage);

test('Quick Jump returns to the latest guest scene and hides unread results from both worker and palette', () => {
  const storage = store({
    [`albumsResume:${current.path}`]: '5', [`albumsResumeUpdated:${current.path}`]: '200',
    [`albumsBookmark:${current.path}`]: '13', [`albumsBookmarkUpdated:${current.path}`]: '300',
    [`albumsResume:${other.path}`]: '-2',
  });
  const { resume, sceneLimits, allows } = search(guest, storage);
  assert.equal(resume.season, current.season);
  assert.deepEqual(resume.to, { path: current.path, hash: '#scene-5' });
  assert.match(resume.subtitle, /Episode1 · Scene 5/);
  assert.deepEqual(sceneLimits, { [early.path]: 20, [earlierPR.path]: 20, [current.path]: 5 });
  assert.deepEqual([resume, current, scene(current, 5), scene(current, 6), currentPR, later, other, civ, { type: 'mapCity' }]
    .filter(allows), [resume, current, scene(current, 5), civ]);
});

test('Quick Jump isolates account progress, honors completion and reset, and clamps old saves', () => {
  const storage = store({ [`albumsResume:${later.path}`]: '8' });
  const account = { userId: 'reader', authReady: true, records: {
    [early.path]: { reading_status: 'not_started', bookmark_scene: 9 },
    [current.path]: { resume_scene: 12, reading_status: 'finished' },
    [currentPR.path]: { resume_scene: 25, updated_at: '2026-01-01' },
  } };
  const result = search(account, storage);
  assert.equal(result.resume.isRanking, true);
  assert.equal(result.resume.path, scene(currentPR, 20).path);
  assert.equal(result.allows(scene(current, 20)), true);
  assert.equal(result.allows(early), false);
  assert.equal(result.allows(later), false);
  const loading = search({ authReady: false }, storage);
  assert.equal(loading.resume, null);
  assert.deepEqual(loading.sceneLimits, {});
});

test('Quick Jump keeps an independent spoiler boundary for each season and each part of a split episode', () => {
  const albums = [album('s2', 'episode19.5'), album('s2', 'episode20part1'), album('s2', 'episode20part2'),
    album('s2', 'episode20part3'), album('s2', 's2pr20', true), album('mk2', 'part12'), album('mk2', 'part13'),
    album('s1', 'pr37', true), album('s1', 'episode38')];
  const storage = store({ [`albumsResume:${albums[2].path}`]: '4', [`albumsBookmark:${albums[5].path}`]: '12',
    [`albumsResume:${albums[8].path}`]: '6' });
  const { allows, sceneLimits } = search(guest, storage, albums);
  assert.deepEqual(albums.filter(allows), [albums[0], albums[1], albums[2], albums[5], albums[7], albums[8]]);
  assert.equal(sceneLimits[albums[2].path], 4);
});

test('Quick Jump remembers distinct real destinations, dropping stale routes, query strings and other users’ visits', () => {
  const storage = store();
  const visit = (path, hash = '', id = null) => rememberSearchVisit({ path, hash, query: { arbitrary: 'private' } }, id, storage);
  visit(current.path, '#scene-1');
  visit(other.path);
  visit('/albums/s5/');
  visit('/albums/s5/removed/');
  visit(civ.to);
  visit(current.path, '#scene-4');
  visit(later.path, '#scene-7', 'reader');
  const { recent, allows } = search(guest, storage);
  assert.deepEqual(recent.map(item => item.path || item.to), [scene(current, 4).path, civ.to, other.path]);
  assert.deepEqual(recent.filter(allows), [civ]);
  assert.deepEqual(search({ authReady: true, userId: 'reader', records: {} }, storage).recent.map(item => item.path), [scene(later, 7).path]);
  for (const key of storage.keys()) assert.doesNotMatch(storage.getItem(key), /private/);
  storage.setItem(`albumsResume:${current.path}`, '5');
  assert.deepEqual(search(guest, storage).recent, [civ, other]);
});
