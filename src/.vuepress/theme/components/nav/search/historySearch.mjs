import { normalizeName } from '../../../../data/historyLinks.mjs';

const STOP_WORDS = new Set(('a about after an and are around as at be before by cbr cbrx city cities civ civilization '
  + 'did do does during episode episodes for from had has have happen happened how i in is it me of on or please s5 '
  + 'show tell that the their them then there they this to was were what when where which who why will with would you')
  .split(' '));
const SEASON_RESULT = /^(?:(?:who|which (?:civ|civilization)) (?:won|wins)(?: the (?:game|season))?|(?:who (?:is|was) (?:the )?)?(?:the )?(?:overall )?(?:winner|champion)(?: of)?|final result)$/;

export function normalizeHistory(value) {
  return normalizeName(String(value || '').replace(/([\p{L}\d])[’'ʼ]s(?=[^\p{L}\d]|$)/giu, '$1'));
}

export function seasonFiveEpisode(path) {
  const match = /^\/albums\/s5\/episode(\d+(?:\.\d+)?)(?:part\d+)?\/$/i.exec(path || '');
  return match ? Number(match[1]) : null;
}

export function historyEpisodes(pages) {
  return pages.flatMap(({ path, frontmatter: meta }) => {
    const episode = seasonFiveEpisode(path);
    const scenes = Number(meta?.scene_count || meta?.scenes?.length);
    return episode !== null && !meta?.exclude && scenes > 0 ? [{ path, episode, scenes }] : [];
  }).sort((a, b) => a.episode - b.episode);
}

export function defaultHistoryThrough(episodes, sceneLimits) {
  const unfinished = new Set(episodes.filter(({ path, scenes }) => !(sceneLimits?.[path] >= scenes))
    .map(({ episode }) => episode));
  return episodes.findLast(({ episode }) => !unfinished.has(episode))?.episode ?? episodes[0]?.episode ?? null;
}

export function historyAllows(item, throughEpisode, sceneLimits) {
  const episode = seasonFiveEpisode(item.albumPath);
  return Number.isFinite(throughEpisode) && episode !== null && episode <= throughEpisode
    && Number.isInteger(item.sceneNumber) && item.sceneNumber > 0
    && (!sceneLimits || item.sceneNumber <= sceneLimits[item.albumPath]);
}

export function historyEpisodeAssets(entries, throughEpisode, sceneLimits) {
  if (!Number.isFinite(throughEpisode)) return [];
  return entries.filter(({ episode, path }) => Number.isFinite(episode) && episode === seasonFiveEpisode(path)
    && episode <= throughEpisode
    && (!sceneLimits || sceneLimits[path] > 0));
}

export function compileHistoryVocabulary(groups) {
  const byPhrase = new Map();
  for (const [id, names] of groups.entries()) {
    for (const name of names) {
      const phrase = normalizeHistory(name);
      if (!phrase) continue;
      const tags = byPhrase.get(phrase) || [];
      if (!tags.includes(id)) tags.push(id);
      byPhrase.set(phrase, tags);
    }
  }
  const phrases = [...byPhrase.keys()].sort((a, b) => b.length - a.length);
  // normalizeName emits only Unicode letters, digits and single spaces.
  const pattern = phrases.length ? new RegExp(`(^| )(${phrases.join('|')})(?= |$)`, 'gu') : null;
  return {
    scan(normalized) {
      const tags = new Set();
      const remainder = pattern ? normalized.replace(pattern, (_, _space, phrase) => {
        for (const id of byPhrase.get(phrase)) tags.add(id);
        return ' ';
      }) : normalized;
      return { tags, remainder };
    },
  };
}

export function historyQuery(value, vocabulary) {
  const text = String(value || '');
  const qualifier = /\b(?:in|during|from)\s+(?:season 5\s+)?(?:episode|ep)\s*(\d+(?:\.\d+)?)(?!\d|\.\d|\p{L})/iu.exec(text);
  const episode = qualifier ? Number(qualifier[1]) : null;
  const normalized = normalizeHistory(qualifier ? text.replace(qualifier[0], ' ') : text)
    .replace(/\b(?:cbrx|cbr|season (?:5|five)|s5)\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
  if (SEASON_RESULT.test(normalized)) return { outcome: true, episode, words: [], tags: [], normalized };
  const { tags, remainder } = vocabulary.scan(normalized);
  const words = [...new Set(remainder.split(' ').filter(word => word && !STOP_WORDS.has(word)))];
  return { episode, words, tags: [...tags], normalized };
}

export function indexHistoryPassages(records, title) {
  const titleText = normalizeHistory(title);
  const allWords = new Set(titleText.split(' '));
  const allTags = new Set();
  let outcome = false;
  const passages = records.map(([text, ids, result]) => {
    const normalized = normalizeHistory(text);
    const words = new Set(normalized.split(' '));
    for (const word of words) allWords.add(word);
    for (const id of ids) allTags.add(id);
    if (result) outcome = true;
    return { text, normalized, words, tags: new Set(ids), outcome: result };
  });
  return { passages, words: allWords, tags: allTags, titleText, outcome };
}

export function historyMatch(index, { outcome, words, tags, normalized }) {
  if (!index?.passages.length) return null;
  if (outcome) {
    if (!index.outcome) return null;
    const passage = index.passages.find(row => row.outcome);
    return { snippet: passage.text, score: 700 + passage.outcome };
  }
  if ((!words.length && !tags.length) || !words.every(word => index.words.has(word))
    || !tags.every(tag => index.tags.has(tag))) return null;

  let best = null;
  const titleMatch = index.titleText === normalized ? 25 : 0;
  for (const passage of index.passages) {
    const wordHits = words.filter(word => passage.words.has(word)).length;
    const tagHits = tags.filter(tag => passage.tags.has(tag)).length;
    if (!wordHits && !tagHits && !titleMatch) continue;
    let score = 20 + wordHits * 12 + tagHits * 15 + titleMatch;
    if (normalized && passage.normalized.includes(normalized)) score += 20;
    if (!best || score > best.score) best = { snippet: passage.text, score };
  }
  return best;
}
