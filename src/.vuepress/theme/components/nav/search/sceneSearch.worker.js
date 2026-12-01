import { createSceneSearchHandler } from './sceneSearch.mjs';

async function json(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', ...options });
  if (!response.ok) throw new Error(`Search request failed: ${response.status}`);
  return response.json();
}

const search = createSceneSearchHandler({
  async fetchIndex(manifestUrl, edition) {
    const manifest = await json(manifestUrl, { cache: 'no-cache' });
    if (manifest.version !== 1 || typeof manifest.url !== 'string') throw new Error('Invalid search manifest');
    const url = edition ? manifest.narration?.[edition] : manifest.url;
    if (!url) throw new Error('Missing narration index');
    return json(new URL(url, manifestUrl).href);
  },
  respond: result => self.postMessage(result),
});
self.onmessage = event => search(event.data);
