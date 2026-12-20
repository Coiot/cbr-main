export const setupLimit = 256 * 1024;
export const setupOutcomes = ['yes', 'no', 'void'];

const nonempty = value => typeof value === 'string' && value.trim().length > 0;

function readJson(text, description) {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Choose a valid ${description} JSON file.`);
  }
}

export function parseDraftSetup(text) {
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
    return { number: id, question: market.question, rules, scenes };
  });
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
    const citations = result.evidence.map(cite => {
      if (cite?.kind === 'episode_scene' && Number.isSafeInteger(cite.scene) && cite.scene > 0
          && cite.url === sceneBase + cite.scene && nonempty(cite.quote)) {
        return { label: `Episode ${episode}, scene ${cite.scene}`, url: cite.url, quote: cite.quote };
      }
      if (cite?.kind === 'map_statistics' && cite.period === 'episode' && Number.isSafeInteger(cite.turn)
          && cite.turn > 0 && cite.turn === draft.endpoint?.turn
          && cite.url === `https://civbattleroyale.tv/community-tile-map/?turn=${cite.turn}`) {
        return { label: `Turn ${cite.turn} stats`, url: cite.url };
      }
      throw new Error('The resolution contains an invalid outcome citation.');
    });
    return { outcome: result.outcome, reason: result.reason, citations };
  });
  return { episode, results };
}
