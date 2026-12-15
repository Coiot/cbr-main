// Episode links stay stable when the public timeline is republished.
export function episodeMapRoute(episode, owner) {
  return { path: '/community-tile-map/', query: { episode: String(episode), ...(owner ? { owner } : {}) } };
}

// A turn shortcut is resolved against the same public timeline as an episode
// bookmark. The editor's local release may also contain later, private turns.
export function publishedMapTurn(value, active, release) {
  if (!['string', 'number'].includes(typeof value) || !/^\d{1,6}$/.test(value)) return null;
  const turn = Number(value);
  if (!active || !release || active.history !== release.history) return null;
  return turn >= active.first_turn && turn <= active.last_turn &&
    turn >= release.firstTurn && turn <= release.lastTurn ? turn : null;
}

// Never substitute the latest turn for a missing, malformed or unpublished episode.
export function episodeMapTurn(episode, active, release) {
  if (!['string', 'number'].includes(typeof episode) || !/^\d{1,4}(\.\d{1,2})?$/.test(episode)) return null;
  if (!Number.isInteger(active?.first_turn) || !Number.isInteger(active.last_turn)) return null;
  const number = String(Number(episode));
  const matches = rows => Array.isArray(rows) ? rows.filter(row => row?.episode === number) : [];
  const markers = matches(active.bookmarks);
  const turn = markers[0]?.turn;
  if (markers.length !== 1 || !Number.isInteger(turn) || turn < active.first_turn || turn > active.last_turn) return null;
  if (release !== undefined) {
    const published = matches(release?.bookmarks);
    if (!release || release.history !== active.history || turn < release.firstTurn || turn > release.lastTurn ||
      published.length !== 1 || published[0].turn !== turn) return null;
  }
  return turn;
}
