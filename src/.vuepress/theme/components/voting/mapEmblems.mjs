const neutral = { light: 1, saturation: 1 };
const winner = { light: 1.28, saturation: 1 };
const unranked = { light: .18, saturation: 0 };
const lastPlace = { light: .25, saturation: .04 };
const runnerUp = { light: .66, saturation: .56 };

function rankedTone(rank, count, seats) {
  if (!rank) return unranked;
  if (rank === 1) return winner;
  if (rank <= seats) return { light: 1.12, saturation: 1 };
  const steps = count - seats - 1;
  const fraction = steps ? (rank - seats - 1) / steps : 1;
  return {
    light: runnerUp.light + fraction * (lastPlace.light - runnerUp.light),
    saturation: runnerUp.saturation + fraction * (lastPlace.saturation - runnerUp.saturation),
  };
}

// A region's emblem order follows its fixed candidate roster.
export function regionEmblems(points, { region, ranking = [], results = false, winners = [], runnersUp = [] }) {
  return points.map(([x, y, diameter], index) => {
    const id = index + 1;
    let tone = neutral;
    if (results && winners.length) {
      tone = winners.includes(id) ? winner : runnersUp.includes(id) ? runnerUp : lastPlace;
    } else if (!results && ranking.length) {
      tone = rankedTone(ranking.indexOf(id) + 1, points.length, region?.seats ?? 1);
    }
    return { x, y, diameter, number:region?.number, id, ...tone };
  });
}

export function weekEmblems(regions, maps, offsets, picks, rankings = {}) {
  const icons = new Map();
  for (const region of regions) {
    const [dx, dy] = offsets[region.number];
    const selected = picks[region.id] ?? [];
    const points = maps[region.number].icons;
    const ranking = rankings[region.id];
    points.forEach(([cx, cy, diameter], index) => {
      const x = dx + cx, y = dy + cy;
      const key = [x, y].join(',');
      const picked = selected.includes(index + 1);
      const tone = ranking?.length ? rankedTone(ranking.indexOf(index + 1) + 1, points.length, region.seats) : picked ? winner : lastPlace;
      // A shared spot takes its brightest appearance across adjoining rosters.
      if (!icons.has(key) || tone.light > icons.get(key).light) {
        icons.set(key, { x, y, diameter, number:region.number, id:index+1, picked, ...tone });
      }
    });
  }
  return [...icons.values()];
}
