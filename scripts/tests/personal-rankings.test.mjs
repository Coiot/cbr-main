import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import yaml from 'yaml-front-matter';
import { getEdition } from '../../src/.vuepress/data/editions.js';
import { buildHistories } from '../../src/.vuepress/data/civilizationHistory.mjs';
import { carryOrder, compareOrder, completeOrder, draftMovement, moveRank, rankingPreview, rankingRows, rankingStandings, sortStandings, rankKey, rankingRounds, restoreDraft, restoreOrder, serializeDraft } from '../../src/.vuepress/theme/components/labs/rankings.mjs';

function album(number) {
  const slug = 's5pr' + number;
  const { scenes } = yaml.loadFront(readFileSync('src/albums/pr/' + slug + '.md', 'utf8'));
  return { path: '/albums/pr/' + slug + '/', scenes };
}

test('drafts keep all 61 competitors across the early Season 5 spelling changes', () => {
  const roster = getEdition('s5').competitors.map(c => c.name);
  let draft = roster.slice().reverse();
  for (const episode of [0, 1, 2]) {
    const { scenes } = album(episode);
    const names = scenes.map(scene => scene.scene_title.trim());
    const next = restoreOrder(JSON.stringify(draft), names);
    assert.equal(next.length, 61);
    assert.deepEqual(next.map(rankKey), draft.map(rankKey));
    assert.deepEqual(new Set(next), new Set(names));
    draft = next;
  }
});

test('corrupt, incomplete, unknown and duplicate rankings cannot replace the roster', () => {
  const names = ['Ket', 'Tang'];
  for (const raw of [null, '{', '{}', '["Ket"]', '["Tang","Other"]', '["Ket","The Ket"]', '[null,"Tang"]']) {
    assert.equal(restoreOrder(raw, names), null);
  }
});

test('comparison uses the whole list and counts gaps in either direction', () => {
  const official = ['A', 'B', 'C', 'D'];
  const stats = compareOrder(['C', 'B', 'D', 'A'], official);
  assert.equal(stats.ranks.get('A'), 1);
  assert.equal(stats.biggest, 'A');
  assert.equal(stats.gap, 3);
  assert.equal(stats.average, '1.5');
  assert.equal(stats.exact, 1);
  assert.equal(compareOrder(official, official).gap, 0);
});

test('every Season 5 replay uses published rank slots and links, excluding graveyard pages', () => {
  const albums = Array.from({ length: 42 }, (_, n) => album(n));
  const rounds = rankingRounds(buildHistories(getEdition('s5'), albums));
  assert.equal(rounds.size, albums.length);
  for (const [i, album] of albums.entries()) {
    const rows = rounds.get(i);
    const numbered = album.scenes.filter(s => !/^The Graveyard/.test(String(s.scene_title || '').trim()));
    assert.equal(rows.length, numbered.length, 'Episode ' + i);
    assert.equal(new Set(rows.map(r => r.name)).size, rows.length);
    rows.forEach((row, index) => {
      assert.equal(row.rank, index + 1);
      assert.equal(row.to, album.path + '#scene-' + (album.scenes.length - index));
    });
  }
  assert.equal(rounds.get(15).find(r => r.to.endsWith('#scene-54')).name, 'Teotihuacan');
  assert.deepEqual(rounds.get(35).slice(0, 3).map(r => r.name), ['New South Wales', 'Tang', 'Yanomami']);
  assert.equal(rounds.get(36).length, 35);
  assert.equal(rankingRounds([{ name: 'Unknown first', ranks: [{ episode: 0, rank: 2 }] }]).size, 0);
});

test('short lists cannot masquerade as full drafts or introduce invalid picks', () => {
  const field = ['A', 'B', 'C', 'D', 'E', 'Ket'];
  for (const picks of [[], ['D', 'Ket'], field.slice(0, 5), field.slice().reverse()]) {
    const raw = serializeDraft(picks, field);
    assert.deepEqual(restoreDraft(raw, field), picks);
    if (picks.length === field.length) assert.deepEqual(restoreOrder(raw, field), picks);
    else assert.equal(restoreOrder(raw, field), null);
  }
  for (const raw of ['["A","B"]', '{"five":"A"}', '{"five":["A","bad"]}', '{"five":["Ket","The Ket"]}', JSON.stringify({ five: field })]) {
    assert.equal(restoreDraft(raw, field), null);
  }
});

test('carryover keeps only returning picks and never fills a short draft with guesses', () => {
  const previous = ['F', 'D', 'E', 'A', 'C', 'B'];
  const current = ['A', 'C', 'D', 'E', 'F', 'G'];
  assert.deepEqual(carryOrder(['E', 'B', 'A'], previous, current), ['E', 'A']);
  assert.deepEqual(carryOrder(previous, previous, current), ['F', 'D', 'E', 'A', 'C', 'G']);
  assert.deepEqual(completeOrder(['D', 'C'], current), ['D', 'C', 'A', 'E', 'F', 'G']);
});

