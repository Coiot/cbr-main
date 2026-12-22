// Apply the same tiers to the opening order and later form.
export function priceField(competitors, seeds) {
  const tier = Math.max(1,Math.round(competitors.length / 6));
  return competitors.map(({name,leader,cost}) => {
    const rank = seeds.indexOf(name) + 1;
    return { name, leader:leader || '', cost:cost ?? (!rank ? 4 : rank <= tier ? 6 : rank <= Math.round(competitors.length*.57) ? 4 : 2) };
  });
}

export function recentPrices(field, seeds, episodes) {
  const seedOrder = [...seeds, ...field.map(civ => civ.name).filter(name => !seeds.includes(name))];
  const totals = new Map(seedOrder.map(name => [name, 0]));
  // The newest episode contributes events only, so publishing its ranks
  // during the transfer window does not change prices midweek.
  for (const [index, episode] of episodes.entries()) {
    if (!episode) continue;
    const {before, after, events, eliminated, starters} = episode;
    const ranks = index === episodes.length - 1 ? [] : after;
    for (const {name, points} of scoreTeam({names: seedOrder}, before, ranks, events, eliminated, starters)) {
      totals.set(name, totals.get(name) + points);
    }
  }
  const order = seedOrder.filter(name => field.some(civ => civ.name === name))
    .sort((a, b) => totals.get(b) - totals.get(a));
  return priceField(field.map(({name, leader}) => ({name, leader})), order);
}

export function teamCost(field, names) {
  return names.reduce((sum,name) => sum + (field.find(c => c.name === name)?.cost ?? Infinity),0);
}

// Check the cheapest completion, including the one-transfer rule. This also
// keeps a carried, eliminated player removable without making them draftable.
export function canComplete(field, previous, picks) {
  if (picks.length > 3 || picks.length !== new Set(picks).size) return false;
  const held = new Set(previous);
  let swaps = previous.length ? 1 : 3;
  for (const name of picks) {
    const civ = field.find(c => c.name === name);
    if (!civ || (civ.out && !held.has(name)) || (!held.has(name) && --swaps < 0)) return false;
  }
  const remaining = field.filter(c => !picks.includes(c.name) && (!c.out || held.has(c.name))).sort((a,b)=>a.cost-b.cost);
  const team = [...picks];
  for (const c of remaining) {
    if (team.length === 3) break;
    if (held.has(c.name) || swaps-- > 0) team.push(c.name);
  }
  return team.length === 3 && teamCost(field,team) <= 12;
}

// A contested city can change hands dozens of times. Count a map site
// once per civilization per episode, even if its name or owner changes.
export function fantasyPoints({alive,delta,sites,wonders,kills}) {
  const move = Math.abs(delta ?? 0);
  const rank = Math.sign(delta ?? 0) * Math.min(10, move <= 5 ? move : 5 + Math.ceil((move-5)/2));
  const captures = 2 * Math.min(5,sites);
  const total = Number(alive) + rank + captures + 3*wonders + 4*kills;
  return {rank,captures,total};
}

export function scoreTeam(team, before, after, events, eliminated, starters) {
  return team.names.map(name => {
    const eligible = !starters || starters.includes(name);
    const alive = eligible && !eliminated.includes(name);
    const results = eligible ? events.filter(event => event[1] === name) : [];
    const delta = eligible && before.includes(name) && after.includes(name) ? before.indexOf(name)-after.indexOf(name) : 0;
    const count = kind => results.filter(event=>event[0]===kind).length;
    // Legacy two-field capture entries represent pre-deduplicated cities.
    const sites = new Set(results.filter(event=>event[0]==='capture').map(event=>event[2] ?? event)).size;
    const wonders = count('wonder'), kills = count('elimination');
    const {rank,captures,total} = fantasyPoints({alive,delta,sites,wonders,kills});
    return {name, points:total * (team.captain === name ? 2 : 1),
      survival:Number(alive), rank, delta, captures, wonders:3*wonders, eliminations:4*kills};
  });
}
