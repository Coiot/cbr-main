import assert from 'node:assert/strict';
import test from 'node:test';
import { applyAction, newSeason, record, restoreSeason, timeAt } from '../../src/.vuepress/theme/components/communitySeason/seasonGame.mjs';
import { isListed, ownProfile, profileSections, recapFor, recapSummary } from '../../src/.vuepress/theme/components/communitySeason/readerSeason.mjs';

function replay() {
  const state = newSeason(0);
  const play = (stage, action) => applyAction(state, 'reader', action, stage ? timeAt(state, stage - 1) : 0);
  play(0, { type: 'profile', favorite: 'Japan', name: 'Reader One', flair: 'A private cheer', visible: {} });
  play(0, { type: 'roster', names: ['Tang', 'Bjarmia', 'Herero'] });
  play(0, { type: 'captain', value: 'Bjarmia' });
  play(1, { type: 'ballot', values: { mvp: 'Scythia' } });
  play(2, { type: 'roster', index: 1, names: ['Tang', 'Bjarmia', 'Portugal'] });
  play(2, { type: 'captain', index: 1, value: 'Portugal' });
  play(3, { type: 'ballot', index: 1, values: { surprise: 'Anishinaabe' } });
  return state;
}

test('shared profile permissions never reveal team or ballot choices', () => {
  const state = replay();
  const shared = visible => profileSections(state, 4, 'reader', visible);
  assert.equal(isListed(state.players.reader.visible), false);
  assert.deepEqual(shared(state.players.reader.visible), {});
  assert.deepEqual(shared({ scores: 'false', credits: 1, history: 'yes' }), {});
  assert.equal(isListed({ history: true }), true);
  assert.deepEqual(shared({ history: true }), {
    history: [
      { index: 0, number: 35, drafted: true, votes: 1, categories: 1 },
      { index: 1, number: 36, drafted: true, votes: 1, categories: 1 },
    ], voted: false,
  });
  const scores = shared({ scores: true });
  assert.deepEqual(Object.keys(scores), ['stats']);
  assert.equal(scores.stats.total, record(state.players.reader, 4).fantasy);
  assert.deepEqual(scores.stats.team, []);
  assert.doesNotMatch(JSON.stringify(shared({ credits: true, scores: true, history: true })), /Tang|Bjarmia|Herero|Portugal|Scythia|Anishinaabe/);
});

test('only released episodes contribute scores, ballots and bylines', () => {
  const state = replay();
  const profile = stage => ownProfile(state, stage, 'reader');
  assert.deepEqual(profile(0).stats.team, []);
  assert.equal(profile(0).history[0].votes, 0);
  assert.equal(profile(1).history.length, 1);
  assert.equal(profile(1).stats.scores[0].pending, true);
  assert.equal(profile(2).stats.scores[0].pending, false);
  assert.equal(profile(2).history[1].votes, 0);
  assert.equal(profile(2).stats.scores.length, 1);
  assert.equal(profile(3).stats.scores.length, 2);
  assert.equal(profileSections(state, 0, 'narrator', { credits: true }).bylines.length, 0);
  assert.equal(profileSections(state, 1, 'narrator', { credits: true }).bylines[0].episode, 35);
  assert.equal(profileSections(state, 0, 'mapper', { credits: true }).tiles.length, 3);
});

test('captain bonus is included once, and team scores reflect swaps and losses', () => {
  const state = replay();
  const { stats } = ownProfile(state, 4, 'reader');
  assert.equal(stats.total, 50);
  assert.equal(stats.bonus, 21);
  assert.deepEqual(stats.team[0], {
    name: 'Bjarmia', weeks: { 35: { points: 22, captain: true }, 36: { points: -1, captain: false } }, total: 21,
  });
  assert.equal(stats.team[1].weeks[35], undefined);
  assert.equal(stats.team[1].weeks[36].points, 20);
  assert.equal(stats.team.reduce((n, row) => n + row.total, 0), stats.total);
});

test('only the season finale has an export, and it includes only chosen sections', () => {
  const player = replay().players.reader;
  const all = { identity: true, flair: true, scores: true, team: true, ballots: true, highlights: true };
  for (let i = 0; i < 4; i++) assert.equal(recapFor(player, i, all), null);
  const minimum = recapFor(player, 4, { team: true });
  assert.deepEqual(minimum.team, []);
  assert.equal(recapSummary(minimum), 'Civ Battle Royale, Season 5, Episodes 35–36');
  const scores = recapFor(player, 4, { scores: true, ballots: true });
  assert.deepEqual(scores.stats, [['Fantasy points', 50], ['Captain bonus', '+21'], ['Weekly votes', '2/2']]);
  assert.doesNotMatch(JSON.stringify(scores), /Reader One|Japan|cheer|Tang|Herero|Bjarmia|Portugal|Scythia|Aures/);
  const card = recapFor(player, 4, all);
  for (const label of ['Reader One', 'Japan', 'A private cheer', 'Bjarmia', 'Portugal', 'as captain']) {
    assert.ok(recapSummary(card).includes(label));
  }
  assert.doesNotMatch(JSON.stringify(card), /Qara Khitai|Aures|Tlingit|Scythia/);
  assert.deepEqual(recapFor(player, 7, all), card);
});

test('older progress loads without a captain and retired choices stay out of the card', () => {
  const state = replay();
  const entry = state.players.reader.entries[0];
  delete entry.captain;
  entry.ballot = { narration: 'Old vote' };
  entry.reaction = 'Private comment';
  entry.predictions = { capture: 'Old pick' };
  const saved = restoreSeason(JSON.stringify(state));
  const card = recapFor(saved.players.reader, 4, { scores: true, ballots: true, team: true });
  assert.deepEqual(card.stats, [['Fantasy points', 39], ['Captain bonus', '+10'], ['Weekly votes', '1/2']]);
  assert.doesNotMatch(JSON.stringify(card), /Old vote|Old pick|Private comment/);
});