test('a top five comparison counts exact places separately from overlap', () => {
  const result = compareOrder(['B', 'A', 'C', 'D', 'G'], ['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  assert.deepEqual([result.shared, result.exact, result.average, result.gap], [4, 2, '0.8', 2]);
  const full = compareOrder(['B', 'A', 'C', 'D', 'G', 'F', 'E'], ['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  assert.equal(full.shared, 4);
  assert.equal(full.exact, 3);
});

test('personal movement uses original places before eliminations and never fills in missing ranks', () => {
  const last = ['Gone', 'B', 'C', 'D', 'E', 'F', 'G'];
  const order = ['G', 'B', 'D', 'C', 'New', 'E'];
  assert.deepEqual(draftMovement(order, last), [
    { name:'G', before:7, rank:1, change:6 },
    { name:'B', before:2, rank:2, change:0 },
    { name:'D', before:4, rank:3, change:1 },
    { name:'C', before:3, rank:4, change:-1 },
    { name:'New', before:0, rank:5, change:null },
  ]);
  assert.deepEqual(draftMovement(order.slice(0,4), last), []);
  assert.deepEqual(draftMovement(order, last.slice(0,4)), []);
});

test('untouched full previews keep explicit picks and omit unavailable or concealed names', () => {
  const picks = ['D', 'C'], field = ['A', 'B', 'C', 'D', 'E', 'F'];
  const personal = ['Gone', 'E', 'B'], published = ['F', 'D', 'A', 'B', 'C', 'E'];
  assert.deepEqual(rankingPreview(picks, field, personal, published), ['D','C','E','B','F','A']);
  assert.deepEqual(rankingPreview([], field, [], published), published);
  assert.deepEqual(rankingPreview([], field), field);
  assert.deepEqual(rankingPreview(picks, field, personal), ['D','C','E','B','A','F']);
  assert.deepEqual(picks, ['D','C']);
  assert.deepEqual(personal, ['Gone','E','B']);
});

test('quick moves insert at an absolute rank without dropping any competitors', () => {
  const field = ['A','B','C','D','E','F'];
  assert.deepEqual(moveRank(field, 'E', 2), ['A','E','B','C','D','F']);
  assert.deepEqual(moveRank(field, 'A', 6), ['B','C','D','E','F','A']);
  for (const [name, rank] of [['A',0], ['A',1.5], ['F',7], ['unknown',2]]) {
    assert.equal(moveRank(field, name, rank), field);
  }
  assert.deepEqual(field, ['A','B','C','D','E','F']);
});

test('sorting by movement preserves ranks, leaves missing references last and respects original positions', () => {
  const order = ['D','E','C','B'], before = ['B','Gone','C','D'];
  const sorted = sort => rankingRows(order,before,sort);
  assert.deepEqual(sorted('up').map(r => r.change), [3,0,-3,null]);
  assert.deepEqual(sorted('down').map(r => r.name), ['B','C','D','E']);
  assert.deepEqual(sorted('name').map(r => r.rank), [4,3,1,2]);
  assert.deepEqual(sorted('before').map(r => r.name), ['B','C','D','E']);
  assert.deepEqual(sorted('gap').map(r => r.name), ['D','B','C','E']);
  assert.deepEqual(sorted('rank').map(r => r.name), ['D','E','C','B']);
  assert.deepEqual(order, ['D','E','C','B']);
});

test('reopening a shortlist from fantasy uses the published names without duplicating aliases', () => {
  const names = ['Tang','Bjarmians','France','New South Wales','Onondaga','Qara-Khitai'];
  const source = JSON.stringify({ five:['Bjarmia','NSW','Onodaga','Qara Khitai','Tang'] });
  const order = restoreDraft(source,names);
  assert.deepEqual(order,['Bjarmians','New South Wales','Onondaga','Qara-Khitai','Tang']);
  assert.deepEqual(rankingPreview(order,names),[...order,'France']);
  assert.equal(restoreDraft(JSON.stringify({five:['Bjarmians','Bjarmia']}),names),null);
});

test('the consolidated board preserves ties, missing personal places, and each original order', () => {
  const official = ['A','B','C','D','E','F'].map((name,i) => ({ name, rank:i+1 }));
  const readers = ['B','E','C','F','A','D'].map((name,i) => ({ name, rank:i === 1 ? 1 : i+1 }));
  const personal = { result:{ rows:[
    { name:'A', mine:1, officialGap:0, communityGap:4 },
    { name:'B', mine:2, officialGap:0, communityGap:-1 },
    { name:'D', mine:3, officialGap:1, communityGap:3 },
    { name:'C', mine:4, officialGap:-1, communityGap:-1 },
    { name:'E', mine:5, officialGap:0, communityGap:-4 },
  ] } };
  const board = rankingStandings(official,readers,[{name:'E',rank:6}],personal);
  assert.deepEqual(board.map(r=>r.rank),[1,1,3,4,5,6]);
  assert.deepEqual(board.map(r=>r.gap),[1,4,0,2,-4,-2]);
  assert.deepEqual(board.map(r=>r.move),[null,5,null,null,null,null]);
  const names = key => sortStandings(board,key).map(r=>r.name).join('');
  assert.equal(names('mine'),'ABDCEF');
  assert.equal(names('communityGap'),'EADBCF');
  assert.equal(names('officialGap'),'CDBEAF');
  assert.equal(names('rankers'),'ABCDEF');
  assert.equal(names('community'),'BECFAD');
  assert.equal(board[3].mine,undefined);
  assert.equal(board[3].communityGap,null);
  assert.deepEqual(rankingStandings([],readers,[],null).map(r=>r.gap),Array(6).fill(null));
  const onlyOfficial = rankingStandings(official,[],[],personal);
  assert.deepEqual(onlyOfficial.map(r=>r.rank),Array(6).fill(null));
  assert.deepEqual(onlyOfficial.map(r=>r.mine),[1,2,4,3,5,undefined]);
});

test('changes filter keeps moves and new entrants at their actual ranks', () => {
  const rows = rankingRows(['B','A','C','New'],['A','B','C','Gone'],'changes');
  assert.deepEqual(rows.map(r=>[r.rank,r.name,r.change]),[[1,'B',1],[2,'A',-1],[4,'New',null]]);
  assert.deepEqual(rankingRows(['A','B'],['A','B'],'changes'),[]);
});
