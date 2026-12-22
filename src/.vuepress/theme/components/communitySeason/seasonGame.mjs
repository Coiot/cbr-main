import { fantasyPoints } from '../../../../shared/seasonSixDraft.mjs';
import { countRegionalVote } from '../../../../shared/seasonVoting.mjs';
import { awardCategories, episodes, field, living, polls, voteTopics } from './seasonData.mjs';

const day = 86_400_000;
export const milestones = [
  [1, 'Release Episode 35'], [4, 'Publish Episode 35 Results'],
  [8, 'Release Episode 36'], [11, 'Open Award Nominations'],
  [13, 'Open Award Voting'], [16, 'Publish Award Results'], [18, 'Close Runoffs'],
];
export const timeAt = (state, step) => state.start + milestones[step][0] * day;
export const stageAt = (state, now) => milestones.filter((_, i) => now + state.offset >= timeAt(state, i)).length;
// One day for last week's rankings, one for Fantasy, then predictions. These
// switch the homepage feature only. The team still locks at release.
export function draftDay(state, index) {
  if (!index || !episodes[index]) return null;
  const start = timeAt(state, index * 2 - 1) + day;
  return { start, end:start + day };
}
export function phase(stage, index) {
  if (stage < index * 2) return 'upcoming';
  if (stage === index * 2) return 'picks';
  if (stage === index * 2 + 1) return 'ballot';
  return 'closed';
}
export const emptyEntry = () => ({ ballot: {}, captain: '' });
export const getEntry = (player, i) => player?.entries[i] ?? emptyEntry();
export function newPlayer(name, favorite = '', flair = '') {
  return { name, favorite, flair, entries: {}, awards: {}, runoffs: {}, visible: { scores: false, credits: false, history: false } };
}
// Simulated readers favor two contenders per question. The remaining votes
// are spread across the eligible field, leaving room for close finishes.
const favorites = [
  { mvp:['Bjarmia','Seychelles'], surprise:['Scythia','Tang'], defense:['Herero','Susquehannock'], setback:['Kalmar Union','Luba'] },
  { mvp:['Portugal','Yanomami'], surprise:['France','Anishinaabe'], defense:['Zazzau','Wallachia'], setback:['Herero','Bjarmia'] },
];
function sampleVote(i, question, k) {
  const pair = favorites[i][question.key];
  if (k < 6) return pair[0];
  const jointLead = question.key === 'defense' || question.key === 'surprise';
  const split = jointLead ? 12 : 11;
  if (k < split) return pair[1];
  const others = question.options.filter(name => !pair.includes(name));
  return others[(k * 5 + i) % others.length];
}

