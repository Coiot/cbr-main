// The Season 5 native census is sampled before that turn's ownership events.
// Cross-check it with the previous map frame. A map gain alone never scores.
export function ownershipWindows(map, timeline, statistics) {
  const census = new Map(statistics.players.map(p => [p.owner, p.values.cities]));
  const byTurn = new Map();
  for (const event of map.events) {
    if (!byTurn.has(event.turn)) byTurn.set(event.turn, []);
    byTurn.get(event.turn).push(event);
  }
  const windows = {};
  let start = map.firstTurn, previous = timeline.frame(start);
  for (const {episode, turn:end} of map.bookmarks) {
    const checked = new Set(census.keys()), incoming = new Map(), zero = new Set();
    const record = (owner, site) => {
      if (!incoming.has(owner)) incoming.set(owner, new Set());
      incoming.get(owner).add(site);
    };
    for (let t = start + 1; t <= end; t++) {
      const events = byTurn.get(t) ?? [];
      const current = timeline.frame(t);
      if (!events.length || previous.warnings.length || current.warnings.length) checked.clear();
      const owners = new Map(), totals = new Map();
      for (const city of previous.cities) {
        owners.set(city.id, city.owner);
        totals.set(city.owner, (totals.get(city.owner) ?? 0) + 1);
      }
      for (const owner of checked) {
        const value = census.get(owner)?.[t], total = totals.get(owner) ?? 0;
        // Allow the series to stop only after an explicit zero. A revival
        // needs a fresh reading as soon as a city exists again.
        if (value !== total && !(value == null && !total && zero.has(owner))) checked.delete(owner);
        if (value === 0) zero.add(owner);
        else if (value != null) zero.delete(owner);
      }
      for (const city of current.cities) {
        if (owners.has(city.id) && owners.get(city.id) !== city.owner) record(city.owner, city.index);
      }
      // Also block a zero for a transient transfer even if a city returns to
      // its original owner or is razed before the end of this same turn.
      for (const event of events) {
        if (event.kind === 'capture') for (const site of event.tiles) record(event.owner, site);
      }
      previous = current;
    }
    windows[episode] = {start, turn:end, checked:[...checked],
      incoming:Object.fromEntries([...incoming].map(([owner, sites]) => [owner, [...sites]]))};
    start = end;
  }
  return windows;
}
