import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import yaml from 'yaml-front-matter';
import { getEdition } from '../../src/.vuepress/data/editions.js';
import { buildHistories } from '../../src/.vuepress/data/civilizationHistory.mjs';

const episode = (path, ...lines) => ({
  path: '/albums/' + path + '/', title: path,
  scenes: lines.map(narration => ({ narration })),
});
function history(season, albums) {
  const profiles = buildHistories(getEdition(season), albums);
  return name => profiles.find(item => item.name === name);
}
function rankings(season, ...slugs) {
  return history(season, slugs.map(slug => {
    const { scenes, title } = yaml.loadFront(readFileSync('src/albums/pr/' + slug + '.md', 'utf8'));
    return { path: '/albums/pr/' + slug + '/', scenes, title };
  }));
}

test('ranking labels follow the archived subject rather than a writer or a duplicated heading', () => {
  const one = rankings('s1', 'pr41', 'pr39', 'pr40', 'prfinal');
  assert.deepEqual(one('Khamug Khanate').ranks, [{ episode: 39, rank: 33, to: '/albums/pr/pr39/#scene-1' }]);
  assert.deepEqual(one('Moors').ranks.map(row => row.rank), [12, 12, 8]);
  assert.deepEqual(one('Kazakhs').ranks.map(row => row.episode), [39, 40, 41]);
  const two = rankings('s2', 's2pr10', 's2pr11');
  assert.equal(two('Tahiti').ranks[0].to, '/albums/pr/s2pr10/#scene-14');
  assert.equal(two('Spain').ranks[1].to, '/albums/pr/s2pr11/#scene-11');
  const three = rankings('s3', 's3pr9');
  assert.equal(three('The Comanche').ranks[0].rank, 60);
  assert.equal(three('Cambodia').ranks[0].rank, 55);
  assert.equal(three('The Yolngu').ranks[0].rank, 47);
});

test('rankings preserve original scene links, ignore graveyards and retain unknown slots', () => {
  const five = rankings('s5', 's5pr40', 's5pr15');
  assert.equal(five('Teotihuacan').ranks[0].rank, 7);
  assert.deepEqual(five('Bjarmians').ranks.at(-1), { episode: 40, rank: 1, to: '/albums/pr/s5pr40/#scene-21' });
  assert.equal(five('Ket').ranks.at(-1).rank, 12);
  const sample = history('s5', [{ path: '/albums/pr/s5pr0/', scenes: [
    { scene_title: 'Wassalou' }, { scene_title: 'Unknown', narration: 'Wassoulou and Japan' },
    { scene_title: 'The Ket', scene_number: '12' },
  ] }]);
  assert.equal(sample('Wassoulou').ranks[0].rank, 3);
  assert.equal(sample('Ket').ranks[0].to, '/albums/pr/s5pr0/#scene-3');
  assert.deepEqual(sample('Japan').ranks, []);
});

test('episode mentions distinguish similar names and ignore geographic references', () => {
  const two = history('s2', [episode('s2/episode1', 'Northern Yuan’s capital has grown. Yuan founds a city.', 'Northern Yuan alone.')]);
  assert.deepEqual(two('Yuan').appearances[0].scenes.map(s => s.number), [1]);
  assert.equal(two('Northern Yuan').appearances[0].scenes.length, 2);
  const five = history('s5', [episode('s5/Episode0', 'The main event.', 'Ma&rsquo;in’s borders.', 'Ma\'in and Ma’in.')]);
  assert.deepEqual(five("Ma'in").appearances[0].scenes.map(s => s.number), [2, 3]);
  const three = history('s3', [episode('s3/Episode1', 'North America and South America.', 'Central America', 'The USA')]);
  assert.deepEqual(three('America').appearances[0].scenes.map(s => s.number), [3]);
  assert.equal(three('Central America').appearances[0].scenes[0].number, 2);
});

test('mentions in headings, narration and reporter text link to a scene once per civilization', () => {
  const five = history('s5', [{ path: '/albums/s5/Episode1/', scenes: [
    { scene_title: 'NSW', narration: 'New South Wales', reporter: 'NSW and Tang' },
    { scene_title: 'Tang', reporter: 'NSW' },
  ] }]);
  const links = [{ number: 1, title: 'NSW' }, { number: 2, title: 'Tang' }];
  assert.deepEqual(five('New South Wales').appearances[0].scenes, links);
  assert.deepEqual(five('Tang').appearances[0].scenes, links);
});

test('split episodes stay in part order and keep each original URL', () => {
  const chapters = ['episode20part3', 'episode20.5', 'episode20part1', 'episode20part2'];
  const two = history('s2', chapters.map(slug => episode('s2/' + slug, 'PARG and PA-RG.')));
  const parts = two('Provisional All-Russian Government').appearances;
  assert.equal(two('Provisional All-Russian Government').episodeCount, 2);
  assert.deepEqual(parts.map(e => [e.number, e.part]), [[20, 1], [20, 2], [20, 3], [20.5, undefined]]);
  assert.equal(parts[0].path, '/albums/s2/episode20part1/');
  assert.equal(parts[0].scenes.length, 1);
});
