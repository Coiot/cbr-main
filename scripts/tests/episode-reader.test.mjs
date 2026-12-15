import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  episodeHeading, indexEpisode, readerPreferences, sceneResults, visibleReactions,
} from '../../src/.vuepress/theme/components/albums/readerModel.mjs';
import { albumAccountComputed } from '../../src/.vuepress/theme/components/albums/behavior/albumAccount.js';
import { albumProgressComputed, albumProgressMethods } from '../../src/.vuepress/theme/components/albums/behavior/albumProgress.js';
import { albumSnapshotComputed } from '../../src/.vuepress/theme/components/albums/behavior/albumSnapshot.js';
import { albumViewingMethods } from '../../src/.vuepress/theme/components/albums/behavior/albumViewing.js';

test('episode support invitations wait for account checks and exclude active supporters', () => {
  const visible = state => albumAccountComputed.showSupportInvite.call(state);
  const member = { authReady: true, authUser: { id: 'reader' }, authProfile: { can_edit: false, supporter_status: 'none' } };
  assert.equal(visible({ authReady: false }), false);
  assert.equal(visible({ authReady: true, authUser: null }), true);
  assert.equal(visible(member), true);
  assert.equal(visible({ ...member, authProfile: { can_edit: false, supporter_status: 'expired' } }), true);
  assert.equal(visible({ ...member, authProfile: { can_edit: true, supporter_status: 'active' } }), false);
  assert.equal(visible({ ...member, authProfile: { can_edit: true, site_owner: true } }), false);
  assert.equal(visible({ ...member, authProfile: null }), false);
  assert.equal(visible({ ...member, supporterChecking: true }), false);
  assert.equal(visible({ ...member, supporterCheckFailed: true }), false);
});

test('reader headings keep multipart episodes, episode zero and historical labels distinct', () => {
  const heading = (path, edition, title) => episodeHeading({ path, frontmatter: { edition, title } });
  assert.deepEqual(heading('/albums/s2/episode20part2/', 'S2', 'Episode 20 – Part 2: The Widening Gulf'),
    { edition: 'Season 2', label: 'Episode 20 · Part 2', title: 'The Widening Gulf' });
  assert.deepEqual(heading('/albums/s5/Episode0/', 'S5', 'Episode 00: Dramatis Personae'),
    { edition: 'Season 5', label: 'Episode 0', title: 'Dramatis Personae' });
  assert.equal(heading('/albums/mk2/part1/', 'MK2', 'Part 1: The Beginning').label, 'Part 1');
});

test('scene search conceals all unread metadata even on a direct jump', () => {
  const { entries } = indexEpisode([
    { scene_number: 5, scene_title: '5', narration: 'At the start' },
    { scene_number: 5, scene_title_html: '<b>Québec</b>', narration: 'A <em>new</em> city', slide_url: 'secret.jpg' },
  ]);
  assert.equal(entries[0].title, '');
  assert.deepEqual(sceneResults(entries, '', 1)[1], { number: 2, hidden: true });
  assert.deepEqual(sceneResults(entries, '2', 1), [{ number: 2, hidden: true }]);
  assert.deepEqual(sceneResults(entries, 'quebec', 1), []);
  const [match] = sceneResults(entries, 'quebec city', 2);
  assert.equal(match.number, 2);
  assert.equal(match.title, 'Québec');
  assert.equal(match.excerpt, 'A new city');
  assert.equal(match.image, 'secret.jpg');
});

test('narration fills the card by default and legacy event markers are ignored', () => {
  const defaults = { size: null, width: 'Wide', sticky: false, showThumbnails: true, spoilers: true };
  assert.deepEqual(readerPreferences(), defaults);
  assert.deepEqual(readerPreferences('invalid'), defaults);
  assert.deepEqual(readerPreferences('{"size":200,"width":"huge","spoilers":"false","markers":true}'), defaults);
  assert.deepEqual(readerPreferences('{"size":19,"width":"Standard","markers":false,"spoilers":false}'),
    { ...defaults, size: 19, spoilers: false });
  assert.deepEqual(readerPreferences('{"width":"Narrow","markers":true}'), { ...defaults, width: 'Narrow' });
  for (const width of ['Narrow', 'Standard', 'Wide']) {
    const prefs = { ...defaults, size: 18, width, sticky: true, spoilers: false };
    assert.deepEqual(readerPreferences(JSON.stringify(prefs)), prefs);
  }
});

