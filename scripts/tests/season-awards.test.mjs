import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getEdition } from '../../src/.vuepress/data/editions.js';
import { ballotRows } from '../../src/.vuepress/theme/components/awards/ballotPng.mjs';
import { historyPath } from '../../src/.vuepress/data/historyLinks.mjs';
import { buildHighlights, parseSpotlightFilters } from '../../src/.vuepress/theme/components/spotlight/spotlightModel.mjs';
import {
  awards, awardsPath, availableChoices, buildCatalog, catalogReady, nextUnvoted, nominees, resultRows, sameRanking, spotlightLinksForAward,
} from '../../src/.vuepress/theme/components/awards/seasonAwards.mjs';

const source = file => readFileSync(file, 'utf8');
const episode = (n, author) => ({
  path:'/albums/s5/Episode' + n + '/', frontmatter:{ title:'Episode ' + n, narrated_by:author },
});
const roster = getEdition('s5').competitors;
const icons = Object.fromEntries(roster.map((c, i) => [historyPath('s5', c.name), [i + 1, 1]]));

test('award shortcuts open popular Season 5 scenes without overriding Spotlight reading limits', () => {
  const seasons = [{ season: 's5', number: 1 }, { season: 's6', number: 1 }];
  const linked = {};
  for (const { key } of awards) {
    for (const { to: { path, query } } of spotlightLinksForAward(key)) {
      assert.equal(path, '/spotlight/');
      assert.deepEqual(Object.keys(query).sort(), ['mood', 'season', 'sort']);
      const filters = parseSpotlightFilters(query, seasons);
      assert.equal(filters.season, 's5');
      assert.equal(filters.tab, 'discover');
      assert.equal(filters.sort, 'popular');
      (linked[key] ??= []).push(filters.mood);
    }
  }
  assert.deepEqual(linked, {
    comeback: ['surprises', 'hype'], farewell: ['rip', 'tears'], rivalry: ['popcorn', 'fire'],
    blunder: ['facepalms', 'funny'], meme: ['funny'], moment: ['favourites', 'clap'],
    laughs: ['funny'], cliffhanger: ['stress', 'surprises'],
  });
});

test('Funniest Episode ranks scenes by laughs and excludes scenes with no laughs', () => {
  const path = '/albums/s5/Episode1/';
  const episodes = [{ path, season: 's5', number: 1, scenes: [1, 2, 3].map(number => ({ number })) }];
  const filters = parseSpotlightFilters(spotlightLinksForAward('laughs')[0].to.query, episodes);
  const rows = [[1, 'heart', 100], [1, 'laugh', 1], [2, 'laugh', 4], [3, 'heart', 10]]
    .map(([scene_number, reaction_key, reaction_count]) => ({ page_path: path, scene_number, reaction_key, reaction_count }));
  const { scenes } = buildHighlights(episodes, rows, filters);
  assert.deepEqual(scenes.map(s => s.sceneNumber), [2, 1]);
});

test('Gone Too Soon offers separate RIP and Tears rankings even when a scene has both reactions', () => {
  const path = '/albums/s5/Episode1/';
  const episodes = [{ path, season: 's5', number: 1, scenes: [1, 2, 3].map(number => ({ number })) }];
  const rows = [[1, 'tears', 10], [1, 'rip', 1], [2, 'rip', 5], [3, 'tears', 2]]
    .map(([scene_number, reaction_key, reaction_count]) => ({ page_path: path, scene_number, reaction_key, reaction_count }));
  const rankings = spotlightLinksForAward('farewell').map(link => {
    const filters = parseSpotlightFilters(link.to.query, episodes);
    return buildHighlights(episodes, rows, filters).scenes.map(s => [s.sceneNumber, s.score]);
  });
  assert.deepEqual(rankings, [[[2, 5], [1, 1]], [[1, 10], [3, 2]]]);
});