export function newSeason(start) {
  const players = {
    reader: newPlayer('Local Reader', 'Seychelles'),
    mapper: newPlayer('Local Cartographer', 'Tang'),
    narrator: newPlayer('NopeCopter, demo', 'Scythia'),
  };
  // Give each sample reader a legal team and a distinct place in the voting field.
  for (let k = 0; k < 20; k++) {
    const player = newPlayer('Sample Reader ' + (k + 1));
    let team = [];
    for (let i = 0; i < episodes.length; i++) {
      const entry = emptyEntry();
      const eligible = living(i);
      team = [6, 4, 2].map((cost, slot) => {
        const tier = field.filter(c => c.cost === cost && eligible.includes(c.name));
        return eligible.includes(team[slot]) ? team[slot] : tier[(k * (slot + 1) + i) % tier.length].name;
      });
      entry.roster = [...team];
      entry.captain = team[(k + i) % 3];
      for (const q of polls(i)) entry.ballot[q.key] = sampleVote(i,q,k);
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
export function episodeScore(player, i, stage) {
  const entry = getEntry(player, i), status = phase(stage, i);
  const released = ['ballot', 'closed'].includes(status);
  const result = { roster: [], fantasy: 0 };
  if (!released) return result;
  const ep = episodes[i];
  for (const name of rosterFor(player, i)) {
    const civ = field.find(c => c.name === name);
    const moves = ep.events.filter(e => e[1] === name);
    const alive = living(i + 1).includes(name);
    const sites = new Set(moves.filter(e=>e[0]==='capture').map(e=>e[2])).size;
    const delta = status === 'closed' && living(i).includes(name) && civ.ranks[i + 1] != null
      ? civ.ranks[i] - civ.ranks[i + 1] : 0;
    const wonders = moves.filter(e=>e[0]==='wonder').length, kills = moves.filter(e=>e[0]==='elimination').length;
    const {rank,captures} = fantasyPoints({alive,delta,sites,wonders,kills});
    const points = {survival:Number(alive),captures,wonders:3*wonders,eliminations:4*kills,ranks:rank};
    const captain = entry.captain === name;
    const total = Object.values(points).reduce((a, b) => a + b, 0) * (captain ? 2 : 1);
    result.roster.push({ name, points, total, captain });
    result.fantasy += total;
  }
  return result;
}
export function record(player, stage) {
  const total = { fantasy: 0, ballots: 0, votes: 0 };
  for (const i of episodes.keys()) {
    if (stage < 2 * i + 1) continue;
    total.fantasy += episodeScore(player, i, stage).fantasy;
    const [question] = polls(i);
    const votes = Number(question.options.includes(getEntry(player, i).ballot[question.key]));
    total.ballots += Number(votes > 0);
    total.votes += votes;
  }
  return total;
}
export function standings(state, stage) {
  const rows = Object.entries(state.players).filter(([, p]) =>
    episodes.some((_, i) => stage >= 2 * i + 1 && rosterFor(p, i).length)
  ).map(([id, p]) => ({ id, name: p.name, ...record(p, stage) }));
  const compare = (a, b) => b.fantasy - a.fantasy;
  rows.sort((a, b) => compare(a, b) || a.name.localeCompare(b.name, 'en', { numeric: true }));
  rows.forEach((row, i) => { row.place = i && !compare(rows[i - 1], row) ? rows[i - 1].place : i + 1; });
  return rows;
}
export function pollCounts(state, stage, i, question) {
  if (phase(stage, i) !== 'closed') return null;
  return choiceCounts(state, i, question);
}
export function pollWinners(totals) {
  return totals?.rows.filter(([,n]) => n > 0 && n === totals.rows[0][1]).map(([name]) => name) || [];
}
export function ballotRecord(state, id, i, stage) {
  if (phase(stage,i) !== 'closed') return null;
  const [question] = polls(i);
  const { key, options } = question;
  const selected = getEntry(state.players[id],i).ballot[key];
  const totals = pollCounts(state,stage,i,question);
  const best = pollWinners(totals);
  const hit = best.includes(selected);
  const impact = {};
  if (hit && best.length > 1) impact[key] = 'Your vote tied the lead.';
  else if (hit && totals.rows[0][1] - totals.rows[1]?.[1] === 1 && totals.rows[1][1] > 0) {
    impact[key] = 'Your vote broke the tie.';
  }
  return { winners:{ [key]:best }, impact, matches:Number(hit), votes:Number(options.includes(selected)) };
}
function choiceCounts(state, i, question) {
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
  if (action.type === 'draftDay') {
    const window = draftDay(state,i);
    check(window && stage === i * 2 && now + state.offset < window.start, 'The replay clock has already moved.');
    state.offset = window.start - now;
    return;
  }
  if (action.type === 'advance') {
    check(stage === action.from && stage < milestones.length, 'The lab clock has already moved.');
    state.offset = timeAt(state, stage) - now;
    return;
  }
  const player = state.players[id];
  check(player && Number.isInteger(i) && episodes[i], 'Choose a reader and episode.');
  const entry = player.entries[i] ??= emptyEntry();
  const status = phase(stage, i);
  if (['roster', 'captain'].includes(action.type)) check(status === 'picks', 'Episode picks are locked.');
  switch (action.type) {
    case 'captain':
      check(action.value === '' || (rosterFor(player, i).includes(action.value) && living(i).includes(action.value)),
        'Choose a living civilization on your saved team.');
      entry.captain = action.value;
      break;
    case 'ballot': {
      check(status === 'ballot', 'The ballot is closed.');
      const [{ key, options }] = polls(i);
      const legacy = action.key === undefined;
      if (legacy) {
        check(action.values && Object.keys(action.values).every(name => name === key), 'Choose an available category.');
        check(action.values[key], 'Choose an answer.');
      }
      const value = legacy ? action.values[key] : action.value;
      check((legacy || action.key === key) && (value === null || options.includes(value)), 'Choose an available answer.');
      entry.ballot = value === null ? {} : { [key]:value };
      break;
    }
    case 'roster': {
      const list = action.names, prior = i ? rosterFor(player, i - 1) : [];
      check(Array.isArray(list) && list.length === 3 && new Set(list).size === 3, 'Draft three different civilizations.');
      check(list.every(name => living(i).includes(name) || prior.includes(name)), 'Choose eligible civilizations.');
      check(rosterCost(list) <= 12, 'Your roster must cost 12 credits or less.');
      check(!prior.length || list.filter(name => !prior.includes(name)).length <= 1, 'Make at most one swap this episode.');
      entry.roster = [...list];
      if (!list.includes(entry.captain)) entry.captain = '';
      break;
    }
    case 'profile':
      if (id === 'reader' && action.name !== undefined) {
        const name = String(action.name).trim();
        check(name && name.length <= 32 && !name.includes('@'), 'Choose a replay name up to 32 characters without an email address.');
        player.name = name;
      }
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

// Do not replace unreadable progress with a fresh replay during initialization.
export function restoreSeason(raw) {
  const state = JSON.parse(raw);
  const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
  check(Number.isFinite(state.start) && Number.isFinite(state.offset) && object(state.nominations) &&
    ['reader','mapper','narrator'].every(key => state.players[key]), 'Invalid replay.');
  for (const [id,player] of Object.entries(state.players)) {
    check(typeof player.name === 'string' && object(player.entries) && object(player.visible) &&
      object(player.awards) && object(player.runoffs), 'Invalid player.');
    for (const [index, entry] of Object.entries(player.entries)) {
      const i = Number(index);
      check(episodes[i] && object(entry.ballot), 'Invalid entry.');
      // Keep retired votes in the local save without letting them count in a new category.
      const [question] = polls(i);
      for (const key of ['blunder', 'narration', 'danger', ...voteTopics.map(topic => topic.key)]) {
        if (key === question.key || !Object.hasOwn(entry.ballot, key)) continue;
        (entry.legacyBallot ??= {})[key] = entry.ballot[key];
        delete entry.ballot[key];
      }
      if (id.startsWith('sample-') && entry.legacyBallot) {
        entry.ballot[question.key] ??= sampleVote(i,question,Number(id.slice(7)));
      }
      check(Object.entries(entry.ballot).every(([key, value]) =>
        key === question.key && question.options.includes(value)), 'Invalid ballot.');
      if (entry.roster) check(Array.isArray(entry.roster) && entry.roster.length === 3 &&
        new Set(entry.roster).size === 3 && rosterCost(entry.roster) <= 12 &&
        entry.roster.every(name => field.some(c => c.name === name)), 'Invalid roster.');
      if (entry.captain) check(rosterFor(player, i).includes(entry.captain) && living(i).includes(entry.captain), 'Invalid captain.');
    }
  }
  return state;
}
