export const setupLimit = 256 * 1024;
export const setupOutcomes = ['yes', 'no', 'void'];

export const frontTitles = { territory:'Border race', siege:'Contested city', captureRace:'Capture race' };
export const weeklyTitles = {
  ...frontTitles,
  survival:'Last stand', attrition:'Scorched earth', capitals:'Capital race', tech:'Tech tree', share:'City share', empire:'City duel', crown:'Last empire',
  front:'Front line', rivalry:'Rivalry', story:'City watch', stat:'Stat race',
  milestone:'Milestone', rank:'Standings', land:'Land grab', gap:'Closing gap', series:'Best of three',
};
export const weeklySlots = [['front','rivalry','story'], ['stat'], ['milestone','rank'], ['land','gap','series']];
const finishKinds = [['survival'], ['capitals','attrition'], ['tech','share'], ['empire','crown']];
export const endgameSlots = weeklySlots.map((kinds,i) => [...kinds,...finishKinds[i]]);
export function weeklyEvidence(kind,local = false) {
  if (!local && Object.hasOwn(frontTitles,kind)) return kind === 'territory' ? 'map_tiles' : 'map_cities';
  if (['rivalry','story'].includes(kind)) return 'turn_log';
  if (!local && ['survival','capitals','attrition','share','empire','crown'].includes(kind)) return 'map_cities';
  return 'map_statistics';
}

const nonempty = value => typeof value === 'string' && value.trim().length > 0;
// Season 6 exports are local. Never make a link to the Season 5 map for them.
const mapTurn = (cite, local) => Number.isSafeInteger(cite.turn) && cite.turn >= 0
  && (local ? cite.url == null : cite.url === `https://civbattleroyale.tv/community-tile-map/?turn=${cite.turn}`);

// The series uses one cited value per civilization per stat. Keep the generator's
// order on both sides of reveal and return only what the score table displays.
function seriesTable(evidence, opening) {
  const labels = { science:'Science', score:'Score', military:'Military', production:'Production', culture:'Culture' };
  const readings = evidence.filter(e => e.kind === 'map_statistics');
  const columns = new Map();
  for (const cite of readings) {
    const [key] = Object.keys(cite.values ?? {});
    if (!nonempty(cite.civilization) || !Object.hasOwn(labels,key) || !Number.isFinite(cite.values[key])
        || Object.keys(cite.values).length !== 1) throw new Error('Invalid series reading.');
    const name = cite.civilization.replace(/^The /,'');
    if (!columns.has(name)) columns.set(name,new Map());
    if (columns.get(name).has(key)) throw new Error('Duplicate series reading.');
    columns.get(name).set(key,cite.values[key]);
  }
  const names = opening?.names ?? [...columns.keys()];
  if (columns.size !== 2 || names.some(name => columns.get(name)?.size !== 3))
    throw new Error('The series needs three readings for each contestant.');
  const rows = [...columns.get(names[0])].map(([key,left]) => {
    const right = columns.get(names[1]).get(key);
    if (right == null) throw new Error('Both sides of the series must use the same stats.');
    return { label:labels[key], values:[left,right] };
  });
  if (opening && opening.rows.some(row => !rows.some(r => r.label === row.label)))
    throw new Error('Series results must use the original stats.');
  return { names, rows };
}

// A replay keeps its private settlement inputs on the server. Only the
// observation that a reader could see at the opening turn is public.
function weeklyReading(market, local) {
  const { kind, openingTurn, reading } = market.weekly ?? {};
  if (typeof kind !== 'string' || !Object.hasOwn(weeklyTitles, kind) || !Number.isSafeInteger(openingTurn)
      || openingTurn < 0 || !nonempty(reading) || market.evidence.some(cite => {
        if (cite.kind === 'episode_scene') return false;
        if (['map_cities','map_tiles'].includes(cite.kind))
          return weeklyEvidence(kind,local) !== cite.kind || !mapTurn(cite,local) || cite.turn !== openingTurn;
        if (cite.kind === 'turn_log') return !mapTurn(cite, local) || cite.turn > openingTurn;
        return cite.kind !== 'map_statistics' || !mapTurn(cite, local) || cite.turn !== openingTurn;
      })) {
    throw new Error('Invalid opening observation for a weekly question.');
  }
  if (finishKinds.some(kinds => kinds.includes(kind)) &&
      !market.evidence.some(c => c.kind === weeklyEvidence(kind,local) && c.period === 'episode'))
    throw new Error('Missing opening endgame reading.');
  const info = { kind, openingTurn, reading };
  if (market.weekly.mapCheck !== undefined) {
    if (local || kind !== 'rivalry' || market.weekly.mapCheck !== true) throw new Error('Invalid map check.');
    info.mapCheck = true;
  }
  if (kind === 'series') info.matchup = seriesTable(market.evidence);
  return info;
}

