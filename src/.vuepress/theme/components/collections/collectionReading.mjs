import { collectionEntryKey, collectionMapLink, collectionMapSeason, collectionScenes, isMapTurn, validMapTurn } from './collectionModel.mjs';

export const entryHash = number => `#entry-${number}`;
export const entryNumberFromHash = hash => {
  const match = String(hash || '').match(/^#entry-([1-9]\d*)$/);
  return match ? Number(match[1]) : null;
};
export const readingMode = value => value === 'horizontal' ? 'horizontal' : 'vertical';
export function collectionEntries(albums, selections, season = '', through = 'all', map = {}) {
  const scenes = new Map(collectionScenes(albums, selections, season, through).map(card => [card.id, card]));
  return selections.flatMap((entry, index) => {
    const card = isMapTurn(entry) ? mapEntry(entry, map) : scenes.get(collectionEntryKey(entry));
    return card ? [{ ...card, entryNumber: index + 1 }] : [];
  });
}

function mapEntry(entry, { active, scope }) {
  if (!validMapTurn(entry) || !active || !scope || entry.history !== active.history
    || entry.turn < active.first_turn || entry.turn > active.last_turn) return null;
  const episode = active.bookmarks?.find(marker => marker.turn >= entry.turn)?.episode;
  if (episode == null || (scope.season !== 'all' && scope.season !== collectionMapSeason)
    || (scope.from !== 'all' && Number(episode) < Number(scope.from))
    || (scope.through !== 'all' && Number(episode) > Number(scope.through))
    || (scope.episode !== 'all' && Number(episode) !== Number(scope.episode))
    || (scope.completed != null && Number(episode) > scope.completed)) return null;
  return { ...entry, id: collectionEntryKey(entry), title: `Turn ${entry.turn}`, season: collectionMapSeason, episode,
    to: collectionMapLink(entry) };
}
export function retainedEntryIndex(cards, previousId, hash = '') {
  const number = entryNumberFromHash(hash);
  const index = cards.findIndex(card => number ? card.entryNumber === number : card.id === previousId);
  return Math.max(0, index);
}

// Cache and deduplicate whole album payloads, with bounded concurrency across a long collection.
export function createCollectionSceneLoader(fetchAlbum, concurrency = 3) {
  const cache = new Map(), queue = [], controllers = new Set();
  let running = 0, disposed = false;
  const abortError = () => Object.assign(new Error('Reader closed.'), { name: 'AbortError' });
  function pump() {
    while (!disposed && running < concurrency && queue.length) {
      const task = queue.shift(), controller = new AbortController();
      running++; controllers.add(controller);
      Promise.resolve().then(() => fetchAlbum(task.album, controller.signal)).then(data => {
        if (!Array.isArray(data?.scenes)) throw new Error('Scene data unavailable.');
        if (disposed) throw abortError();
        task.resolve(data);
      }).catch(error => { cache.delete(task.album.path); task.reject(error); })
        .finally(() => { controllers.delete(controller); running--; pump(); });
    }
  }
  return {
    async load(album, number) {
      if (disposed) throw abortError();
      if (!album?.scene_data_url) throw new Error('Scene data unavailable.');
      if (!cache.has(album.path)) {
        const promise = new Promise((resolve, reject) => queue.push({ album, resolve, reject }));
        cache.set(album.path, promise); pump();
      }
      const data = await cache.get(album.path);
      const scene = Number.isInteger(number) ? data.scenes[number - 1] : null;
      if (!scene) throw new Error('Scene unavailable.');
      return scene;
    },
    dispose() {
      disposed = true;
      for (const controller of controllers) controller.abort();
      for (const task of queue.splice(0)) task.reject(abortError());
      cache.clear();
    },
  };
}