test('awards cover the full season and freeze distinct civ, narration and episode IDs', () => {
  const catalog = buildCatalog(roster, [
    episode(10,'Guest'), episode(2,'Guest'), episode(0,'Guest & Host'), episode(42,'Host'),
    { path:'/albums/pr/s5pr2/', frontmatter:{} },
    { ...episode(43,'Unpublished'), frontmatter:{ exclude:true } },
  ], icons);
  assert.equal(catalogReady(catalog),true);
  assert.equal(Object.keys(catalog.types).length,20);
  assert.deepEqual(new Set(Object.values(catalog.types)),new Set(['civ','voice','episode','moment','story','rivalry']));
  assert.equal(nominees(catalog,'civ').length,61);
  assert.equal(nominees(catalog,'voice').length,3);
  assert.deepEqual(catalog.nominees.voice['voice-2'], { name:'Guest', leader:'Episodes 2, 10' });
  assert.deepEqual(nominees(catalog,'episode').map(c=>c.key), ['ep-0','ep-2','ep-10','ep-42']);
  assert.equal(catalogReady(buildCatalog(roster,[episode(1,'Host')],{})),false);
});

test('a leading article does not change display order, identity, emblem or leader search', () => {
  const catalog = buildCatalog([
    { name:'Tang',leader:'Taizong' }, { name:'The Ket',leader:'Pánda' }, { name:'Ethiopia',leader:'A' },
  ],[],{[historyPath('s5','The Ket')]:[8,5]});
  const rows = nominees(catalog,'civ');
  assert.deepEqual(rows.map(c => c.name),['Ethiopia','The Ket','Tang']);
  assert.deepEqual(rows[1], { key:'the-ket', name:'The Ket', leader:'Pánda', icon:[8,5] });
  assert.deepEqual(availableChoices(rows,[], 'panda'), [2]);
  assert.deepEqual(availableChoices(rows,[2], 'ket'), []);
  const tie = { categories: { champion: ['tang','the-ket'].map(candidate=>({candidate,place:1})) } };
  assert.deepEqual(resultRows(awards[0],catalog,tie).map(c => c.name),['The Ket','Tang']);
});

test('popularity poll moments keep stable IDs, complete emblems and distinct events', () => {
  const catalog = buildCatalog(roster,[episode(1,'Coiot')],icons);
  const entries = nominees(catalog,'moment');
  assert.equal(entries.length,64);
  assert.equal(new Set(entries.map(m => m.name.toLowerCase())).size,64);
  for (const entry of entries) {
    assert.ok(entry.participants.every(civ => civ.icon && civ.leader));
  }
  const matches = query => availableChoices(entries,[],query).map(i => entries[i-1].key);
  assert.deepEqual(matches('Bjagnarok'), ['moment-47']);
  assert.deepEqual(matches('slide 68'), matches('Tang diplomacy'));
  assert.deepEqual(matches('Rouran').sort(), ['moment-50','moment-59']);
  assert.ok(matches('Mary I').includes('moment-7'));
  assert.equal(resultRows(awards.find(a=>a.key==='moment'),catalog,{
    categories:{moment:[{candidate:'moment-47',place:1}]},
  })[0].name,'Bjagnarok');
});

test('the ballot distributes all 20 awards across four sections of five', () => {
  const sections = Object.groupBy(awards, a=>a.group);
  assert.deepEqual(Object.values(sections).map(group=>group.length),[5,5,5,5]);
  assert.deepEqual(awards.map(a=>a.number),Array.from({length:20},(_,i)=>i+1));
  assert.equal(sections['Fan favourites'].at(-1).key,'encore');
  assert.equal(sections['On the cylinder'].at(-1).key,'rivalry');
  assert.equal(sections['Moments & memes'].at(-1).key,'moment');
  assert.deepEqual(sections['Stories & episodes'].slice(-2).map(a=>a.key),['story','episode']);
});

