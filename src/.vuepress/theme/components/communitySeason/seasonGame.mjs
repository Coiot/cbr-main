import { countRegionalVote } from '../../../../shared/seasonVoting.mjs';
import { answers, awardCategories, episodes, field, living, polls, questions, squares } from './seasonData.mjs';

const day = 86_400_000;
export const milestones = [
  [1, 'Release Episode 35'], [4, 'Publish Episode 35 Results'],
  [8, 'Release Episode 36'], [11, 'Open Award Nominations'],
  [13, 'Open Award Voting'], [16, 'Publish Award Results'], [18, 'Close Runoffs'],
];
export const timeAt = (state, step) => state.start + milestones[step][0] * day;
export const stageAt = (state, now) => milestones.filter((_, i) => now + state.offset >= timeAt(state, i)).length;
export function phase(stage, index) {
  if (stage < index * 2) return 'upcoming';
  if (stage === index * 2) return 'picks';
  if (stage === index * 2 + 1) return 'ballot';
  return 'closed';
}
export const emptyEntry = () => ({ predictions: {}, ballot: {}, marks: [], reaction: '' });
export const getEntry = (player, i) => player?.entries[i] ?? emptyEntry();
export function newPlayer(name, favorite = '', flair = '') {
  return { name, favorite, flair, entries: {}, awards: {}, runoffs: {}, visible: { scores: false, credits: false, history: false } };
}
export function newSeason(start) {
  const players = {
    reader: newPlayer('Local Reader', 'Seychelles'),
    mapper: newPlayer('Local Cartographer', 'Tang'),
    narrator: newPlayer('NopeCopter · demo', 'Scythia'),
  };
  // A repeatable comparison field lets a single tester inspect aggregates, ties and standings.
  for (let k = 0; k < 20; k++) {
    const player = newPlayer('Sample Reader ' + (k + 1));
    for (let i = 0; i < episodes.length; i++) {
      const entry = emptyEntry();
      const choices = questions(i);
      for (const [j, q] of choices.entries()) entry.predictions[q.key] = q.options[(k * 3 + j) % q.options.length];
      for (const [j, q] of polls(i).entries()) entry.ballot[q.key] = q.options[(k + j) % q.options.length];
      entry.pool = { civ: living(i)[(k + 2 * i) % living(i).length], call: k % 3 ? 'Survives' : 'Eliminated' };
      entry.roster = ['Tang', 'Bjarmia', k % 2 ? 'Herero' : 'Portugal'];
      player.entries[i] = entry;
    }
    players['sample-' + k] = player;
  }
  return { start, offset: 0, players, nominations: {} };
}
function check(ok, message) { if (!ok) throw new Error(message); }
export function rosterFor(player, index) {
  return player.entries[index]?.roster ?? (index ? rosterFor(player, index - 1) : []);
}
export const rosterCost = names => names.reduce((sum, name) => sum + (field.find(c => c.name === name)?.cost || 0), 0);
export function poolChoices(player, index) {
  const eligible = living(index);
  for (let lookback = Math.min(2, index); lookback > 0; lookback--) {
    const used = Array.from({ length: lookback }, (_, n) => player.entries[index - 1 - n]?.pool?.civ);
    const available = eligible.filter(civ => !used.includes(civ));
    if (available.length) return available;
  }
  return eligible;
}
export function bingoCard(id, i) {
  let seed = 17;
  for (const c of id + '/s5/' + i) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
  function shuffle(values) {
    const out = [...values];
    for (let n = out.length - 1; n > 0; n--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor(seed / 4294967296 * (n + 1));
      [out[n], out[j]] = [out[j], out[n]];
    }
    return out;
  }
  const deck = Object.keys(squares);
  return shuffle([0, 4, 8].flatMap(n => shuffle(deck.slice(n, n + 4)).slice(0, 3)));
}
export function confirmedSquares(i, stage) {
  if (stage < 2 * i + 1) return [];
  const hits = Object.keys(episodes[i].bingo);
  if (stage >= 2 * i + 2) {
    const changed = field.some(c => c.ranks[i] !== c.ranks[i + 1] && [c.ranks[i], c.ranks[i + 1]].some(rank => rank != null && rank <= 3));
    if (changed) hits.push('podium');
  }
  return hits;
}
export function lines(card, marked) {
  return [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]
    .filter(line => line.every(n => marked.includes(card[n]))).length;
}
export function episodeScore(player, i, stage) {
  const entry = getEntry(player, i), status = phase(stage, i);
  const released = ['ballot', 'closed'].includes(status);
  const result = { correct: 0, answered: 0, pool: 0, kills: 0, roster: [], fantasy: 0 };
  if (!released) return result;
  const solutions = answers(i);
  for (const [key, pick] of Object.entries(entry.predictions)) {
    if (key === 'rank' && status !== 'closed') continue;
    result.answered++;
    if (solutions[key]?.includes(pick)) result.correct++;
  }
  const ep = episodes[i];
  if (entry.pool) {
    const survived = living(i + 1).includes(entry.pool.civ);
    if (survived && entry.pool.call === 'Survives') result.pool = 1;
    if (!survived && entry.pool.call === 'Eliminated') { result.pool = 4; result.kills = 1; }
  }
  for (const name of rosterFor(player, i)) {
    const civ = field.find(c => c.name === name);
    const moves = ep.events.filter(e => e[1] === name);
    const points = {
      survival: Number(living(i + 1).includes(name)),
      captures: 2 * moves.filter(e => e[0] === 'capture').length,
      wonders: 3 * moves.filter(e => e[0] === 'wonder').length,
      eliminations: 4 * moves.filter(e => e[0] === 'elimination').length,
      ranks: status === 'closed' && living(i).includes(name) && civ.ranks[i + 1] != null
        ? Math.max(-5, Math.min(5, civ.ranks[i] - civ.ranks[i + 1])) : 0,
    };
    const total = Object.values(points).reduce((a, b) => a + b, 0);
    result.roster.push({ name, points, total });
    result.fantasy += total;
  }
  return result;
}
export function record(player, stage) {
  const total = { correct: 0, answered: 0, fantasy: 0, pool: 0, kills: 0, streak: 0 };
  for (const i of episodes.keys()) {
    const score = episodeScore(player, i, stage);
    for (const key of ['correct', 'answered', 'fantasy', 'pool', 'kills']) total[key] += score[key];
    if (phase(stage, i) === 'closed') total.streak = score.correct ? total.streak + 1 : 0;
  }
  return total;
}
export function standings(state, stage, metric) {
  const rows = Object.entries(state.players).map(([id, p]) => ({ id, name: p.name, ...record(p, stage) }));
  const compare = (a, b) => b[metric] - a[metric] || (metric === 'pool' ? b.kills - a.kills : 0);
  rows.sort((a, b) => compare(a, b) || a.name.localeCompare(b.name, 'en', { numeric: true }));
  rows.forEach((row, i) => { row.place = i && !compare(rows[i - 1], row) ? rows[i - 1].place : i + 1; });
  return rows;
}
export function pollCounts(state, stage, i, question) {
  if (phase(stage, i) !== 'closed') return null;
  const counts = Object.fromEntries(question.options.map(name => [name, 0]));
  let total = 0;
  for (const p of Object.values(state.players)) {
    const vote = getEntry(p, i).ballot[question.key];
    if (vote && Object.hasOwn(counts, vote)) { counts[vote]++; total++; }
  }
  return { total, rows: Object.entries(counts).sort((a, b) => b[1] - a[1]) };
}
export function shortlist(state, key) {
  const category = awardCategories.find(item => item.key === key);
  return [...category.seeds, ...(state.nominations[key] || []).filter(n => n.approved).map(n => [n.name, n.ep, n.scene])];
}
export function awardCount(state, stage, key) {
  if (stage < 6) return null;
  const candidates = shortlist(state, key), ballots = [];
  for (const [id, player] of Object.entries(state.players)) {
    let ranking = player.awards[key];
    if (id.startsWith('sample-')) {
      const n = Number(id.slice(7));
      ranking = n < 10 ? [1, 2] : [2, 1];
    }
    if (ranking?.length) ballots.push({ ranking, weight: 1 });
  }
  const count = countRegionalVote({ seats: 1, candidates }, ballots);
  const rounds = count.seats[0] || [], last = rounds.at(-1);
  // A tied elimination can affect everyone still standing. Put all continuing names on the runoff.
  const runoff = last?.tied ? Object.keys(last.counts).map(Number) : [];
  const votes = Object.fromEntries(runoff.map(id => [id, 0]));
  if (stage >= 7 && runoff.length) {
    for (const [id, p] of Object.entries(state.players)) {
      const pick = id.startsWith('sample-') ? runoff[Number(id.slice(7)) % runoff.length] : p.runoffs[key];
      if (runoff.includes(pick)) votes[pick]++;
    }
  }
  const winners = runoff.length && stage >= 7
    ? runoff.filter(id => votes[id] === Math.max(...Object.values(votes)) && votes[id] > 0) : count.winners;
  return { rounds, total: count.total, winners, runoff, votes };
}