test('thumbnail visibility defaults on and saves independently of spoilers and sticky controls', () => {
  assert.equal(readerPreferences('{"showThumbnails":"false"}').showThumbnails, true);
  for (const showThumbnails of [true, false]) {
    const prefs = { ...readerPreferences(), showThumbnails, sticky: true, spoilers: true };
    assert.deepEqual(readerPreferences(JSON.stringify(prefs)), prefs);
  }
});

test('a selected reaction stays in the mobile shortcuts without reordering the full palette', () => {
  const options = ['a', 'b', 'c', 'd', 'e'].map(key => ({ key }));
  assert.deepEqual(visibleReactions(options, 'e').map(item => item.key), ['a', 'b', 'e']);
  assert.deepEqual(visibleReactions(options, 'b').map(item => item.key), ['a', 'b', 'c']);
  assert.deepEqual(options.map(item => item.key), ['a', 'b', 'c', 'd', 'e']);
});

test('the episode header only offers an earlier published map', () => {
  const previous = (episodeSnapshotNumber, hasEpisodeSnapshot = true) =>
    albumSnapshotComputed.previousPublishedMap.call({ episodeSnapshotNumber, hasEpisodeSnapshot });
  assert.equal(previous('14'), '13');
  assert.equal(previous('14', false), '');
  assert.equal(previous('1'), '');
});

test('loading a bookmark leaves the resume scene and initial scroll position alone', () => {
  const ctx = { lastSeenScene: 44, sceneCount: 110, bookmarkKey: 'a', getLocalSceneNumber: () => 14 };
  albumProgressMethods.loadBookmarkLocal.call(ctx);
  assert.equal(ctx.bookmarkedScene, 14);
  assert.equal(albumProgressComputed.resumeScene.call(ctx), 44);
  ctx.lastSeenScene = 0;
  assert.equal(albumProgressComputed.resumeScene.call(ctx), null);
});

test('undo only restores a bookmark if the account, episode and current placement still match', () => {
  const saved = [];
  const ctx = {
    readerNotice: { change: { previous: 14, number: 44, key: 'a' } },
    saveBookmark: number => saved.push(number), notifyReader() {},
    bookmarkKey: 'b', bookmarkedScene: 44,
  };
  albumProgressMethods.undoBookmark.call(ctx);
  ctx.bookmarkKey = 'a';
  ctx.bookmarkedScene = 50;
  albumProgressMethods.undoBookmark.call(ctx);
  assert.deepEqual(saved, []);
  ctx.bookmarkedScene = 44;
  albumProgressMethods.undoBookmark.call(ctx);
  assert.deepEqual(saved, [14]);
});

test('a delayed cloud response can supply a bookmark without undoing a scene jump', async () => {
  let respond;
  const query = {
    select() { return this; }, eq() { return this; },
    maybeSingle() { return new Promise(resolve => { respond = resolve; }); },
  };
  const local = { bookmark: null, resume: 3 };
  const ctx = {
    $page: { path: '/albums/s5/Episode14/' }, authUser: { id: 'user' }, useCloud: true,
    bookmarkKey: 'bookmark', resumeKey: 'resume', supabase: { from: () => query },
    getLocalSceneNumber: key => local[key],
    setLocalSceneNumber(key, value) { local[key] = value; },
  };
  const load = albumProgressMethods.loadCloudState.call(ctx);
  local.resume = ctx.lastSeenScene = 44;
  respond({ data: { bookmark_scene: 14, resume_scene: 3 } });
  await load;
  assert.equal(ctx.lastSeenScene, 44);
  assert.equal(ctx.bookmarkedScene, 14);
  assert.deepEqual(local, { bookmark: 14, resume: 44 });
});

test('the floating jump appears only when the inline controls have scrolled out of view', () => {
  let bottom = 60;
  const ctx = { readerPrefs: readerPreferences(), $refs: { readerControls: { $el: { getBoundingClientRect: () => ({ top: bottom - 60, bottom }) } } } };
  for (const edge of [60, 1, 0, -500, 10]) {
    bottom = edge;
    albumViewingMethods.updateReaderPosition.call(ctx);
    assert.equal(ctx.pastReaderControls, edge <= 0);
  }
  ctx.readerPrefs.sticky = true;
  bottom = 60;
  albumViewingMethods.updateReaderPosition.call(ctx);
  assert.equal(ctx.pastReaderControls, true);
  ctx.$refs = {};
  albumViewingMethods.updateReaderPosition.call(ctx);
  assert.equal(ctx.pastReaderControls, false);
});