function readTurnLog(log, endpoint, weekly) {
  const { first, last, events } = log;
  if (!Number.isSafeInteger(first) || first < 1 || !Number.isSafeInteger(last) || first > last
      || last !== endpoint?.turn || (weekly && first !== weekly.openingTurn + 1)
      || !Array.isArray(events) || events.some(({ turn, label }) =>
        !Number.isSafeInteger(turn) || turn < first || turn > last || !nonempty(label)))
    throw new Error('Invalid resolution turn log.');
  return { first, last, events:events.map(({ turn, label }) => ({ turn, label })) };
}

function readJson(text, description) {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Choose a valid ${description} JSON file.`);
  }
}

export function parseDraftSetup(text, { fronts = false } = {}) {
  const setup = readJson(text, 'market setup');
  if (setup?.kind !== 'cbrx_market_setup' || setup.version !== 1 || setup.status !== 'draft'
      || setup.window !== 'next_episode_same_season' || !Number.isSafeInteger(setup.season)
      || setup.season < 1 || !nonempty(setup.opening_episode) || !/^\d+(?:\.\d+)?$/.test(setup.opening_episode)
      || !['pending', 'reviewed'].includes(setup.review?.status)
      || !/^[a-f0-9]{64}$/.test(setup.approval?.sha256 || '')
      || !Array.isArray(setup.markets) || setup.markets.length < 1 || setup.markets.length > 6) {
    throw new Error('Choose a draft market setup exported from a CBRX approval.');
  }
  const source = `https://civbattleroyale.tv/albums/s${setup.season}/Episode${setup.opening_episode}/#scene-`;
  const seen = new Set();
  const markets = setup.markets.map(market => {
    const id = market?.question_number;
    const scenes = Array.isArray(market?.evidence)
      ? market.evidence.filter(cite => cite?.kind === 'episode_scene') : [];
    if (!Number.isSafeInteger(id) || id < 1 || id > 6 || seen.has(id) || !nonempty(market.question)
        || !setupOutcomes.every(side => nonempty(market.rules?.[side])) || !scenes.length
        || scenes.some(cite => !Number.isSafeInteger(cite.scene) || cite.scene < 1 || cite.url !== source + cite.scene)) {
      throw new Error('The draft has a missing question, settlement rule, or matching opening scene.');
    }
    seen.add(id);
    const rules = Object.fromEntries(setupOutcomes.map(side => [side, market.rules[side]]));
    const item = { number: id, question: market.question, rules, scenes };
    if (market.weekly !== undefined) {
      if (Object.hasOwn(frontTitles,market.weekly?.kind) && (!fronts || setup.season !== 5 || id !== 1))
        throw new Error('Map contests require the Season 5 front-line replay.');
      item.weekly = weeklyReading(market, setup.season === 6);
      item.scenes = scenes.map(({ kind, scene, title, quote, url }) => ({ kind, scene, title, quote, url }));
    }
    return item;
  });
  const weekly = markets.filter(m => m.weekly);
  if (weekly.length && (new Set(weekly.map(m => m.weekly.kind)).size !== weekly.length
      || weekly.some(m => m.weekly.openingTurn !== weekly[0].weekly.openingTurn)))
    throw new Error('Weekly questions must use different categories and the same opening turn.');
  return { season: setup.season, episode: setup.opening_episode, review: setup.review.status,
    approvalSha256: setup.approval.sha256, markets };
}

