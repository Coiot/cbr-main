import assert from 'node:assert/strict';
import { test } from 'node:test';
import { editionNavItems } from '../../src/.vuepress/data/editions.js';
import { buildArchiveItems, groupedResults, matchesSeason, rankItems, sceneDisplay, startSections } from '../../src/.vuepress/theme/components/nav/search/paletteResults.mjs';
import { paletteMapComputed, paletteMapMethods, mapItems } from '../../src/.vuepress/theme/components/nav/search/paletteMap.mjs';
import { latestMapItem } from '../../src/.vuepress/theme/components/nav/search/mapSearch.mjs';
import { paletteFilterMethods } from '../../src/.vuepress/theme/components/nav/search/paletteFilters.mjs';
import { normalizeText } from '../../src/.vuepress/theme/components/nav/search/sceneSearch.mjs';

const album = (path, title, date) => ({ path, frontmatter: { title, date, release_date: date } });
const pages = [
  album('/albums/s4/Episode15/', 'Episode 15: Season four', 'July 09, 2024'),
  album('/albums/s5/Episode15/', 'Episode 15: The Greatest Episode in CBR history', 'May 05, 2026'),
  album('/albums/pr/s5pr15/', 'Power Rankings: Episode 15', 'May 12, 2026'),
  album('/albums/s5/Episode41/', 'Episode 41: On the Eve of Ragnarök', 'December 08, 2026'),
];
const archive = buildArchiveItems(pages, editionNavItems, { '/civilizations/s5/tang/': [33, 8] });
const items = [...archive, ...mapItems(), { type:'mapSnapshot', title:'Episode 15 Snapshot', searchText:'snapshot episode 15' }];
const matches = (text, category = 'all') => rankItems(items, normalizeText(text), category);
const sections = (text, category) => groupedResults(matches(text, category), 40, false).sections;

test('archive references prioritize exact episodes over snapshot actions, with separate rankings and season filters', () => {
  const results = sections('Episode 15');
  assert.equal(results[0].label, 'Episodes');
  assert.deepEqual(results[0].items.map(i => i.season), ['s5', 's4']);
  assert.equal(results[1].label, 'Power Rankings');
  assert.equal(results.at(-1).label, 'Map');
  assert.equal(matches('S5E15').length, 1);
  assert.equal(matches('S5E15 #6').length, 0);
  assert.equal(matches('S5E15 scene 0').length, 0);
  assert.equal(matches('S5PR15', 'episodes').length, 0);
  const [pr] = matches('S5PR15', 'rankings');
  assert.match(pr.subtitle, /Season 5/);
  assert.equal(matchesSeason(pr, 's5'), true);
  assert.equal(matchesSeason(pr, 's4'), false);
  assert.equal(matches('December 08, 2026')[0].path, '/albums/s5/Episode41/');
});

test('exact names and alternate spellings consolidate map owners without losing their second action', () => {
  for (const [query, name] of [['NSW', 'New South Wales'], ['Taizong', 'Tang'], ['Hansa', 'Hanseatic League'], ['VOC', 'Dutch East India Company'], ['Tnag', 'Tang']]) {
    const first = sections(query)[0].items[0];
    assert.equal(first.title, name, query);
    assert.equal(first.type, 'competitor');
    assert.ok(!matches(query).some(item => item.type === 'mapOwner' && item.title === name));
  }
  const profiles = matches('Tang', 'competitors');
  assert.equal(profiles.length, 1);
  assert.deepEqual(profiles[0].emblem, [33, 8]);
  const context = { mapAvailable:true, snapshotScope:{ mode:'snapshot', id:'turn-id', label:'Turn 206' } };
  const action = paletteMapMethods.mapAction.call(context, profiles[0]);
  assert.deepEqual(action.to.query, { owner:'Tang', snapshot:'turn-id' });
  assert.equal(paletteMapMethods.mapAction.call({ ...context, mapAvailable:false }, profiles[0]), null);
  assert.equal(matches('NSW', 'map')[0].ownerName, 'New South Wales');
});

