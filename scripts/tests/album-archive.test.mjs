import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getEdition } from '../../src/.vuepress/data/editions.js';
import { randomCover } from '../../src/.vuepress/theme/components/albums/albumImages.mjs';
import { archiveEntries, archiveGroups, filterArchive } from '../../src/.vuepress/theme/components/albums/archiveModel.mjs';
import { archiveControls, archiveQuery, rememberArchive, takeArchiveScroll } from '../../src/.vuepress/theme/components/albums/library/archiveState.mjs';
import { guestProgress } from '../../src/.vuepress/theme/components/albums/library/readingStorage.js';
import { archiveMapEpisode, archiveReadingReturn } from '../../src/.vuepress/theme/components/albums/library/readingReturn.js';
import { episodeMapRoute } from '../../src/shared/episodeMap.mjs';
import { archivedVotingBackLink } from '../../src/shared/votingSeasons.mjs';
import mapConfig from '../../src/shared/officialMapConfig.json' with { type: 'json' };

const page = (path, title, day, fields) => ({ path: '/albums/' + path + '/', frontmatter: {
  title, date: '2026-01-' + String(day).padStart(2, '0'), release_date: 'January ' + day + ', 2026',
  scene_count: 80, ...fields,
} });
test('season banners choose only available opening scenes and fall back to the album cover', () => {
  const images = ['first.jpg', '', 'last.jpg'];
  assert.equal(randomCover(images, 'default.jpg', () => 0), 'first.jpg');
  assert.equal(randomCover(images, 'default.jpg', () => 0.99), 'last.jpg');
  assert.equal(randomCover([''], 'default.jpg'), 'default.jpg');
});

const episodes = [
  page('s5/Episode0', 'Episode 00: Dramatis Personae', 1),
  page('s5/Episode1', 'Episode 01: An Even REDDER Sea', 2, { narrated_by: 'TPangolin' }),
  page('s5/Episode5', 'Episode 5: The Call Of The Land', 4),
  page('s5/Episode11', 'Episode 11: Example', 5),
  page('s5/Episode41', 'Episode 41: On the Eve of Ragnarök', 11),
  page('s5/Episode42', 'Episode 42: Hidden', 12, { exclude: true }),
  page('s50/Episode1', 'Episode 1: Another season', 13),
];
test('album search isolates episode numbers from dates, season codes and other episode numbers', () => {
  const rows = archiveEntries([...episodes].reverse(), getEdition('s5'));
  assert.deepEqual(rows.map(row => row.displayNumber), ['00', '01', '05', '11', '41']);
  assert.equal(rows[0].intro, true);
  assert.equal(rows[1].title, 'An Even REDDER Sea');
  const matches = input => filterArchive(rows, input).map(row => row.number);
  for (const input of ['1', '#1', '01', 'Ep. 1', 'Episode 1', 'S5E1', 'tpangolin', 'REDDEr sea']) {
    assert.deepEqual(matches(input), [1], input);
  }
  assert.deepEqual(matches('5'), [5]);
  assert.deepEqual(matches('S4E1'), []);
  assert.deepEqual(matches('Ragnarok'), [41]);
  assert.deepEqual(matches('Ragnraok'), [41]);
  assert.equal(matches('2026').length, rows.length);
  assert.deepEqual(matches('41.5'), []);
});