export function parseDraftResolution(text, setup) {
  if (setup?.review !== 'reviewed') {
    throw new Error('Load a reviewed market setup draft first.');
  }
  const draft = readJson(text, 'market resolution');
  const episode = draft?.episode;
  const elapsed = Number(episode) - Number(setup.episode);
  if (draft?.version !== 3 || draft.status !== 'draft' || draft.approved !== true
      || draft.season !== setup.season || draft.previous_episode !== setup.episode
      || draft.source_sha256 !== setup.approvalSha256
      || typeof episode !== 'string' || !/^\d+(?:\.\d+)?$/.test(episode)
      || !(elapsed > 0 && elapsed <= 1)
      || !Array.isArray(draft.resolutions) || draft.resolutions.length !== setup.markets.length) {
    throw new Error('Choose the next-episode resolution draft for this reviewed approval.');
  }
  const sceneBase = `https://civbattleroyale.tv/albums/s${setup.season}/Episode${episode}/#scene-`;
  const results = setup.markets.map((market, index) => {
    // Resolution IDs are positions in the approval snapshot, not original question numbers.
    const matches = draft.resolutions.filter(row => row?.id === index + 1);
    const result = matches[0];
    if (matches.length !== 1 || result.question !== market.question
        || !setupOutcomes.every(side => result[side] === market.rules[side])
        || !['Yes', 'No', 'Void'].includes(result.outcome) || !nonempty(result.reason)
        || !Array.isArray(result.evidence) || (result.outcome !== 'Void' && result.evidence.length === 0)) {
      throw new Error('The resolution does not match the approved question and rules.');
    }
    const local = setup.season === 6 && !!market.weekly;
    if (market.weekly && result.outcome !== 'Void') {
      const kind = weeklyEvidence(market.weekly.kind,local);
      if (!result.evidence.some(cite => cite?.kind === kind))
        throw new Error('The weekly result is missing its required evidence.');
    }
    const citations = result.evidence.map(cite => {
      if (cite?.kind === 'episode_scene' && Number.isSafeInteger(cite.scene) && cite.scene > 0
          && cite.url === sceneBase + cite.scene && nonempty(cite.quote)) {
        return { label: `Episode ${episode}, scene ${cite.scene}`, url: cite.url, quote: cite.quote };
      }
      if (['map_cities','map_tiles'].includes(cite?.kind) && market.weekly && weeklyEvidence(market.weekly.kind,local) === cite.kind
          && cite.period === 'episode' && mapTurn(cite,local) && cite.turn > market.weekly.openingTurn
          && cite.turn === draft.endpoint?.turn)
        return { label: `Turn ${cite.turn} map`, url:cite.url };
      // A positive technology milestone may be evidenced during the episode.
      // A negative answer still requires the actual closing reading.
      const earlyTech = market.weekly?.kind === 'tech' && result.outcome === 'Yes'
        && cite?.key === 'technologies' && Number.isSafeInteger(draft.endpoint?.turn) && cite.turn < draft.endpoint.turn;
      if (cite?.kind === 'map_statistics' && cite.period === 'episode' && mapTurn(cite, local)
          && cite.turn > 0 && (cite.turn === draft.endpoint?.turn || earlyTech)
          && (!market.weekly || cite.turn > market.weekly.openingTurn)) {
        return { label: `Turn ${cite.turn} stats`, ...(!local && { url: cite.url }) };
      }
      if (cite?.kind === 'turn_log' && market.weekly && mapTurn(cite, local)
          && Number.isSafeInteger(draft.endpoint?.turn)
          && cite.turn > market.weekly.openingTurn && cite.turn <= draft.endpoint.turn) {
        return { label: `Turn ${cite.turn} log`, ...(!local && { url: cite.url }) };
      }
      throw new Error('The resolution contains an invalid outcome citation.');
    });
    // Multiple owners in a stat race share one closing snapshot.
    const links = market.weekly ? [...new Map(citations.map(c => [c.label, c])).values()] : citations;
    const outcome = { outcome: result.outcome, reason: result.reason, citations:links };
    if (market.weekly?.matchup && result.outcome !== 'Void') {
      outcome.matchup = seriesTable(result.evidence,market.weekly.matchup);
      const wins = outcome.matchup.rows.filter(({values:[a,b]}) => a > b).length;
      if ((wins >= 2) !== (result.outcome === 'Yes')) throw new Error('Incorrect series outcome.');
    }
    if (market.weekly?.mapCheck && result.outcome !== 'Void') {
      const proof = result.evidence.find(c => c.kind === 'turn_log');
      if (!result.turnLog || proof.turn !== draft.endpoint.turn || !Array.isArray(proof.counts)
          || proof.counts.length !== 2 || proof.counts.some(n => !Number.isSafeInteger(n) || n < 0)
          || proof.counts.includes(0) !== (proof.mapCheck === true))
        throw new Error('Missing ownership check for a recorded zero.');
      if (proof.mapCheck) outcome.mapChecked = true;
    }
    if (result.turnLog) outcome.turnLog = readTurnLog(result.turnLog, draft.endpoint, market.weekly);
    return outcome;
  });
  return { episode, results };
}