test('reader shortcuts leave typing and open dialogs alone', () => {
  const ctx = { hasScenes: true };
  const event = { key: 'g', preventDefault: () => assert.fail('shortcut intercepted input') };
  albumViewingMethods.handleKeydown.call(ctx, { ...event, target: { matches: () => true } });
  albumViewingMethods.handleKeydown.call(ctx, { ...event, target: { closest: s => s.includes('dialog,') } });
  albumViewingMethods.handleKeydown.call({ ...ctx, readerPanel: 'settings' }, event);
  assert.equal(ctx.readerPanel, undefined);
});

test('rotating a phone keeps the same position within the scene, including under sticky controls', t => {
  const original = globalThis.window;
  t.after(() => { if (original === undefined) delete globalThis.window; else globalThis.window = original; });
  let height = 1000, scrollY = 1160;
  globalThis.window = {
    innerWidth: 375, innerHeight: 667,
    scrollBy({ top, behavior }) { assert.equal(behavior, 'instant'); scrollY += top; },
  };
  const ctx = {
    ...albumViewingMethods, readerPrefs: { sticky: true },
    $refs: { readerControls: { $el: { offsetHeight: 90 } } },
    activeSceneIndex: 1, saveResumeScene() { assert.fail('rotation wrote progress'); },
    handleScroll() { this.updateActiveFromScroll(); },
    _sceneElements: [0, 1, 2].map(i => ({
      isConnected: true,
      getBoundingClientRect() { return { top: height * i - scrollY, bottom: height * (i + 1) - scrollY, height }; },
    })),
  };
  ctx.updateActiveFromScroll();
  height = 1400;
  ctx.$refs.readerControls.$el.offsetHeight = 70;
  Object.assign(window, { innerWidth: 844, innerHeight: 390 });
  ctx.handleReaderResize();
  assert.equal(scrollY, 1400 + 350 - 70);
  assert.equal(ctx.activeSceneIndex, 1);
  window.innerHeight = 300;
  ctx.handleReaderResize();
  assert.equal(scrollY, 1680, 'a keyboard height change should not move the page');
  scrollY = 4600;
  ctx.activeSceneIndex = 2;
  ctx.updateActiveFromScroll();
  window.innerWidth = 320;
  ctx.handleReaderResize();
  assert.equal(scrollY, 4600, 'reading comments should not pull the last scene back into view');
});

test('previous episode cards cannot write progress while a new episode is loading', t => {
  const original = globalThis.window;
  t.after(() => { if (original === undefined) delete globalThis.window; else globalThis.window = original; });
  let cancelled;
  globalThis.window = { cancelAnimationFrame(id) { cancelled = id; } };
  const detached = { isConnected: false, getBoundingClientRect: () => ({ top: 0, bottom: 0, height: 0 }) };
  const ctx = {
    ...albumViewingMethods, activeSceneIndex: 0, readerPrefs: readerPreferences(),
    _scrollRaf: 17, _sceneElements: [detached, detached], _readingAnchor: { element: detached },
    saveResumeScene() { assert.fail('unread episode marked as read'); },
  };
  ctx.updateActiveFromScroll();
  ctx.resetSceneTracking();
  assert.equal(cancelled, 17);
  assert.equal(ctx._readingAnchor, null);
  assert.deepEqual(ctx._sceneElements, []);
  assert.equal(ctx.activeSceneIndex, 0);
});

test('scene jumps move focus to the chosen article or carousel without scrolling again', () => {
  const focused = [];
  const target = name => ({ focus(options) { assert.equal(options.preventScroll, true); focused.push(name); } });
  const ctx = {
    ...albumViewingMethods, $nextTick: callback => callback(),
    goToScene(n, behavior) { assert.equal(behavior, 'instant'); this.activeSceneIndex = n - 1; },
    _sceneElements: [target('old scene'), target('next scene')],
    $refs: { horizontalCarousel: { $el: target('slides') },
      cinematicOverlay: { focusSlide: () => focused.push('fullscreen') } },
  };
  ctx.jumpAndFocus(2);
  ctx.isToggle = true;
  ctx.jumpAndFocus(1);
  ctx.isCinematicFullscreen = true;
  ctx.jumpAndFocus(2);
  assert.deepEqual(focused, ['next scene', 'slides', 'fullscreen']);
});

test('opening mobile navigation suspends the underlying episode shortcuts', () => {
  const ctx = { hasScenes: true, $el: { closest: selector => selector === '.sidebar-open' } };
  for (const key of ['g', 'b', 'ArrowRight', 'End', 'f']) {
    albumViewingMethods.handleKeydown.call(ctx, { key, preventDefault: () => assert.fail(key) });
  }
  assert.equal(ctx.readerPanel, undefined);
});
