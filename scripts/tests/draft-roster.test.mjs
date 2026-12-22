import assert from 'node:assert/strict';
import test from 'node:test';
import { scoutBoard, draftForm, draftResults, draftOptions, recommendTeam, swapImpact } from '../../src/.vuepress/theme/components/communitySeason/draftRoster.mjs';
import { readFileSync } from 'node:fs';
import { field, living } from '../../src/.vuepress/theme/components/communitySeason/seasonData.mjs';
import { applyAction, episodeScore, newSeason, rosterCost, timeAt } from '../../src/.vuepress/theme/components/communitySeason/seasonGame.mjs';

test('draft suggestions preserve existing picks and reserve enough credits for all three', () => {
  const teams = draftOptions(0, [], ['Tang']);
  assert.ok(teams.length);
  for (const team of teams) {
    assert.equal(team[0], 'Tang');
    assert.equal(new Set(team).size, 3);
    assert.ok(rosterCost(team) <= 12);
  }
  assert.ok(!teams.flat().includes('Pakistan'), 'two top picks leave no credits for slot three');
  assert.deepEqual(draftOptions(0, [], ['Tang','Bjarmia']).map(team => team[2]),
    field.filter(civ => civ.cost === 2).map(civ => civ.name));
});

test('a returning player can undo a swap and can only draft one new civilization', () => {
  const state = newSeason(0);
  const prior = ['Tang','Bjarmia','Kalmar Union'];
  applyAction(state,'reader',{ type:'roster', names:prior }, 0);
  const teams = draftOptions(1, prior, ['Portugal']);
  assert.ok(teams.length);
  for (const names of teams) {
    assert.equal(names.filter(name => prior.includes(name)).length, 2);
    applyAction(state,'reader',{ type:'roster', index:1, names }, timeAt(state, 1));
  }
  assert.ok(draftOptions(1,prior,['Tang','Bjarmia']).flat().includes('Kalmar Union'));
  assert.ok(!draftOptions(1,[],[]).flat().includes('Kalmar Union'));
  assert.deepEqual(draftOptions(1,prior,['Tang','Bjarmia','Kalmar Union']), [prior]);
});

test('an eliminated pick can still score in the episode it fell, then earns nothing', () => {
  const state = newSeason(0), player = state.players.reader;
  const names = ['Tang','Bjarmia','Kalmar Union'];
  applyAction(state,'reader',{ type:'roster', names }, 0);
  assert.deepEqual(episodeScore(player,0,0).roster, []);
  assert.equal(episodeScore(player,0,1).roster[2].total, 2);
  // Kalmar fell from 23 to 36. The 13-place fall costs nine points.
  assert.equal(episodeScore(player,0,2).roster[2].points.ranks, -9);
  assert.equal(episodeScore(player,0,2).roster[2].total, -7);
  assert.equal(episodeScore(player,1,4).roster[2].total, 0);
});

test('suggestions use only settled form and keep manual picks in the team', () => {
  assert.deepEqual(draftForm(0,0), {});
  assert.deepEqual(draftForm(1,1), {});
  const opening = draftOptions(0,[],['Kalmar Union']);
  assert.deepEqual(recommendTeam(opening,0,{}), ['Kalmar Union','New South Wales','Anishinaabe']);
  const form = draftForm(1,2);
  assert.equal(form.Bjarmia, 11);
  assert.equal(form['Kalmar Union'], -7);
  const late = draftOptions(1,[],['Portugal']);
  assert.deepEqual(recommendTeam(late,1,form), ['Portugal','Seychelles','Bjarmia']);
  assert.deepEqual(draftForm(1,4), form);
});

test('trade impact compares the new pick to the unchanged team at this episode’s settlement stage', () => {
  const state = newSeason(0), player = state.players.reader;
  applyAction(state,'reader',{ type:'roster', names:['Tang','Bjarmia','Kalmar Union'] },0);
  assert.equal(swapImpact(player,1,3), null);
  applyAction(state,'reader',{ type:'roster', index:1, names:['Tang','Bjarmia','Portugal'] }, timeAt(state,1));
  applyAction(state,'reader',{ type:'captain', index:1, value:'Portugal' }, timeAt(state,1));
  assert.equal(swapImpact(player,1,2), null);
  const swap = { added:'Portugal', removed:'Kalmar Union' };
  assert.deepEqual(swapImpact(player,1,3), { ...swap, difference:7 });
  assert.deepEqual(swapImpact(player,1,4), { ...swap, difference:10 });
  assert.equal(swapImpact(player,0,4), null);
});

test('the board matches the opening PR albums and links to every scouting report', () => {
  assert.deepEqual([0,1,2].map(i => living(i).length), [37,35,34]);
  const aliases = { Bjarmians:'Bjarmia', Onodaga:'Onondaga', 'Qara-Khitai':'Qara Khitai' };
  for (let ep = 33; ep <= 36; ep++) {
    const album = readFileSync(new URL('../../src/albums/pr/s5pr' + ep + '.md', import.meta.url),'utf8');
    const slides = [...album.matchAll(/scene_title: "([^"]+)"/g)].map(m => aliases[m[1]] || m[1]);
    for (const civ of field) {
      const place = slides.length - slides.indexOf(civ.name);
      assert.equal(ep === 33 ? civ.previousRank : civ.ranks[ep - 34], slides.includes(civ.name) ? place : null);
    }
    if (ep === 34 || ep === 35) {
      const board = scoutBoard(ep - 34,[],{});
      assert.equal(board.length, living(ep - 34).length);
      for (const row of board) {
        const scene = Number(row.report.split('#scene-')[1]);
        assert.equal(slides[scene - 1], row.name);
        assert.equal(row.score, undefined);
        assert.equal(row.ranks, undefined);
      }
    }
  }
});

test('the captain multiplier applies to gains and losses, including a final PR reversal', () => {
  const state = newSeason(0), player = state.players.reader;
  applyAction(state,'reader',{ type:'roster', names:['Tang','Bjarmia','Kalmar Union'] },0);
  applyAction(state,'reader',{ type:'captain', value:'Kalmar Union' },0);
  assert.equal(episodeScore(player,0,1).roster[2].total, 4);
  assert.equal(episodeScore(player,0,2).roster[2].total, -14);
  assert.equal(episodeScore(player,1,3).roster[2].total, 0);
  assert.throws(() => applyAction(state,'reader',{ type:'captain', index:1, value:'Kalmar Union' }, timeAt(state,1)));
});

test('whole-field results withhold unreleased outcomes and publish rankings only at settlement', () => {
  assert.deepEqual(draftResults(0,0), []);
  assert.deepEqual(draftResults(1,2), []);
  const provisional = draftResults(0,1);
  assert.equal(provisional.length, 37);
  assert.ok(provisional.every(row => !row.points.ranks && !row.captain));
  assert.equal(provisional.find(row => row.name === 'Luba').points.survival, 0);
  assert.equal(provisional.find(row => row.name === 'Seychelles').points.eliminations, 4);
  const final = draftResults(0,2);
  assert.equal(final[0].name, 'Bjarmia');
  assert.equal(final[0].total, 11);
  assert.equal(final[0].points.ranks, 4);
  assert.equal(draftResults(1,4).length, 35);
});

test('expanded field preserves opening prices for legacy rosters', () => {
  for (const [cost, names] of [
    [6, ['Tang','Pakistan','Yanomami','Seychelles']],
    [4, ['Anishinaabe','Bjarmia','Scythia','France']],
    [2, ['Portugal','Kalmar Union','Wallachia','Herero']],
  ]) {
    for (const name of names) assert.equal(rosterCost([name]), cost);
  }
});
