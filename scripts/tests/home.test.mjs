import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { activeEditionId, activeSeasonLabel, openingEpisodeNumber, openingEpisodePath } from '../../src/shared/seasons.mjs';
import { homeCard, homeFeed, homeReading, newReleases, openingExcerpt } from '../../src/.vuepress/theme/components/home/homeModel.mjs';
import { spoilerKey, spoilerHeadScript } from '../../src/.vuepress/theme/components/spoilers/preferences.mjs';
import { rememberSearchVisit } from '../../src/.vuepress/theme/components/nav/search/readingSearch.mjs';
import { archiveMapEpisode } from '../../src/.vuepress/theme/components/albums/library/readingReturn.js';

const episode = (number, extra = {}) => ({
  path: `/albums/${activeEditionId}/Episode${number}/`,
  frontmatter: {
    date: `2026-01-${String(number + 1).padStart(2, '0')}`, title: `Episode ${number}: Title ${number}`,
    scene_count: 80, image: `cover-${number}`, edition: activeEditionId, ...extra,
  },
});
const ranking = {
  path: `/albums/pr/${activeEditionId}pr5/`,
  frontmatter: { date: '2026-01-07', title: 'Power Rankings: Episode 5', scene_count: 21, pr: activeEditionId },
};
const pages = [episode(0), episode(2), episode(1), episode(3), episode(4), episode(6), episode(5), ranking];
const feed = homeFeed(pages);

test('Home features the latest published release, four earlier episodes and the matching rankings', () => {
  const result = homeFeed([...pages, episode(7, { exclude: true }), episode(8, { date: 'invalid' }),
    { path: '/albums/pr/', frontmatter: { date: '2027-01-01' } },
    { path: '/albums/pr/s99pr6/', frontmatter: { date: '2027-01-02' } },
    { path: '/albums/s99/Episode1/', frontmatter: { date: '2027-01-04' } }]);
  assert.equal(result.opening.path, openingEpisodePath);
  assert.equal(result.cover, 'cover-0');
  assert.equal(result.latest.title, 'Title 6');
  assert.deepEqual(result.recent.map(entry => entry.number), [5, 4, 3, 2]);
  assert.equal(result.ranking.path, ranking.path);
  assert.equal(result.rankedEpisode.path, episode(5).path);
  assert.equal(new Set(result.visiblePaths).size, 6);
});

test('Home never uses a regular episode as spoiler-safe artwork or links a ranking to another season', () => {
  const result = homeFeed([episode(5), { ...ranking, path: '/albums/pr/s1pr5/' }]);
  assert.equal(result.cover, undefined);
  assert.equal(result.rankedEpisode, undefined);
  assert.deepEqual(result.recent, []);
  assert.deepEqual(homeFeed([]).visiblePaths, []);
});

test('Start Here separates the optional introduction from the configured opening', () => {
  assert.equal(feed.opening.path, openingEpisodePath);
  assert.equal(feed.opening.title, 'Title ' + openingEpisodeNumber);
  assert.equal(feed.intro.path, episode(0).path);
  assert.equal(feed.intro.title, 'Title 0');
  assert.equal(homeFeed([episode(1)]).intro, undefined);
  assert.equal(homeFeed([episode(1), episode(0, { exclude: true })]).intro, undefined);
  assert.equal(homeReading(pages, feed.episodes, {}, null), null);
});

test('Start Here excerpts the real introduction without cutting a word in half', () => {
  const intro = 'Welcome back! Here are our first moves.';
  assert.equal(openingExcerpt(), '');
  assert.equal(openingExcerpt('  ' + intro + '  '), intro);
  assert.equal(openingExcerpt(intro + ' ' + 'More news '.repeat(20)), intro);
  const long = openingExcerpt('Opening '.repeat(30));
  assert.ok(long.length <= 160);
  assert.match(long, /Opening…$/);
});

