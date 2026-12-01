// Shared ranking keeps worker results comparable with the palette's local results.
export const SCENE_RESULT_LIMIT = 40;

export function normalizeText(value) {
  return String(value || '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase()
    .replace(/[’‘ʼ']/g, '').replace(/[‐‑‒–—]/g, '-').replace(/\s+/g, ' ').trim();
}

export function parseEpisodeReference(query) {
  const m = /^(?:season|s)\s*(\d+)\s*(?:episode|ep|e)\s*(\d+)(?:\s*(?:scene|sc)\s*(\d+))?$/i.exec(query.trim());
  return m && { season: Number(m[1]), episode: Number(m[2]), scene: m[3] && Number(m[3]) };
}

export function matchesEpisode(path, ref) {
  const m = /^\/albums\/s(\d+)\/episode(\d+)\/?$/i.exec(path.split('#')[0]);
  return m && Number(m[1]) === ref.season && Number(m[2]) === ref.episode;
}

export function compareSearchResults(a, b) {
  if (b.score !== a.score) return b.score - a.score;
  if ((b.sortDate || 0) !== (a.sortDate || 0)) return (b.sortDate || 0) - (a.sortDate || 0);
  return a.title.localeCompare(b.title, 'en');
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
    for (const [index, scene] of (album.scenes || []).entries()) {
      const parsed = Number.parseInt(scene.number, 10);
      const number = Number.isFinite(parsed) && parsed > 0 ? parsed : index + 1;
      const title = String(scene.title || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const label = title && title !== String(number) ? `Scene ${number}: ${title}` : `Scene ${number}`;
      items.push({
        id: `scene:${album.path}#${number}`, type: 'scene', title: `${album.title} · ${label}`,
        subtitle: album.subtitle || '', path: `${album.path}#scene-${number}`, sortDate: album.sortDate || 0,
        ...(scene.narration ? { narration: scene.narration, narrationText: normalizeText(scene.narration) } : {}),
        searchText: normalizeText(`${album.title} ${label} ${title} ${album.subtitle || ''}`),
      });
    }
  }
  return items;
}

export function searchSceneItems(items, query, limit = SCENE_RESULT_LIMIT) {
  const normalized = normalizeText(query);
  if (!normalized || limit <= 0) return [];
  const terms = normalized.split(' ');
  const ref = parseEpisodeReference(normalized);
  const best = [];
  for (const item of items) {
    const exact = ref && matchesEpisode(item.path, ref) && (!ref.scene || item.path.endsWith(`#scene-${ref.scene}`));
    const inTitle = terms.every(term => item.searchText.includes(term));
    let snippet;
    if (!exact && !inTitle) {
      if (!item.narrationText || !terms.every(term => item.narrationText.includes(term))) continue;
      const sentences = item.narration.match(/[^.!?]+[.!?]*|[.!?]+/g) || [];
      const sentence = sentences.find(text => normalizeText(text).includes(normalized))
        || sentences.find(text => normalizeText(text).includes(terms[0]));
      snippet = sentence?.trim();
    }
    const score = exact ? 1000 : inTitle
      ? (item.searchText.startsWith(normalized) ? 120 : item.searchText.includes(normalized) ? 60 : 0) + terms.length * 25 + 10
      : 15;
    const { narration, narrationText, ...metadata } = item;
    const match = { ...metadata, score, ...(snippet ? { snippet } : {}) };
    // Retain only the best results, rather than sorting every matching scene.
    let position = best.findIndex(other => compareSearchResults(match, other) < 0);
    if (position < 0) position = best.length;
    if (position < limit) best.splice(position, 0, match);
    if (best.length > limit) best.pop();
  }
  return best.map(({ searchText, ...item }) => item);
}

// Fetching, parsing and index construction all happen in the worker.
export function createSceneSearchHandler({ fetchIndex, respond }) {
  const indexes = new Map();
  let latestId;
  return async ({ id, query, manifestUrl, edition = '' }) => {
    latestId = id;
    try {
      if (!indexes.has(edition)) {
        indexes.set(edition, fetchIndex(manifestUrl, edition).then(createSceneSearchItems).catch(error => {
          indexes.delete(edition);
          throw error;
        }));
      }
      const items = await indexes.get(edition);
      if (id !== latestId) return;
      respond({ id, query, results: searchSceneItems(items, query) });
    } catch (error) {
      if (id === latestId) respond({ id, query, error: true });
    }
  };
}
