import { isNearWord } from './typo.mjs';
import { historyAllows, historyMatch, historyQuery, indexHistoryPassages, seasonFiveEpisode } from './historySearch.mjs';

// Shared ranking keeps worker results comparable with the palette's local results.
export const SCENE_RESULT_LIMIT = 40;

export function normalizeText(value) {
  return String(value || '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase()
    .replace(/[’‘ʼ']/g, '').replace(/[‐‑‒–—]/g, '-').replace(/\s+/g, ' ').trim();
}

// Map folded offsets back to the original spelling only when folding changed
// the length. Combining marks stay attached to the preceding character.
function sourceOffsets(text) {
  const offsets = [];
  let space = true;
  for (const { 0: chunk, index } of text.matchAll(/\s+|\S\p{M}*/gu)) {
    const isSpace = /^\s/.test(chunk);
    const length = isSpace ? Number(!space) : normalizeText(chunk).length;
    if (!length) continue;
    space = isSpace;
    for (let i = 0; i < length; i++) offsets.push({ start: index, end: index + chunk.length });
  }
  return offsets;
}

// Return text nodes for Vue, never HTML from an archive title or search query.
export function searchHighlights(value, query) {
  const text = String(value ?? '');
  const folded = normalizeText(text);
  const ranges = [];
  for (const term of new Set(normalizeText(query).split(' ').filter(Boolean))) {
    for (let start = folded.indexOf(term); start >= 0; start = folded.indexOf(term, start + term.length)) {
      ranges.push({ start, end: start + term.length });
    }
  }
  if (!ranges.length) return [{ text, match: false }];
  const offsets = folded.length === text.length ? null : sourceOffsets(text);
  const chunks = [];
  let cursor = 0;
  for (const range of ranges.sort((a, b) => a.start - b.start)) {
    const start = offsets?.[range.start]?.start ?? range.start;
    const end = offsets?.[range.end - 1]?.end ?? range.end;
    if (end <= cursor) continue;
    if (start > cursor) chunks.push({ text: text.slice(cursor, start), match: false });
    if (start <= cursor && chunks.at(-1)?.match) chunks.at(-1).text += text.slice(cursor, end);
    else chunks.push({ text: text.slice(start, end), match: true });
    cursor = end;
  }
  if (cursor < text.length) chunks.push({ text: text.slice(cursor), match: false });
  return chunks;
}

// Season 1 rankings predate the sN prefix, e.g. /albums/pr/pr37/.
export function albumSeason(path) {
  const ranking = /^\/albums\/pr\/(s\d+)?pr/i.exec(path);
  if (ranking) return ranking[1]?.toLowerCase() || 's1';
  return /^\/albums\/(s\d+|mk2|others)\//i.exec(path)?.[1].toLowerCase() || '';
}

export function parseEpisodeReference(query) {
  const m = /^(?:season|s)\s*(\d+)\s*(episode|ep|e|pr)\s*(\d+(?:\.\d+)?)(?:\s*(?:part|p)\s*(\d+))?(?:\s*(?:scene|sc|#|:)\s*(\d+))?$/i.exec(query.trim());
  return m && { season: Number(m[1]), episode: Number(m[3]), scene: m[5] && Number(m[5]),
    ...(m[4] && { part: Number(m[4]) }), ...(m[2].toLowerCase() === 'pr' && { isRanking: true }) };
}

export function matchesEpisode(path, ref) {
  const album = path.split(/[?#]/)[0];
  if (ref.isRanking) {
    const m = /^\/albums\/pr\/(?:s(\d+))?pr(\d+)\/?$/i.exec(album);
    return m && !ref.part && Number(m[1] ?? 1) === ref.season && Number(m[2]) === ref.episode;
  }
  const m = /^\/albums\/s(\d+)\/episode(\d+(?:\.\d+)?)(?:part(\d+))?\/?$/i.exec(album);
  return m && (ref.season == null || Number(m[1]) === ref.season) && Number(m[2]) === ref.episode
    && (ref.part == null || Number(m[3]) === ref.part);
}

export function compareSearchResults(a, b) {
  if (b.score !== a.score) return b.score - a.score;
  if ((b.sortDate || 0) !== (a.sortDate || 0)) return (b.sortDate || 0) - (a.sortDate || 0);
  // The palette shortens scene titles after they leave the worker. Keep
  // equal-date albums together in both orderings even after that change.
  return (a.albumTitle || a.title).localeCompare(b.albumTitle || b.title, 'en')
    || (a.albumPath || '').localeCompare(b.albumPath || '', 'en')
    || (a.sceneNumber || 0) - (b.sceneNumber || 0);
}

// Omit image URLs: Community Spotlight needs them, text search does not.
export function sceneSearchPayload(albums) {
  return { version: 1, albums: albums.map(({ path, title, subtitle, sortDate, scenes }) => ({
    path, title, subtitle, sortDate,
    scenes: scenes.map(({ number, title }) => ({ number, title })),
  })) };
}

export function createSceneSearchItems(payload) {
  if (payload?.version !== 1 || !Array.isArray(payload.albums)) throw new Error('Invalid scene search index');
  const items = [];
  for (const album of payload.albums) {
    const season = albumSeason(album.path);
    for (const [index, scene] of (album.scenes || []).entries()) {
      const parsed = Number.parseInt(scene.number, 10);
      const number = Number.isFinite(parsed) && parsed > 0 ? parsed : index + 1;
      const title = String(scene.title || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const sceneTitle = title && title !== String(number) ? title : '';
      const label = `Scene ${number}` + (sceneTitle ? `: ${sceneTitle}` : '');
      items.push({
        id: `scene:${album.path}#${number}`, type: 'scene', title: `${album.title} · ${label}`,
        albumPath: album.path, albumTitle: album.title, season, sceneNumber: number, sceneTitle,
        subtitle: album.subtitle || '', path: `${album.path}#scene-${number}`, sortDate: album.sortDate || 0,
        ...(scene.narration ? { narration: scene.narration, narrationText: normalizeText(scene.narration) } : {}),
        ...(scene.history ? { historyIndex: indexHistoryPassages(scene.history, title) } : {}),
        searchText: normalizeText(`${album.title} ${label} ${title} ${album.subtitle || ''}`),
      });
    }
  }
  return items;
}

function narrationExcerpt(narration, normalized, firstTerm) {
  const sentences = narration.match(/[^.!?]+[.!?]*|[.!?]+/g) || [];
  const sentence = (sentences.find(text => normalizeText(text).includes(normalized))
    || sentences.find(text => normalizeText(text).includes(firstTerm)) || narration).trim();
  if (sentence.length <= 180) return sentence;
  const folded = normalizeText(sentence);
  const index = folded.indexOf(folded.includes(normalized) ? normalized : firstTerm);
  const hit = folded.length === sentence.length ? index : sourceOffsets(sentence)[index]?.start ?? index;
  let start = Math.max(0, Math.min(hit - 55, sentence.length - 178));
  let end = start + 178;
  if (start > 0) {
    const space = sentence.indexOf(' ', start);
    if (space >= 0 && space < hit) start = space + 1;
  }
  if (end < sentence.length) {
    const space = sentence.lastIndexOf(' ', end);
    if (space > hit + firstTerm.length) end = space;
  }
  return (start ? '…' : '') + sentence.slice(start, end).trim() + (end < sentence.length ? '…' : '');
}

// Inserting at the upper bound preserves ties and limits work as the user
// requests more matches. Excerpts are made only for the final visible rows.
function retainMatch(best, match, limit) {
  if (best.length === limit && compareSearchResults(match, best.at(-1)) >= 0) return;
  let lo = 0, hi = best.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (compareSearchResults(match, best[mid]) < 0) hi = mid;
    else lo = mid + 1;
  }
  best.splice(lo, 0, match);
  if (best.length > limit) best.pop();
}

export function searchSceneItems(items, query, limit = SCENE_RESULT_LIMIT,
  { season = '', episodePath = '', sceneLimits = null } = {}) {
  const normalized = normalizeText(query);
  if (!normalized || limit <= 0) return [];
  const terms = normalized.split(' ');
  const episode = /^(?:episode|ep)\s*(\d+(?:\.\d+)?)$/.exec(normalized);
  const reference = episode ? { episode: Number(episode[1]) } : parseEpisodeReference(normalized);
  const currentAlbum = episodePath && episodePath.split(/[?#]/)[0].replace(/\/?$/, '/');
  const currentScene = currentAlbum && /^(?:scene|sc|#)\s*(\d+)$/.exec(normalized);
  const eligible = item => (season === 'pr' ? item.albumPath.startsWith('/albums/pr/') : !season || item.season === season)
    && (!currentAlbum || item.albumPath === currentAlbum)
    && (!sceneLimits || item.sceneNumber <= sceneLimits[item.albumPath]);
  const best = [];
  for (const item of items) {
    if (!eligible(item)) continue;
    if (reference || currentScene) {
      if (reference && !matchesEpisode(item.albumPath, reference)) continue;
      if (reference?.scene != null && reference.scene !== item.sceneNumber) continue;
      if (currentScene && item.sceneNumber !== Number(currentScene[1])) continue;
      retainMatch(best, { ...item, score: episode ? 70 : 1000 }, limit);
      continue;
    }
    const inTitle = terms.every(term => item.searchText.includes(term));
    if (!inTitle && (!item.narrationText || !terms.every(term => item.narrationText.includes(term)))) continue;
    const score = inTitle
      ? (item.searchText.startsWith(normalized) ? 120 : item.searchText.includes(normalized) ? 60 : 0) + terms.length * 25 + 10
      : 15;
    retainMatch(best, { ...item, score }, limit);
  }
  // Only suggest a one-word correction when literal results run out. Never
  // expand a numbered shortcut or run edit-distance checks on the narration.
  if (!best.length && !reference && !currentScene && terms.some(t => /^\p{L}{4,}$/u.test(t))) {
    for (const item of items) {
      if (!item.sceneTitle || !eligible(item)) continue;
      const missing = terms.filter(term => !item.searchText.includes(term));
      if (missing.length !== 1 || missing[0].length < 4) continue;
      const words = normalizeText(item.sceneTitle).split(/[^\p{L}]+/u);
      if (words.some(word => isNearWord(word, missing[0]))) retainMatch(best, { ...item, score: 8 }, limit);
    }
  }
  return best.map(({ searchText, narration, narrationText, historyIndex, ...item }) => {
    if (!reference && !currentScene && narrationText && terms.every(term => narrationText.includes(term))) {
      item.snippet = narrationExcerpt(narration, normalized, terms[0]);
    }
    return item;
  });
}

export function searchHistoryItems(items, query, limit, { historyThrough, sceneLimits, vocabulary }) {
  const normalized = normalizeText(query);
  if (!normalized || limit <= 0) return [];
  const allowed = items.filter(item => historyAllows(item, historyThrough, sceneLimits));
  if (parseEpisodeReference(normalized) || /^(?:episode|ep)\s*\d+(?:\.\d+)?$/.test(normalized)) {
    return searchSceneItems(allowed, query, limit);
  }
  const plan = historyQuery(query, vocabulary);
  const best = [];
  for (const { searchText, historyIndex, ...scene } of allowed) {
    if (plan.episode !== null && plan.episode !== seasonFiveEpisode(scene.albumPath)) continue;
    const match = historyMatch(historyIndex, plan);
    if (match) retainMatch(best, { ...scene, ...match }, limit);
  }
  return best;
}

// Fetching, parsing and index construction all happen in the worker.
export function createSceneSearchHandler({ fetchIndex, fetchHistory, respond }) {
  const indexes = new Map();
  let latestId;
  return async ({ id, query, manifestUrl, edition = '', limit = SCENE_RESULT_LIMIT, ...scope }) => {
    latestId = id;
    try {
      if (scope.historyThrough != null) {
        const { items, vocabulary } = await fetchHistory(manifestUrl, scope.historyThrough, scope.sceneLimits);
        if (id !== latestId) return;
        const results = searchHistoryItems(items, query, limit + 1, { ...scope, vocabulary });
        const hasMore = results.length > limit;
        if (hasMore) results.pop();
        respond({ id, query, results, hasMore, historyThrough: scope.historyThrough });
        return;
      }
      if (!indexes.has(edition)) {
        indexes.set(edition, fetchIndex(manifestUrl, edition).then(createSceneSearchItems).catch(error => {
          indexes.delete(edition);
          throw error;
        }));
      }
      const items = await indexes.get(edition);
      if (id !== latestId) return;
      const results = searchSceneItems(items, query, limit + 1, scope);
      const hasMore = results.length > limit;
      if (hasMore) results.pop();
      respond({ id, query, results, hasMore });
    } catch (error) {
      if (id === latestId) respond({ id, query, error: true });
    }
  };
}