test('archive order and search preserve split parts, decimal installments, original arcs and cycles', () => {
  const s2 = getEdition('s2');
  const parts = [1, 2, 3].map(part => page('s2/episode20part' + part, 'Episode 20 – Part ' + part + ': Title', 19 + part));
  const pages = Array.from({ length: 19 }, (_, index) => page('s2/episode' + (index + 1), 'Episode ' + (index + 1), index + 1));
  const rows = archiveEntries([...pages, ...parts, page('s2/episode21', 'Episode 21', 23), page('s2/episode22', 'Episode 22', 24)], s2);
  assert.deepEqual(filterArchive(rows, '20').map(item => item.part), [1, 2, 3]);
  assert.equal(filterArchive(rows, 'S2E20P2')[0].title, 'Title');
  const reversed = archiveGroups(rows, 'desc');
  assert.equal(reversed[0].cycle, 'Cycle Two');
  assert.equal(reversed.at(-1).arc.title, 'Stirred Embers');
  assert.equal(reversed.at(-1).entries.at(-1).number, 1);
  assert.deepEqual(reversed.flatMap(group => group.entries), [...rows].reverse());
  assert.equal(archiveGroups(filterArchive(rows, '20'), 'desc')[0].arc.title, 'Centuries Of Agony');
  const decimal = archiveEntries([page('s4/Episode41.5', 'T800 Flythrough', 2)], getEdition('s4'));
  assert.equal(filterArchive(decimal, '41.5')[0].title, 'T800 Flythrough');
  assert.equal(filterArchive(decimal, '41').length, 0);
});

test('ranking seasons support early archive links, the final ranking and named season filters', () => {
  const rows = archiveEntries([
    page('pr/pr37', 'Power Rankings: Episode 37', 2), page('pr/prfinal', 'Final Community Rankings', 4),
    page('pr/s5pr37', 'Power Rankings: Episode 37', 6),
  ], getEdition('pr'));
  assert.deepEqual(rows.map(item => item.season), ['s1', 's1', 's5']);
  assert.equal(filterArchive(rows, '37').length, 2);
  assert.equal(filterArchive(rows, 'S5PR37')[0].season, 's5');
  assert.equal(filterArchive(rows, 'Final')[0].label, 'Final Community Rankings');
  const controls = archiveControls({ q: '37', sort: 'asc', season: 's5' });
  for (const path of ['/albums/pr/', '/albums/']) {
    const query = archiveQuery({ path }, controls, 'pr');
    assert.equal(query.edition, path === '/albums/' ? 'pr' : undefined);
    assert.deepEqual(archiveControls(query), controls);
    rememberArchive(rows[2].path, { path, query }, 572);
    assert.equal(takeArchiveScroll({ path, query: { ...query, season: 's1' } }), null);
    assert.equal(takeArchiveScroll({ path, query }), 572);
  }
  assert.equal(archiveQuery({ path: '/albums/' }, controls, 's5').season, undefined);
  assert.equal(archiveControls({ season: ['s1'] }).rankingSeason, '');
});

test('guest reading indicators exclude account positions and restore the unqualified landing page', () => {
  const path = episodes[1].path;
  const values = new Map([['albumsResume:' + path, '17'], ['cbr.reading:someone:albumsResume:' + path, '99']]);
  assert.equal(guestProgress({ keys: () => values.keys(), getItem: key => values.get(key) })[path].resume_scene, 17);
  rememberArchive(path, { path: '/albums/', query: { edition: 's5' } }, 412);
  assert.equal(takeArchiveScroll({ path: '/albums/', query: {} }, 's5'), 412);
});

test('Season map starts at Episode 1 and follows the furthest published episode reached in this season', () => {
  const rows = archiveEntries(episodes, getEdition('s5'));
  const records = {};
  const target = () => episodeMapRoute(archiveMapEpisode(rows, records, mapConfig.episodeMarkers));
  assert.deepEqual(target(), { path: '/community-tile-map/', query: { episode: '1' } });
  records[rows[0].path] = { reading_status: 'finished' };
  records['/albums/s4/Episode30/'] = { resume_scene: 15 };
  records['/albums/pr/s5pr21/'] = { reading_status: 'finished' };
  records[episodes[5].path] = { reading_status: 'finished' };
  assert.equal(target().query.episode, '1');
  records[rows[1].path] = { reading_status: 'finished' };
  assert.equal(archiveReadingReturn(rows, records).to.path, rows[2].path);
  assert.equal(target().query.episode, '1');
  records[rows[3].path] = { reading_status: 'finished', updated_at: '2026-01-01' };
  records[rows[2].path] = { reading_status: 'in_progress', resume_scene: 37, updated_at: '2026-02-01' };
  assert.equal(target().query.episode, '11');
  records[rows[4].path] = { reading_status: 'in_progress' };
  assert.equal(target().query.episode, '41');
  records[rows[4].path] = { reading_status: 'not_started', bookmark_scene: 5 };
  assert.equal(target().query.episode, '11');
  assert.equal(archiveMapEpisode(rows, records, [{ episode: '1' }, { episode: '9' }, { episode: '12' }]), '9');
});