test('Home uses a recent guest bookmark for both the card and Continue Reading, independently of map progress', () => {
  const path = episode(3).path;
  const records = {
    [path]: { resume_scene: 5, resumeTime: 1000, bookmark_scene: 21, bookmarkTime: 2000 },
    [episode(5).path]: { resume_scene: 2, resumeTime: 500 },
  };
  const reading = homeReading(pages, feed.episodes, records, null);
  assert.equal(reading.detail, activeSeasonLabel + ' · Episode 3');
  assert.equal(reading.label, 'Return to Bookmark');
  assert.equal(reading.scene, 21);
  assert.equal(reading.scenes, 80);
  const card = homeCard(feed.recent.find(entry => entry.number === 3), records, true, [path]);
  assert.deepEqual(card.to, { path, hash: '#scene-21' });
  assert.deepEqual(card.to, reading.to);
  assert.ok(card.hidden && !card.isNew);
  const markers = ['1', '3', '5', '6'].map(episode => ({ episode }));
  assert.equal(archiveMapEpisode(feed.episodes, {}, markers), '1');
  assert.equal(archiveMapEpisode(feed.episodes, records, markers), '5');
});

test('Home resumes other albums, clamps scene numbers and keeps power rankings identifiable with spoilers hidden', () => {
  const row = { page_path: ranking.path, resume_scene: 52, updated_at: '2026-02-01' };
  const reading = homeReading(pages, feed.episodes, { [ranking.path]: row }, 'reader');
  assert.equal(reading.detail, activeSeasonLabel + ' · Power Rankings · Episode 5');
  assert.deepEqual(reading.to, { path: ranking.path, hash: '#scene-21' });
  assert.equal(homeCard(feed.ranking, { [ranking.path]: row }, true, []).hidden, true);
});

test('Home shows the opening, first unread gap, and caught-up states for an account', () => {
  const records = {};
  const reading = () => homeReading(pages, feed.episodes, records, 'reader');
  assert.equal(reading(), null);
  const finish = number => {
    const path = episode(number).path;
    records[path] = { page_path: path, reading_status: 'finished', resume_scene: 80 };
  };
  finish(openingEpisodeNumber);
  finish(4);
  assert.equal(reading().to, episode(2).path);
  assert.equal(reading().remaining, 4);
  for (const n of [2, 3, 5, 6]) finish(n);
  assert.equal(reading().caughtUp, true);
  const latest = homeCard(feed.latest, records, true, [feed.latest.path]);
  assert.equal(latest.status, 'finished');
  assert.ok(!latest.hidden && !latest.isNew);
  assert.equal(latest.to, feed.latest.path);
});

test('Home badges start on the second visit, persist until opened, and are isolated by account', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  const prior = homeFeed(pages.filter(page => page !== ranking && page.path !== episode(6).path));
  const check = (user = null, records = {}) => newReleases(feed.visiblePaths, records, user, storage);
  assert.deepEqual(newReleases(prior.visiblePaths, {}, null, storage), []);
  assert.deepEqual(check(), [episode(6).path, ranking.path]);
  assert.deepEqual(check('reader'), []);
  assert.deepEqual(check(), [episode(6).path, ranking.path]);
  rememberSearchVisit({ path: episode(6).path, hash: '#scene-1' }, null, storage);
  assert.deepEqual(check(), [ranking.path]);
  assert.deepEqual(check(null, { [ranking.path]: { bookmark_scene: 4 } }), []);
  assert.deepEqual(check(), []);
  data.set('cbr.home.releases.v1', '{invalid');
  assert.deepEqual(check(), []);
});

test('Home protects the first paint only when the spoiler preference is saved', () => {
  const attributes = {};
  const document = { documentElement: { setAttribute(name, value) { attributes[name] = value; } } };
  const boot = getItem => runInNewContext(spoilerHeadScript, { window: { localStorage: { getItem } }, document });
  boot(() => { throw new Error('Storage denied'); });
  boot(() => 'false');
  assert.deepEqual(attributes, {});
  boot(key => key === spoilerKey ? 'true' : null);
  assert.ok('data-hide-spoilers' in attributes);
});
