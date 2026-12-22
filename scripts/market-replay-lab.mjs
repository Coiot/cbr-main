import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseDraftResolution, parseDraftSetup, weeklyEvidence, weeklySlots, endgameSlots, frontTitles } from '../src/.vuepress/theme/components/market/draftSetup.mjs';

// One link for each scene even when several excerpts support the same claim.
function uniqueLinks(entries) {
  const seen = new Set();
  return entries.filter(({ url }) => !seen.has(url) && seen.add(url));
}

// The shared parser checks citation URLs and turn bounds. Each weekly
// question must also cite the observation used to select it, even when
// the next episode will have insufficient evidence to settle it.
function hasWeeklyObservation(market) {
  if (!market.weekly || market.experiment || !Array.isArray(market.evidence)) return false;
  const kind = weeklyEvidence(market.weekly.kind);
  return market.evidence.some(cite => cite?.kind === kind && cite.period === 'episode');
}

// Reuse the live parser's evidence, URL and rule checks in memory. These archived
// questions never enter the approval workflow or the scheduled market directory.
function replayRound(row, digest, attempt, revealed, fronts) {
  const episode = String(row.episode), target = String(row.target);
  const round = {
    key:'replay-5-' + target + '-' + digest + '-' + attempt, episode, target, cutoff:null,
    markets:[], open:!revealed, results:revealed ? [] : null,
  };
  if (!row.markets.length && !row.results.length) return round;
  const setup = parseDraftSetup(JSON.stringify({
    kind:'cbrx_market_setup', version:1, status:'draft', window:'next_episode_same_season',
    season:5, opening_episode:episode, approval:{ sha256:digest }, review:{ status:'reviewed' },
    markets:row.markets.map(({ question, evidence, yes, no, void:cancelled, weekly }, i) => ({
      question_number:i+1, question, evidence, rules:{ yes, no, void:cancelled }, weekly,
    })),
  }), { fronts });
  round.markets = setup.markets.map((market, i) => {
    const { topic, subjects, experiment, reading, openingTurn } = row.markets[i];
    if (experiment === true) {
      if (!Number.isSafeInteger(openingTurn) || openingTurn < 1 || typeof reading !== 'string' || !reading.trim()
        || (row.endpoint?.turn != null && openingTurn >= row.endpoint.turn)) {
        throw new Error('Invalid opening observation');
      }
      Object.assign(market, { experiment, reading, openingTurn });
    }
    const scenes = uniqueLinks(market.scenes).map(({ scene, title, quote, url }) => ({ scene, title, quote, url }));
    return { ...market, scenes, topic:topic || 'Question ' + market.number,
      subjects:Array.isArray(subjects) ? subjects.filter(name => typeof name === 'string') : [] };
  });
  if (revealed) {
    const { results } = parseDraftResolution(JSON.stringify({
      version:3, status:'draft', approved:true, season:5, previous_episode:episode,
      episode:target, source_sha256:digest, endpoint:row.endpoint, resolutions:row.results,
    }), setup);
    round.results = results.map((result, i) => {
      const { reviewNote, path, finish } = row.results.find(r => r.id === i+1);
      if (fronts) {
        const first = round.markets[i].weekly.openingTurn;
        if (typeof path !== 'string' || !/^[YN?]+$/.test(path) || path.length !== row.endpoint.turn - first + 1 ||
            path.at(-1) !== result.outcome[0] || !['Close','Other','Static','Unchallenged','Late swing'].includes(finish))
          throw new Error('Invalid answer history');
        result.track = { path, finish, first };
      }
      if (typeof reviewNote === 'string' && reviewNote.trim()) result.reviewNote = reviewNote.trim();
      return { ...result, citations:uniqueLinks(result.citations) };
    });
  }
  return round;
}

// Reuse the frozen weekly and endgame rounds, replacing only the rivalry.
function mapRound(file, entry) {
  const { target, source, draft, market, result } = entry;
  if (!['weekly','endgame'].includes(source)) throw new Error('Invalid map replay source');
  const base = JSON.parse(fs.readFileSync(path.join(path.dirname(file),'season5-'+source+'.json'),'utf8'));
  const rows = base.rounds.filter(row => row.target === target);
  const [row] = rows;
  if (base.season !== 5 || base.format !== source || rows.length !== 1 || !draft || draft !== row.draft)
    throw new Error('Map replay requires the matching frozen round');
  const original = row.markets[0];
  if (original.weekly.kind === 'rivalry') {
    if (market?.weekly?.mapCheck !== true || market.weekly.kind !== 'rivalry' ||
        market.question !== original.question || market.weekly.match !== original.weekly.match ||
        market.weekly.identity !== original.weekly.identity || result?.id !== 1)
      throw new Error('Invalid map rivalry');
    row.markets[0] = market;
    row.results[0] = result;
  } else if (market || result) throw new Error('Only rivalries have map checks');
  return row;
}

