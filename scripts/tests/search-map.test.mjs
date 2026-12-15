import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publishedMapTurn } from '../../src/shared/episodeMap.mjs';
import mapConfig from '../../src/shared/officialMapConfig.json' with { type: 'json' };
import {
  latestMapItem, mapCommand, mapCommandError, mapOwnerRoute, parseTileQuery, profileFromMap, refreshMapCommand, tileQueryError,
} from '../../src/.vuepress/theme/components/nav/search/mapSearch.mjs';
import { displayedTimeline } from '../../src/.vuepress/theme/components/community/official/mapSearchScope.mjs';
import { mapReturnLink, mapVisit } from '../../src/.vuepress/theme/components/community/official/mapReturn.mjs';

const mapPath = '/community-tile-map/';
const history = '00000000-0000-4000-8000-000000000001';

test('Quick Jump distinguishes complete, in-bounds tile shortcuts from archive dates and scene references', () => {
  for (const input of ['72,32', 'tile 72, 32', 'Tile: 072 032', ' #tile-72,32 ']) {
    assert.deepEqual(parseTileQuery(input), { key: '72,32' });
    assert.equal(tileQueryError(input), '');
  }
  assert.deepEqual(parseTileQuery('0,0'), { key: '0,0' });
  assert.deepEqual(parseTileQuery('179,93'), { key: '179,93' });
  for (const input of ['December 08, 2026', '08, 2026', 'S5E15 scene 6', 'Episode 15, 2026', 'Episode 10 12', '72,32 ruins']) {
    assert.equal(parseTileQuery(input), null);
    assert.equal(tileQueryError(input), '');
  }
  for (const input of ['tile 999,999', 'tile -1,0', 'tile 0,-1', '-1,2', '180,0', '0,94', 'tile 1,2333']) {
    assert.equal(parseTileQuery(input), null);
    assert.match(tileQueryError(input), /179.*93/);
  }
});

test('episode maps and exact turn commands have dedicated destinations and spoiler boundaries', () => {
  for (const input of ['S5E15 map', 'Season 5 Episode 15 Map', 'Map S5E15', 'episode 15 map']) {
    const item = mapCommand(input);
    assert.deepEqual(item.to, { path: mapPath, query: { episode: '15' } });
    assert.equal(item.turn, 205);
    assert.equal(item.edition, 's5');
    assert.equal(item.directMap, true);
  }
  for (const input of ['turn 205', 'TURN #205', 'map turn 205', 'S5 turn 205']) {
    assert.deepEqual(mapCommand(input).to, { path: mapPath, query: { turn: '205' } });
  }
  assert.equal(mapCommand('turn 0').turn, 0);
  assert.equal(mapCommand('turn 206').episode, '16');
  assert.deepEqual(mapCommand('latest map'), latestMapItem());
  assert.deepEqual(latestMapItem().to, { path: mapPath });
  assert.equal(latestMapItem().turn, mapConfig.latestEpisode.endTurn);
  for (const query of ['S4E15 map', 'S6 turn 33', 'turn -1', 'turn 2.5', 'turn 999999', 'S5E9999 map']) {
    assert.equal(mapCommand(query), null);
    assert.ok(mapCommandError(query));
  }
  for (const query of ['S5E15', 'S5E15 #6', 'Episode 15', 'Return 205', 'map', 'turn of the tide']) {
    assert.equal(mapCommand(query), null);
    assert.equal(mapCommandError(query), '');
  }
});

test('a direct turn URL cannot select a later private frame or silently switch timelines', () => {
  const active = { history, first_turn: 0, last_turn: 205 };
  const release = { history, firstTurn: 0, lastTurn: 230 };
  assert.equal(publishedMapTurn('0', active, release), 0);
  assert.equal(publishedMapTurn('205', active, release), 205);
  for (const value of [null, '', '206', ['205'], '205x', '-1', '12.3', '1e2']) {
    assert.equal(publishedMapTurn(value, active, release), null);
  }
  assert.equal(publishedMapTurn('205', active, { ...release, history: 'other' }), null);
  assert.equal(publishedMapTurn('205', active, { ...release, lastTurn: 204 }), null);
});

test('profile jumps keep the scrubbed frame and original viewport on the correct history entries', t => {
  t.after(() => { displayedTimeline.value = null; });
  const view = { version: 1, x: 400, y: 250, zoom: 1.5, overlay: 'none', owner: '', tile: '2,3',
    contrast: '10101', snapshot: `timeline:${history}:206`, compare: '' };
  const route = { path: mapPath, fullPath: mapPath + '?turn=205' };
  const profile = '/civilizations/s5/tang/';
  const replaced = [];
  const router = { options: { history: { replace: (...args) => replaced.push(args) } } };
  const jumps = [];
  displayedTimeline.value = { frame: { turn: 206 }, history, capture: () => view, jump: query => jumps.push(query) };
  assert.deepEqual(mapOwnerRoute('Tang', view.snapshot), { path: mapPath, query: { owner: 'Tang', snapshot: view.snapshot } });
  assert.deepEqual(mapOwnerRoute('Tang'), { path: mapPath, query: { owner: 'Tang' } });
  const inNewTab = profileFromMap(profile, route, router, true);
  assert.deepEqual(inNewTab, { path: profile, query: { fromMap: view.snapshot } });
  assert.equal(profileFromMap(profile, { path: '/albums/' }, router), profile);
  assert.equal(profileFromMap('/civilizations/s4/france/', route, router), '/civilizations/s4/france/');
  assert.equal(replaced.length, 0);
  const target = profileFromMap(profile, route, router);
  assert.deepEqual(replaced, [[route.fullPath, target.state]]);
  assert.equal(mapReturnLink(target, target.state).turn, 206);
  assert.deepEqual(mapVisit(route, target.state).view, view);
  refreshMapCommand(mapCommand('turn 205'));
  refreshMapCommand(mapCommand('S5E15 map'));
  refreshMapCommand(latestMapItem());
  assert.deepEqual(jumps, [{ turn: '205' }, { episode: '15' }, {}]);
});
