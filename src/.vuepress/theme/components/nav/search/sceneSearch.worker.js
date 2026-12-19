import { createSceneSearchHandler, createSceneSearchItems } from './sceneSearch.mjs';
import { compileHistoryVocabulary, historyEpisodeAssets } from './historySearch.mjs';

async function json(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', ...options });
  if (!response.ok) throw new Error(`Search request failed: ${response.status}`);
  return response.json();
}

const manifests = new Map();
const historyIndexes = new Map();
function cached(cache, key, load) {
  if (!cache.has(key)) cache.set(key, load().catch(error => {
    cache.delete(key);
    throw error;
  }));
  return cache.get(key);
}

const search = createSceneSearchHandler({
  async fetchIndex(manifestUrl, edition) {
    const manifest = await json(manifestUrl, { cache: 'no-cache' });
    if (manifest.version !== 1 || typeof manifest.url !== 'string') throw new Error('Invalid search manifest');
    const url = edition ? manifest.narration?.[edition] : manifest.url;
    if (!url) throw new Error('Missing narration index');
    return json(new URL(url, manifestUrl).href);
  },
  async fetchHistory(manifestUrl, throughEpisode, sceneLimits) {
    const { episodes, vocabulary } = await cached(manifests, manifestUrl, async () => {
      const { history, version } = await json(manifestUrl, { cache: 'no-cache' });
      if (version !== 1 || !Array.isArray(history?.episodes) || !Array.isArray(history.vocabulary)) {
        throw new Error('Missing Season 5 history index');
      }
      return { episodes: history.episodes, vocabulary: compileHistoryVocabulary(history.vocabulary) };
    });
    const eligible = historyEpisodeAssets(episodes, throughEpisode, sceneLimits);
    const items = await Promise.all(eligible.map(({ url }) => {
      const key = new URL(url, manifestUrl).href;
      return cached(historyIndexes, key, () => json(key).then(createSceneSearchItems));
    }));
    return { items: items.flat(), vocabulary };
  },
  respond: result => self.postMessage(result),
});
self.onmessage = event => search(event.data);