test('storylines and rivalries are searchable and distinct', () => {
  const catalog = buildCatalog(roster,[episode(1,'Guest')],icons);
  assert.equal(nominees(catalog,catalog.types.encore).length,61);
  const stories = nominees(catalog,'story');
  const pairs = nominees(catalog,'rivalry');
  assert.equal(stories.length,31);
  assert.equal(new Set(stories.map(s=>s.name)).size,stories.length);
  assert.equal(pairs.length,56);
  assert.equal(new Set(pairs.map(p=>p.participants.map(c=>c.name).sort().join('/'))).size,pairs.length);
  for (const entry of [...stories,...pairs]) {
    assert.ok(entry.leader && entry.participants.every(c=>c.icon && c.name && c.leader));
  }
  const matches = (rows,q) => availableChoices(rows,[],q).map(i=>rows[i-1].key);
  assert.deepEqual(matches(stories,'Grace O’Malley').sort(),['story-mary-grace','story-peacekeepers']);
  assert.deepEqual(matches(stories,'Hyksos'),['story-pesedjet']);
  assert.deepEqual(matches(stories,'Phoenicia'),['story-red-sea']);
  assert.deepEqual(matches(stories,"Ma'in"),['story-red-sea']);
  assert.deepEqual(matches(pairs,'Phoenicia vs. Ma’in'),['main-vs-phoenicia']);
  assert.deepEqual(matches(pairs,'main phoenicia'),['main-vs-phoenicia']);
  assert.deepEqual(matches(pairs,'Circassia Phoenicia'),[]);
  assert.deepEqual(matches(pairs,'Luba Hyksos'),['hyksos-vs-luba']);
  assert.deepEqual(matches(pairs,'Tlingit vs. Pomo'),['pomo-vs-tlingit']);
  assert.deepEqual(matches(pairs,'Kalmar Hansa'),['hanseatic-league-vs-kalmar-union']);
  assert.deepEqual(matches(pairs,'Grace Mary'),['scotland-vs-umhaill']);
  for (const award of awards) {
    const entry = nominees(catalog,award.type)[0];
    const row = resultRows(award,catalog,{categories:{[award.key]:[{candidate:entry.key,place:1}]}})[0];
    assert.equal(row.name,entry.name);
    assert.deepEqual(row.participants,entry.participants);
  }
  delete catalog.nominees.rivalry;
  assert.equal(catalogReady(catalog),false);
});

test('ballot PNG includes only recorded categories and preserves all ranks without account data', () => {
  const catalog = buildCatalog(roster, [episode(1, 'Guest')], icons);
  const civs = Object.keys(catalog.nominees.civ).slice(0, 3).reverse();
  const mine = { episode:['ep-1'], farewell:[], champion:civs, account:'private' };
  const rows = ballotRows(awards, mine, catalog);
  assert.deepEqual(rows.map(r => r.title), ['People’s Champion', 'Episode of the Season']);
  assert.deepEqual(rows[0].picks.map(p => p.name), civs.map(id => catalog.nominees.civ[id].name));
  assert.equal(rows[1].picks[0].name, 'Episode 1');
  assert.equal(rows[1].picks[0].detail, 'Guest');
  assert.deepEqual(rows[0].picks[0].icons, [catalog.nominees.civ[civs[0]].icon]);
  assert.ok(!JSON.stringify(rows).includes('private'));
  assert.deepEqual(ballotRows(awards, {}, catalog), []);
  const full = Object.fromEntries(awards.map(a => [a.key, Object.keys(catalog.nominees[a.type]).slice(0, 3)]));
  const exported = ballotRows(awards, full, catalog);
  assert.equal(exported.length, awards.length);
  assert.equal(exported.find(row => row.type === 'rivalry').picks[0].icons.length, 2);
  assert.ok(exported.find(row => row.type === 'story').picks[0].detail);
  assert.throws(() => ballotRows(awards, { champion:['missing'] }, catalog), /Missing ballot nominee/);
});

test('next award skips saved votes, wraps, and returns to a withdrawal', () => {
  const saved = Object.fromEntries(awards.map(a => [a.key,['x']]));
  assert.equal(nextUnvoted(0,saved),-1);
  saved[awards[0].key] = [];
  assert.equal(nextUnvoted(5,saved),0);
  assert.equal(sameRanking(['a','b'],['b','a']),false);
  assert.equal(sameRanking(['a'],['a']),true);
});

test('awards have their own public route and the existing verified owner identity', () => {
  assert.ok(source('src/awards/s5.md').includes('permalink: ' + awardsPath));
  assert.match(source('src/.vuepress/client.js'),/SeasonAwards: Layout/);
  const sql = source('supabase/sql/season-5-awards.sql');
  const owner = source('supabase/sql/coiot-account.sql');
  const id = owner.match(/target_user = '([\da-f-]+)'/)[1];
  const digest = owner.match(/decode\('([\da-f]{64})'/)[1];
  assert.ok(sql.includes(id) && sql.includes(digest));
  assert.match(sql,/email_confirmed_at is not null/);
  assert.ok(sql.includes('jsonb_object_keys(p_catalog->\'types\')) <> ' + awards.length));
});