test('Season map respects guest reading positions and ignores positions belonging to other accounts', () => {
  const rows = archiveEntries(episodes, getEdition('s5'));
  const values = new Map([['albumsResume:' + rows[2].path, '12'], ['cbr.reading:another:albumsResume:' + rows[4].path, '23']]);
  const episode = () => archiveMapEpisode(rows, guestProgress({ keys: () => values.keys(), getItem: key => values.get(key) }), mapConfig.episodeMarkers);
  assert.equal(episode(), '5');
  values.set('albumsBookmark:' + rows[3].path, '31');
  assert.equal(episode(), '11');
});

test('Voting results returns to the original album view, with a season fallback for direct visits', () => {
  for (const [to, label] of [['/albums/s5/Episode41/', 'Back to episode'],
    ['/albums/pr/s5pr41/', 'Back to Power Rankings']]) {
    assert.deepEqual(archivedVotingBackLink(5, to), { to, label });
  }
  for (const invalid of [undefined, 'https://example.org/', '//example.org/', '/albums/s4/',
    '/albums/s4/Episode41/', '/albums/pr/s4pr41/',
    '/albums/?edition=s4', '/voting/s5/hub/?week=1', '/voting/s6/']) {
    assert.equal(archivedVotingBackLink(5, invalid).to, '/albums/?edition=s5');
  }
  assert.equal(archivedVotingBackLink(5, '/voting/s5/?week=3').to, '/voting/s5/?week=3');
  assert.equal(archivedVotingBackLink(5, '/voting/s5/results/?week=1#region').to, '/voting/s5/results/?week=1#region');
  for (const path of ['/albums/s5/', '/albums/']) {
    const query = archiveQuery({ path }, archiveControls({ q: 'Ragnarok', sort: 'desc', reading: 'finished' }), 's5');
    const origin = { path, query };
    rememberArchive('/voting/s5/hub/', origin, 147);
    const url = path + '?' + new URLSearchParams(query);
    assert.deepEqual(archivedVotingBackLink(5, url), { to: url, label: 'Back to Season 5 albums' });
    assert.equal(takeArchiveScroll(origin, 's5'), 147);
    assert.equal(takeArchiveScroll(origin, 's5'), null);
  }
});

test('Continue Reading uses the selected season, then the first unread episode after completed installments', () => {
  const rows = archiveEntries(episodes, getEdition('s5'));
  const records = {};
  const finished = entry => { records[entry.path] = { page_path: entry.path, reading_status: 'finished' }; };
  assert.equal(archiveReadingReturn(rows, records), null);
  finished(rows[1]);
  finished(rows[3]);
  assert.deepEqual(archiveReadingReturn(rows, records).to, { path: rows[2].path, hash: '#scene-1' });
  records[rows[4].path] = { page_path: rows[4].path, resume_scene: 17 };
  records.other = { page_path: '/albums/s4/Episode1/', resume_scene: 33, updated_at: '2026-01-11' };
  assert.deepEqual(archiveReadingReturn(rows, records).to, { path: rows[4].path, hash: '#scene-17' });
  rows.forEach(finished);
  assert.equal(archiveReadingReturn(rows, records).label, 'Read again');
  assert.equal(archiveReadingReturn(rows, records).to.path, rows[1].path);
});
