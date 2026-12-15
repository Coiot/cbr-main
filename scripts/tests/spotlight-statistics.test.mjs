import assert from 'node:assert/strict';
import test from 'node:test';
import {
  comparisonPlayers, comparisonProfiles, comparisonSeries, defaultComparison, metricEpisodes, reactionStats,
} from '../../src/.vuepress/theme/components/spotlight/statistics/statistics.mjs';

function album(number, part = '', visible = 2) {
  return {
    season: 's5', number, path: '/albums/s5/Episode' + number + part + '/', scene_count: 2,
    scenes: [{ number: 1 }, { number: 2, title: 'Second scene' }].slice(0, visible),
  };
}

function row(episode, scene, key, count) {
  return { page_path: episode.path, scene_number: scene, reaction_key: key, reaction_count: count };
}

test('Spotlight ranks only visible scenes, combines episode parts and preserves zeroes in trends', () => {
  const one = album(1), two = album(2, 'Part1'), other = album(2, 'Part2', 1);
  const stats = reactionStats([other, two, one, album(0)], [
    row(one, 2, 'laugh', 5), row(two, 1, 'mindblown', 2), row(other, 1, 'tears', 3),
    row(other, 2, 'laugh', 10), row(album(3), 1, 'rip', 40), row(one, 1, 'heart', -1),
    row({ path: '/albums/s4/Episode1/' }, 1, 'laugh', 20),
  ]);
  assert.equal(stats.total, 10);
  assert.equal(stats.sceneCount, 3);
  assert.deepEqual(stats.trend.map(item => [item.number, item.score]), [[0,0],[1,5],[2,5]]);
  assert.deepEqual(stats.topEpisodes.map(item => item.number), [2, 1]);
  assert.equal(stats.topEpisodes[0].best.to, '/albums/s5/Episode2Part2/#scene-1');
  assert.equal(stats.topScenes[0].title, 'Second scene');
});

test('Spotlight filters the chart and both leaderboards by mood and handles raw and grouped reactions', () => {
  const first = album(1), second = album(2);
  const rows = [
    row(first, 1, 'tears', 2), row(first, 1, 'RIP', 1), row(first, 2, 'laugh'),
    row(second, 2, 'mind-blow', 3), row(second, 2, 'mindblown', 1), row(second, 2, 'laugh', 2),
  ];
  const stats = key => reactionStats([first, second], rows, key);
  assert.equal(stats('heartbreak').total, 3);
  assert.equal(stats('heartbreak').topEpisodes[0].number, 1);
  assert.equal(stats('surprises').topScenes[0].score, 4);
  assert.deepEqual(stats('funny').trend.map(item => item.score), [1,2]);
  assert.equal(stats('funny').topEpisodes[0].best.topReaction, 'laugh');
  assert.deepEqual(reactionStats([], rows).topScenes, []);
});

function profile(name, ranks, season = 's5') {
  return {
    name, path: '/civilizations/' + season + '/' + name.toLowerCase() + '/',
    ranks: ranks.map((rank, episode) => ({ episode, rank })),
    territory: ranks.map((_, episode) => ({ episode, cities: 1, tiles: 7 })),
  };
}

test('Spotlight compares only completed episodes in the requested season, including episode zero', () => {
  const source = [profile('Alpha', [1,2,3,4]), profile('Beta', [4,3,2,1], 's4')];
  const albums = [album(0), album(1, 'Part1'), album(1, 'Part2', 0), album(2, '', 1), album(3)];
  assert.deepEqual(comparisonProfiles(source, 's5', albums, null), []);
  const visible = comparisonProfiles(source, 's5', albums, 2);
  assert.deepEqual(visible.map(p => p.name), ['Alpha']);
  assert.deepEqual(metricEpisodes(visible, 'rank'), [0]);
  assert.deepEqual(metricEpisodes(visible, 'tiles'), [0]);
  const older = comparisonProfiles(source, 's4', [{ ...album(0), season: 's4' }], 0);
  assert.deepEqual(older.map(p => p.name), ['Beta']);
  assert.deepEqual(metricEpisodes(older, 'rank'), [0]);
  assert.deepEqual(metricEpisodes(older, 'cities'), []);
});

test('Spotlight comparison defaults use the latest visible poll and URL choices must be distinct roster members', () => {
  const source = [profile('Alpha', [3,1]), profile('Beta', [1,3]), profile('Gamma', [2,2])];
  const players = comparisonProfiles(source, 's5', [album(0), album(1)], 0);
  const defaults = defaultComparison(players);
  const names = query => comparisonPlayers(players, defaults, query).map(p => p.name);
  assert.deepEqual(names({}), ['Beta', 'Gamma']);
  assert.deepEqual(names({ firstCiv: 'alpha', secondCiv: 'beta' }), ['Alpha', 'Beta']);
  assert.deepEqual(names({ secondCiv: 'beta' }), ['Gamma', 'Beta']);
  assert.deepEqual(names({ firstCiv: 'gamma', secondCiv: 'gamma' }), ['Gamma', 'Beta']);
  assert.deepEqual(names({ firstCiv: 'unknown', secondCiv: ['alpha'] }), ['Beta', 'Gamma']);
});

test('Spotlight chart puts first place at the top and keeps missing records separate from zero territory', () => {
  const civ = profile('Alpha', [2,1,3]);
  civ.territory = [{ episode: 0, tiles: 7 }, { episode: 2, tiles: 0 }];
  const rank = comparisonSeries([civ], [0,1,2], 'rank');
  assert.equal(rank.top, '#1');
  assert.deepEqual(rank.paths[0], [[[0,50],[50,0],[100,100]]]);
  const land = comparisonSeries([civ], [0,1,2], 'tiles');
  assert.deepEqual(land.series[0], [7, undefined, 0]);
  assert.deepEqual(land.paths[0], [[[0,0]],[[100,100]]]);
  assert.deepEqual(comparisonSeries([civ], [0,2], 'tiles').paths, land.paths);
  assert.deepEqual(comparisonSeries([civ], [0], 'rank').positions, [50]);
});
