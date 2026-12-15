import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bookmarkEntries, cacheAccountBookmarks, changeAccountBookmark, fetchAccountBookmarks,
  localBookmarks, storeBookmark, visibleBookmarks,
} from '../../src/.vuepress/theme/components/nav/bookmarkModel.mjs';
import { albumAccountMethods } from '../../src/.vuepress/theme/components/albums/behavior/albumAccount.js';

function storage() {
  const data = new Map();
  return { keys: () => [...data.keys()], getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
}
const path = '/albums/s5/Episode14/';

test('guest removal and Undo retain reading progress, time saved and account isolation', () => {
  const local = storage(), item = { path, scene: 24, savedAt: 100 };
  local.setItem('albumsResume:' + path, '36');
  storeBookmark(local, null, path, item);
  storeBookmark(local, 'a', path, { scene: 10, savedAt: 110 });
  storeBookmark(local, null, path, null);
  assert.deepEqual(localBookmarks(local, null), []);
  assert.deepEqual(localBookmarks(local, 'a'), [{ path, scene: 10, savedAt: 110 }]);
  assert.deepEqual(localBookmarks(local, 'b'), []);
  storeBookmark(local, null, path, item);
  assert.deepEqual(localBookmarks(local, null), [item]);
  assert.equal(local.getItem('albumsResume:' + path), '36');
});

test('bookmark previews follow the visible scene position and ignore unavailable destinations', () => {
  const page = { path, frontmatter: { edition: 'S5', title: 'Episode 14: Test', scenes: [
    { scene_number: 1, slide_url: 'start.jpg' }, { scene_number: 1, slide_url: 'second.jpg', slide_svg: 'second.svg' },
  ] } };
  const items = bookmarkEntries([{ path, scene: 2 }, { path, scene: 0 }, { path, scene: 3 },
    { path, scene: 1.5 }, { path: '/albums/private/', scene: 1 }], [page]);
  assert.equal(items.length, 1);
  assert.equal(items[0].image, 'second.svg');
  assert.equal(items[0].total, 2);
  assert.equal(items[0].caption, 'Season 5 · Episode 14');
  assert.equal(items[0].title, 'Test');
});

test('bookmark sorting respects save time, numeric season, multipart and decimal episodes', () => {
  const ids = ['s5/Episode10', 's5/Episode2.5', 's5/Episode2part2', 's4/episode1', 's5/Episode2', 's5/Episode0'];
  const pages = ids.map(id => ({ path: '/albums/' + id + '/', frontmatter: {
    edition: id.slice(0, 2), title: 'Title', scene_count: 80, scene_data_url: id + '.json',
  } }));
  const rows = pages.map(({ path }, i) => ({ path, scene: 1, savedAt: [60, 10, 30, 40, 50, 20][i] }));
  const items = bookmarkEntries(rows, pages);
  const order = sort => visibleBookmarks(items, sort, '').map(item => item.savedAt);
  assert.deepEqual(order('recent'), [60, 50, 40, 30, 20, 10]);
  assert.deepEqual(order('season'), [40, 20, 50, 30, 10, 60]);
  assert.deepEqual(items.map(item => item.path), rows.map(row => row.path));
  assert.equal(items[0].dataUrl, 's5/Episode10.json');
});

test('search matches accents, titles and exact Quick Jump episode and scene references', () => {
  const pages = [['Episode41', 'On the Eve of Ragnarök'], ['Episode4', 'The Beginning'], ['Episode14', 'Drunken Settler']]
    .map(([id, title]) => ({ path: '/albums/s5/' + id + '/', frontmatter: { title, edition: 'S5', scene_count: 100 } }));
  const items = bookmarkEntries(pages.map(({ path }, i) => ({ path, scene: [80, 8, 24][i], savedAt: i })), pages);
  const find = query => visibleBookmarks(items, 'recent', query).map(item => item.scene);
  assert.deepEqual(find('ragnarok'), [80]);
  assert.deepEqual(find('s5e14 scene 24'), [24]);
  assert.deepEqual(find('season 5 episode 4'), [8]);
  assert.deepEqual(find('ep. 4'), [8]);
  assert.deepEqual(find('scene 8'), [8]);
  assert.deepEqual(find('settler #24'), [24]);
  assert.deepEqual(find('s5e14 #2'), []);
  assert.deepEqual(find('nothing here'), []);
});

test('account saves keep their date through later progress updates even on older servers', () => {
  const local = storage();
  const first = '2026-03-01T00:00:00Z', later = '2026-04-01T00:00:00Z';
  const row = { page_path: path, bookmark_scene: 24, updated_at: first };
  const time = row => cacheAccountBookmarks(local, 'a', [row])[0].savedAt;
  assert.equal(time(row), Date.parse(first));
  assert.equal(time({ ...row, updated_at: later }), Date.parse(first));
  assert.equal(time({ ...row, updated_at: later, bookmark_scene: 27 }), Date.parse(later));
  assert.equal(time({ ...row, updated_at: later, bookmark_updated_at: first }), Date.parse(first));
  storeBookmark(local, 'b', path, { scene: 4, savedAt: 200 });
  cacheAccountBookmarks(local, 'a', []);
  assert.deepEqual(localBookmarks(local, 'a'), []);
  assert.equal(localBookmarks(local, 'b')[0].scene, 4);
});

test('account queries fall back for missing timestamp columns only', async () => {
  const columns = [];
  let error = { code: '42703' };
  const table = () => ({
    select(fields) { columns.push(fields); return this; },
    eq(key, value) { assert.deepEqual([key, value], ['user_id', 'a']); return this; },
    not(...args) {
      assert.deepEqual(args, ['bookmark_scene', 'is', null]);
      return columns.at(-1).includes('bookmark_updated_at') ? { error } : { data: [] };
    },
  });
  assert.deepEqual(await fetchAccountBookmarks(table, 'a'), []);
  assert.equal(columns.length, 2);
  error = new Error('Connection lost');
  await assert.rejects(fetchAccountBookmarks(table, 'a'), /Connection lost/);
  assert.equal(columns.length, 3);
});

test('remove and Undo target the expected bookmark without overwriting a newer save or resume scene', async () => {
  const item = { path, scene: 24, bookmarkTime: '2026-03-01T00:00:00Z' };
  const row = { page_path: path, user_id: 'reader', resume_scene: 38, bookmark_scene: 24 };
  let patch, filters;
  const table = {
    update(values) { patch = values; filters = {}; return this; },
    eq(key, value) { filters[key] = value; return this; },
    is(key, value) { assert.equal(value, null); return this.eq(key, value); },
    select() { return this; },
    maybeSingle() { return { data: Object.keys(filters).every(key => row[key] === filters[key]) ? Object.assign(row, patch) : null }; },
  };
  const change = restore => changeAccountBookmark(table, 'reader', item, restore, '*');
  await change(false);
  assert.deepEqual(patch, { bookmark_scene: null });
  assert.deepEqual(filters, { user_id: 'reader', page_path: path, bookmark_scene: 24 });
  await change(true);
  assert.deepEqual(filters, { user_id: 'reader', page_path: path, bookmark_scene: null });
  assert.deepEqual(patch, { bookmark_scene: 24, bookmark_updated_at: item.bookmarkTime });
  row.bookmark_scene = 39;
  assert.equal(await change(false), null);
  assert.equal(await change(true), null);
  assert.equal(row.bookmark_scene, 39);
  assert.equal(row.resume_scene, 38);
});

test('menu changes refresh only the active reader bookmark, leaving resume untouched', () => {
  const calls = [];
  const reader = { bookmarkKey: 'a:' + path, loadBookmarkLocal: () => calls.push('local'),
    loadBookmark: () => calls.push('cloud'), loadResumeLocal: () => calls.push('resume') };
  const update = menuKey => albumAccountMethods.handleBookmarkUpdate.call(reader, { detail: { menuKey } });
  update('b:' + path);
  update('a:/albums/s5/Episode1/');
  assert.deepEqual(calls, []);
  update(reader.bookmarkKey);
  assert.deepEqual(calls, ['local']);
});
