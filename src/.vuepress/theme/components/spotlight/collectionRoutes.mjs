// Keep existing published collection URLs, editor bookmarks and entry anchors
// working as inline Spotlight views.
export function legacyCollectionRoute({ query, hash }) {
  const { view, ...rest } = query;
  if (view === 'mine') rest.library = 'mine';
  return { path: '/spotlight/', query: { view: 'collections', ...rest }, hash, replace: true };
}

export function collectionRoute(query, patch) {
  const next = { ...query, view: 'collections', ...patch };
  for (const key of Object.keys(next)) {
    if (!next[key]) delete next[key];
  }
  return { path: '/spotlight/', query: next };
}

export function leaveCollections(query) {
  const { library, search, offset, id, edit, ...rest } = query;
  return rest;
}
