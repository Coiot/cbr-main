import { mapReleaseRequest } from '../community/official/mapReleaseApi.mjs';

// A map can be published independently of the website. Check for a newer
// release when visiting a profile and share one replay across the whole roster.
function replay(active) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./territory.worker.mjs', import.meta.url), { type: 'module' });
    const timeout = setTimeout(() => finish(null), 30000);
    function finish(series) {
      clearTimeout(timeout);
      worker.terminate();
      if (series) resolve(series);
      else reject(new Error('Could not load the official map history.'));
    }
    worker.onmessage = event => finish(event.data);
    worker.onerror = () => finish(null);
    worker.postMessage(active);
  });
}

export function createTerritoryLoader(
  manifest = () => mapReleaseRequest({ action: 'manifest' }, null, AbortSignal.timeout(10000)),
  load = replay,
) {
  let pending;
  let checkedAt = 0;
  let history;
  return async (buildId, owner) => {
    if (!pending || Date.now() - checkedAt > 60000) {
      checkedAt = Date.now();
      pending = manifest().catch(error => {
        pending = null;
        throw error;
      });
    }
    const { active } = await pending;
    if (!active) {
      pending = null;
      history = null;
      return [];
    }
    if (active.id === buildId) return null;
    if (history?.id !== active.id) {
      const series = load(active).catch(error => {
        if (history?.id === active.id) history = null;
        throw error;
      });
      history = { id: active.id, series };
    }
    return (await history.series)[owner] || [];
  };
}

export const currentTerritory = createTerritoryLoader();
