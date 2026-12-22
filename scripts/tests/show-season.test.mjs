import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeEditionId, currentSeason, openingEpisodePath, publishedEditions, isPublishedAlbum } from '../../src/shared/seasons.mjs';
import { albumEditions, albumNavItems, editionNavItems, editions, favoriteCivilizations } from '../../src/.vuepress/data/editions.js';
import { historyPath } from '../../src/.vuepress/data/historyLinks.mjs';
import { albumDescription } from '../../src/.vuepress/data/socialMetadata.mjs';
import { createTerritoryLoader } from '../../src/.vuepress/theme/components/history/currentTerritory.mjs';
import { territoryByOwner } from '../../src/.vuepress/theme/components/history/territory.mjs';

test('staging a season leaves the published archive and voting separate', () => {
  const next = currentSeason.number + 1;
  const upcoming = { id: 's' + next, competitors: [] };
  assert.equal(editions[0].id, activeEditionId);
  assert.ok(openingEpisodePath.startsWith('/albums/' + activeEditionId + '/'));
  assert.deepEqual(publishedEditions([upcoming, ...editions]), editions);
  assert.throws(() => publishedEditions([upcoming, ...editions], next), /Missing roster/);
  assert.ok(!isPublishedAlbum('/albums/' + upcoming.id + '/Episode0/'));
  assert.ok(!isPublishedAlbum('/albums/pr/' + upcoming.id + 'pr0/'));
  assert.ok(isPublishedAlbum('/voting/' + upcoming.id + '/'));
  assert.ok(isPublishedAlbum('/albums/pr/pr37/'));
  upcoming.competitors.push({name: 'Fixture'});
  assert.equal(publishedEditions([...editions, upcoming], next)[0], upcoming);
  assert.ok(favoriteCivilizations('Historical choice').includes('Historical choice'));
  assert.ok(favoriteCivilizations().includes(editions[0].competitors[0].name.trim()));
});

test('Albums lists Season 6 once and keeps the current season as the default', () => {
  const tabs = albumNavItems.filter(edition => edition.id === 's6');
  assert.equal(tabs.length, 1);
  assert.ok(albumEditions.includes(tabs[0]));
  assert.equal(editionNavItems[0].id, activeEditionId);
  if (currentSeason.number < 6) {
    assert.equal(tabs[0].upcoming, true);
    assert.equal(tabs[0].competitors, undefined);
    assert.ok(!editions.some(edition => edition.id === 's6'));
  }
});

test('roster links remain unique across editions, punctuation and accents', () => {
  const paths = editions.flatMap(e => (e.competitors || []).map(civ => historyPath(e.id, civ.name)));
  assert.equal(new Set(paths).size, paths.length);
  assert.ok(paths.every(path => /^\/civilizations\/[a-z0-9]+\/[a-z0-9-]+\/$/.test(path)));
  assert.equal(historyPath('s5', "Ma’in"), historyPath('s5', "Ma'in"));
});

test('archived episodes and rankings get descriptions specific to their edition', () => {
  assert.equal(albumDescription({edition:'S1', title:'Part 4', narrated_by:'A', scenes:[{},{}]}),
    'Season 1 • Part 4 • Narrated by A • 2 scenes');
  assert.equal(albumDescription({pr:'S5', title:'Power Rankings'}), 'Season 5 • Power Rankings');
});

test('territory follows published episode markers and never interpolates gaps', () => {
  const history = '00000000-0000-4000-8000-000000000001';
  const bookmarks = [{episode:'1',turn:2},{episode:'3',turn:4}];
  const active = {history, bookmarks, first_turn:0, last_turn:4};
  const release = {format:'cbr-published-map',version:1,history,bookmarks,firstTurn:0,lastTurn:4,
    map:{id:'s5',width:180,height:94,fingerprint:'fnv1a32:00000000:1'},
    civilizations:[{name:'First',ownerId:0},{name:'Second',ownerId:1}],
    availability:'historical-events-with-gaps',catalog:{wonders:[],religions:[]},events:[
      {kind:'found',owner:0,turn:1,tiles:[2],city:1,name:'A'},
      {kind:'claim',owner:0,turn:2,tiles:[3]},
      {kind:'capture',owner:1,turn:4,tiles:[2]},
    ]};
  const series = territoryByOwner(active,release);
  assert.deepEqual(series[0],[
    {episode:1,turn:2,tiles:2,cities:1},{episode:3,turn:4,tiles:1,cities:0}]);
  assert.deepEqual(series[1],[
    {episode:1,turn:2,tiles:0,cities:0},{episode:3,turn:4,tiles:1,cities:1}]);
  assert.equal(territoryByOwner({...active,last_turn:2},release)[0].length,1);
  assert.equal(series[42], undefined);
  assert.deepEqual(territoryByOwner({...active,history:'another'},release)[0], []);
  assert.deepEqual(territoryByOwner({...active,bookmarks:[...bookmarks].reverse()},release),series);
});

test('current profiles skip replay and other profiles share one official release', async () => {
  let checks = 0, replays = 0;
  const load = createTerritoryLoader(async () => {
    checks++;
    return {active:{id:'released'}};
  }, async active => {
    replays++;
    assert.equal(active.id, 'released');
    return {0:[{episode:2,tiles:10}], 1:[{episode:2,tiles:20}]};
  });
  assert.equal(await load('released', 0),null);
  assert.equal(replays,0);
  const [first,second] = await Promise.all([load('old',0),load(undefined,1)]);
  assert.equal(first[0].tiles,10);
  assert.equal(second[0].tiles,20);
  assert.equal(checks,1);
  assert.equal(replays,1);
});

test('territory retries failed checks and replays without inventing missing maps', async () => {
  let checks = 0, replays = 0;
  const load = createTerritoryLoader(async () => {
    if (++checks === 1) throw new Error('Unavailable');
    return {active:{id:'released'}};
  }, async () => {
    if (++replays === 1) throw new Error('Missing');
    return {2:[{episode:1,tiles:0}]};
  });
  await assert.rejects(load('',2),/Unavailable/);
  await assert.rejects(load('',2),/Missing/);
  assert.deepEqual(await load('',2),[{episode:1,tiles:0}]);
  assert.deepEqual(await load('',3),[]);
  const removed = createTerritoryLoader(async () => ({active:null}), async () => assert.fail());
  assert.deepEqual(await removed('released',2),[]);
});