export function applyAction(state, id, action, now) {
  const stage = stageAt(state, now), i = action.index ?? 0;
  if (action.type === 'advance') {
    check(stage === action.from && stage < milestones.length, 'The lab clock has already moved.');
    state.offset = timeAt(state, stage) - now;
    return;
  }
  const player = state.players[id];
  check(player && episodes[i], 'Choose a reader and episode.');
  const entry = player.entries[i] ??= emptyEntry();
  const status = phase(stage, i);
  if (['predictions', 'roster', 'pool'].includes(action.type)) check(status === 'picks', 'Episode picks are locked.');
  switch (action.type) {
    case 'predictions':
    case 'ballot': {
      const ballot = action.type === 'ballot';
      if (ballot) check(status === 'ballot', 'The ballot is closed.');
      const opts = ballot ? polls(i) : questions(i);
      const next = {};
      for (const q of opts) {
        const value = action.values[q.key];
        if (!value) continue;
        check(q.options.includes(value), 'Choose an available answer.');
        next[q.key] = value;
      }
      check(Object.keys(next).length, 'Choose at least one answer.');
      entry[action.type] = next;
      break;
    }
    case 'roster': {
      const list = action.names, prior = i ? rosterFor(player, i - 1) : [];
      check(Array.isArray(list) && list.length === 3 && new Set(list).size === 3, 'Draft three different civilizations.');
      check(list.every(name => living(i).includes(name) || prior.includes(name)), 'Choose eligible civilizations.');
      check(rosterCost(list) <= 12, 'Your roster must cost 12 credits or less.');
      check(!prior.length || list.filter(name => !prior.includes(name)).length <= 1, 'Make at most one swap this episode.');
      entry.roster = [...list];
      break;
    }
    case 'pool':
      check(poolChoices(player, i).includes(action.civ) && ['Survives', 'Eliminated'].includes(action.call), 'Choose an eligible civilization and outcome.');
      entry.pool = { civ: action.civ, call: action.call };
      break;
    case 'mark':
      check(status !== 'upcoming' && bingoCard(id, i).includes(action.square), 'This square is unavailable.');
      entry.marks = entry.marks.includes(action.square) ? entry.marks.filter(k => k !== action.square) : [...entry.marks, action.square];
      break;
    case 'reaction':
      check(status === 'closed' && typeof action.text === 'string', 'Settle this episode first.');
      entry.reaction = action.text.trim().slice(0, 70);
      break;
    case 'profile':
      player.favorite = String(action.favorite || '').slice(0, 60);
      player.flair = String(action.flair || '').trim().slice(0, 80);
      for (const key of Object.keys(player.visible)) player.visible[key] = action.visible[key] === true;
      break;
    case 'nominate': {
      const category = awardCategories.find(c => c.key === action.key);
      check(stage === 4 && category && !['favorite', 'narrator'].includes(action.key), 'Nominations are closed for this category.');
      const ep = episodes.find(e => e.number === action.ep), name = String(action.name || '').trim();
      check(name.length > 0 && name.length <= 70 && ep && Number.isInteger(action.scene) && action.scene >= 1 && action.scene <= ep.scenes, 'Add a name and a valid episode scene.');
      const list = state.nominations[action.key] ??= [];
      check(![...category.seeds.map(c => c[0]), ...list.map(n => n.name)].some(n => n.toLowerCase() === name.toLowerCase()), 'That nominee is already listed.');
      list.push({ name, ep: ep.number, scene: action.scene, approved: false });
      break;
    }
    case 'approve': {
      const nominee = state.nominations[action.key]?.find(n => n.name === action.name);
      check(stage === 4 && nominee, 'Nominations are closed.');
      nominee.approved = !nominee.approved;
      break;
    }
    case 'award': {
      check(stage === 5 && awardCategories.some(c => c.key === action.key), 'Award voting is closed.');
      const ids = action.ranking, max = shortlist(state, action.key).length;
      check(Array.isArray(ids) && ids.length && new Set(ids).size === ids.length && ids.every(n => Number.isInteger(n) && n >= 1 && n <= max), 'Rank at least one nominee, with each nominee appearing once.');
      player.awards[action.key] = [...ids];
      break;
    }
    case 'runoff':
      check(stage === 6 && awardCategories.some(c => c.key === action.key) && awardCount(state, stage, action.key).runoff.includes(action.pick), 'Choose a runoff finalist.');
      player.runoffs[action.key] = action.pick;
      break;
    default: throw new Error('Unknown lab action.');
  }
}