// Apply just the changed slots to the map replay. Expose the earlier
// prompts for comparison, never earlier outcomes or closing observations.
function activeRound(file, row) {
  const data = JSON.parse(fs.readFileSync(path.join(path.dirname(file),'season5-active.json'),'utf8'));
  const weeks = data.rounds.map(w => w.target);
  if (data.season !== 5 || data.format !== 'active' || new Set(weeks).size !== weeks.length)
    throw new Error('Invalid active rivals replay');
  const patch = data.rounds.find(w => w.target === row.target);
  const previous = {};
  if (patch) {
    if (patch.original !== row.draft || !patch.picks.length) throw new Error('Stale rivalry comparison');
    for (const {market,result} of patch.picks) {
      const i = result.id - 1, original = row.markets[i];
      if (!Number.isInteger(result.id) || !original || previous[result.id] ||
          original.weekly.identity !== market.weekly.identity ||
          original.weekly.openingTurn !== market.weekly.openingTurn)
        throw new Error('Invalid revised pick');
      previous[result.id] = original.question;
      row.markets[i] = market;
      row.results[i] = result;
    }
    row.draft = patch.draft;
  }
  const first = row.markets[0], proof = data.rivals[row.target];
  let matchup;
  if (first.weekly.kind === 'rivalry') {
    if (proof?.turn !== first.weekly.openingTurn || !first.weekly.mapCheck ||
        ![proof.owners,proof.cities,proof.captures].every(values => values.length === 2) ||
        !proof.owners.every((o,i) => o === first.weekly.owners[i] && Number.isSafeInteger(proof.cities[i])
          && proof.cities[i] > 0 && Number.isSafeInteger(proof.captures[i]) && proof.captures[i] > 0))
      throw new Error('Both rivals need cities on the opening map');
    matchup = {names:first.subjects,rows:[
      {label:'Cities held',values:proof.cities}, {label:'Captured',values:proof.captures},
    ]};
  }
  return {weeks,previous,matchup};
}

// The reveal flag, ledger and free picks live under the same reader and
// episode. A restart changes the attempt rather than deleting any previous one.
export function replayWindow({ file, directory, reader, target, format, submission, ledger }) {
  const archive = JSON.parse(fs.readFileSync(file, 'utf8'));
  const fronts = format === 'fronts';
  const active = format === 'active';
  const source = active ? 'map' : format;
  const matches = archive.rounds.filter(r => r.target === Number(target));
  if (archive.season !== 5 || archive.format !== source || matches.length !== 1)
    throw new Error('Invalid Season 5 replay');
  const row = source === 'map' ? mapRound(file, matches[0]) : matches[0];
  const comparison = active ? activeRound(file, row) : null;
  if (row.episode !== row.target - 1
      || !Array.isArray(row.markets) || !Array.isArray(row.results))
    throw new Error('Invalid Season 5 replay');
  if (fronts || ['weekly','endgame','map'].includes(source)) {
    const slots = fronts ? [['rivalry','survival',...Object.keys(frontTitles)],...endgameSlots.slice(1)]
      : format === 'weekly' ? weeklySlots : endgameSlots;
    const opening = row.markets[0]?.weekly?.openingTurn;
    if (row.markets.length !== slots.length || row.results.length !== slots.length
        || !slots.every((kinds,i) => kinds.includes(row.markets[i]?.weekly?.kind))
        || !Number.isSafeInteger(row.endpoint?.turn)
        || opening >= row.endpoint.turn || !row.markets.every(hasWeeklyObservation))
      throw new Error('Invalid weekly replay slate');
  }
  // Keep existing attempts stable while separating the two editions.
  const digest = createHash('sha256').update(format ?? '').update(JSON.stringify(row)).digest('hex');
  const root = path.join(directory, 'replays', reader, String(row.target), digest);
  const marker = path.join(root, 'attempt.json');
  let { attempt, revealed } = ledger ? ledger.markers?.[digest] ?? { attempt:0, revealed:false } : fs.existsSync(marker)
    ? JSON.parse(fs.readFileSync(marker, 'utf8')) : { attempt:0, revealed:false };
  if (!Number.isSafeInteger(attempt) || attempt < 0 || typeof revealed !== 'boolean')
    throw new Error('Invalid replay attempt');
  let round = replayRound(row, digest, attempt, revealed, fronts);
  const accepted = submission?.key === round.key && Object.keys(submission).length === 2
    && submission.action === (revealed ? 'restart' : 'reveal');
  if (accepted) {
    if (revealed) attempt++;
    revealed = !revealed;
    round = replayRound(row, digest, attempt, revealed, fronts);
    if (ledger) (ledger.markers ??= {})[digest] = { attempt, revealed };
    else {
      fs.mkdirSync(root, { recursive:true, mode:0o700 });
      fs.writeFileSync(marker + '.tmp', JSON.stringify({ attempt, revealed }), { mode:0o600 });
      fs.renameSync(marker + '.tmp', marker);
    }
  }
  const state = {
    status:'draft', season:5, replay:true, current:revealed ? null : round,
    previous:revealed ? round : null, history:[], refreshIn:30_000,
  };
  if (fronts) {
    const revised = Object.hasOwn(frontTitles,row.markets[0].weekly.kind);
    if (revised !== (typeof row.earlier === 'string' && !!row.earlier.trim())) throw new Error('Missing comparison');
    round.previousQuestions = revised ? {1:row.earlier} : {};
  }
  if (comparison) {
    state.revisedWeeks = comparison.weeks;
    round.previousQuestions = comparison.previous;
    if (comparison.matchup) round.markets[0].weekly.matchup = comparison.matchup;
  }
  if (format) state.format = format;
  return { state, folder:path.join(root, String(attempt)), attemptKey:digest+':'+attempt, accepted };
}

// Read approved historical questions through the same validation as replay.
// The marker lives only in memory, so opening Week 2 cannot reveal an archive
// attempt or disclose this week's outcomes.
export function rehearsalWindow(file, directory, preview) {
  const round = (target, released) => {
    const args = {file,directory,reader:'sample',target,format:'fronts',ledger:{}};
    const {current} = replayWindow(args).state;
    if (!released) return current;
    return replayWindow({...args,submission:{key:current.key,action:'reveal'}}).state.previous;
  };
  const second = preview === '2';
  const current = round(second ? 3 : 2,false);
  current.cutoff = Date.parse(second ? '2027-01-20T00:00:00Z' : '2027-01-13T00:00:00Z');
  return {state:{status:'draft',season:6,preview:true,current,previous:second ? round(2,true) : null,
    history:[],refreshIn:30000},folder:path.join(directory,'rehearsal')};
}