test('map lookups skip explicit album references and direct shortcuts', () => {
  const context = { isOpen:true, activeCategory:'all', $route:{ path:'/spotlight/', query:{} } };
  for (const [key, get] of Object.entries(paletteMapComputed)) Object.defineProperty(context, key, {get:get.bind(context)});
  for (const query of ['S5E15', 'Season 5 Episode 15', 'S5E15 #6', 'S5PR15', 'Episode 15', 'turn 205', 'S5E15 map', 'owner: NSW', 'tile 72,32']) {
    context.query = query;
    assert.equal(context.wantsMap, false, query);
  }
  context.query = 'owner: NSW';
  assert.equal(context.mapShortcut.to.query.owner, 'New South Wales');
  context.query = 'owner: Atlantis';
  assert.equal(context.mapShortcut, null);
  assert.match(context.mapError, /Unknown/);
  context.query = 'Paris';
  assert.equal(context.wantsMap, true);
});

test('result sections reserve places for other categories and expand through the complete match set', () => {
  const scenes = Array.from({length:70}, (_, i) => ({ type:'scene', title:'Match', sceneNumber:i + 1,
    albumPath:'/albums/s5/Episode15/', albumTitle:'Episode 15: The Greatest Episode in CBR history', sceneTitle:'Match', score:1200 }));
  const all = [...scenes, ...matches('Episode 15'), ...matches('Tang')];
  const first = groupedResults(all, 40, false);
  assert.equal(first.hasMore, true);
  assert.equal(first.sections.flatMap(s=>s.items).length, 40);
  assert.deepEqual(first.sections.map(s=>s.label), ['Scenes', 'Civilizations', 'Episodes', 'Power Rankings', 'Map']);
  const extended = groupedResults(all, 80, false);
  assert.equal(extended.hasMore, false);
  assert.equal(extended.sections.flatMap(s=>s.items).length, all.length);
  assert.equal(groupedResults(scenes.slice(0,40), 40, true).hasMore, true);
  const result = sceneDisplay(scenes[9]);
  assert.equal(result.title, 'Match');
  assert.equal(result.subtitle, 'Season 5 · Episode 15 · Scene 10');
});

test('initial destinations separate reading, latest releases, and recent profiles', () => {
  const reading = { resume:{ title:'Continue Reading', type:'scene', path:'/albums/s5/Episode15/#scene-3' }, recent:matches('Tang') };
  const [quick, recent] = startSections(archive, reading, latestMapItem(), () => true);
  assert.deepEqual(quick.items.map(i=>i.title), ['Continue Reading','Latest Episode','Latest Power Rankings','Latest Map']);
  assert.equal(quick.items[1].path, '/albums/s5/Episode41/');
  assert.equal(recent.items[0].title, 'Tang');
});

test('modified Enter requests a new tab for the keyboard-selected item', () => {
  const input = {}, item = { title:'Tang' };
  for (const modifier of ['metaKey', 'ctrlKey']) {
    let activated = false;
    paletteFilterMethods.handleSearchKey.call({ $refs:{searchInput:input}, results:[item], activeIndex:0,
      activateItem(result, event) { activated = event[modifier] && result === item; },
    }, {key:'Enter', target:input, [modifier]:true, preventDefault() {}});
    assert.equal(activated, true);
  }
});

test('Quick Jump indexes the public results and ballot history without listing private voting workspaces', () => {
  const votes = sections('voting').find(section => section.label === 'Voting').items;
  assert.equal(votes.length,2);
  assert.ok(votes.every(item => item.season === 's5'));
  assert.deepEqual(votes.find(item => item.title === 'Voting Results').to, { path:'/voting/s5/hub/', query:{ view:'archive' } });
  assert.equal(votes.find(item => item.title === 'My ballots').to,'/voting/s5/');
  assert.ok(!matches('voting','episodes').some(item => item.type === 'voting'));
});
