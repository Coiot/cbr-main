import { MOODS, countsByScene, normalizePath, sceneAlbumLabel } from '../spotlightModel.mjs';

const categories = [
  ['all', 'Most popular'], ['funny', 'Funniest'],
  ['surprises', 'Biggest surprises'], ['heartbreak', 'Most heartbreaking'],
];
export const statisticCategories = categories.map(([key, label]) => ({
  ...MOODS.find(item => item.key === key), key, label,
}));

// Iterate over the scenes the reader can see, never over a season's entire
// reaction table. Rows for unpublished or partially read albums cannot add
// to the counts or leak an image, a title or a future episode number.
export function reactionStats(episodes, rows, category = 'all') {
  const keys = statisticCategories.find(item => item.key === category)?.reactions;
  const counts = countsByScene(rows);
  const scenes = [];
  const byEpisode = new Map();
  let total = 0;
  for (const album of episodes) {
    const number = album.number;
    const episode = byEpisode.get(number) || { number, score: 0, best: null };
    byEpisode.set(number, episode);
    const path = normalizePath(album.path);
    const label = sceneAlbumLabel({ path, episodeNumber: number }, true);
    for (const scene of album.scenes) {
      const to = path + '#scene-' + scene.number;
      const reactions = counts.get(to);
      if (!reactions) continue;
      const matching = Object.entries(reactions).filter(([key]) => !keys || keys.includes(key));
      const score = matching.reduce((sum, [,count]) => sum + count, 0);
      if (!score) continue;
      const title = !scene.title || scene.title === String(scene.number) ? 'Scene ' + scene.number : scene.title;
      const topReaction = matching.sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
      scenes.push({ number, position: scene.number, label, title, to, score, topReaction,
        thumbnail: scene.thumbnailUrl || scene.previewUrl || '', preview: scene.previewUrl || '' });
      total += score;
      episode.score += score;
    }
  }
  const bestFirst = (a,b) => b.score - a.score || b.number - a.number;
  scenes.sort((a,b) => bestFirst(a,b) || a.position - b.position || a.to.localeCompare(b.to));
  for (const scene of scenes) byEpisode.get(scene.number).best ||= scene;
  const trend = [...byEpisode.values()].sort((a,b) => a.number - b.number);
  return { total, sceneCount: scenes.length, topScenes: scenes.slice(0, 5), trend,
    topEpisodes: trend.filter(item => item.score).sort(bestFirst).slice(0, 3) };
}

// A season can contain episode 0, decimal specials and multiple parts of the
// same episode. A map endpoint or rank is safe only once the episode is done.
export function comparisonProfiles(profiles, season, episodes, maxCompleteEpisode) {
  if (!Number.isFinite(maxCompleteEpisode)) return [];
  const allowed = new Set(episodes.filter(e => e.season === season && e.number <= maxCompleteEpisode).map(e => e.number));
  for (const episode of episodes) {
    if (episode.season === season && (!episode.scenes.length || episode.scenes.length < episode.scene_count)) {
      allowed.delete(episode.number);
    }
  }
  const visible = row => allowed.has(row.episode);
  return profiles.filter(p => p.path.startsWith('/civilizations/' + season + '/')).map(profile => ({
    name: profile.name, path: profile.path, slug: profile.path.split('/').at(-2), emblem: profile.emblem,
    ranks: profile.ranks.filter(visible),
    territory: season === 's5' ? profile.territory.filter(visible) : [],
  })).sort((a,b) => a.name.localeCompare(b.name, 'en'));
}

export function defaultComparison(profiles) {
  // Start with the two highest-ranked competitors in the last visible poll.
  // If there is no ranking, use the alphabetical roster.
  const last = Math.max(...profiles.map(profile => profile.ranks.at(-1)?.episode ?? -1));
  const rank = p => p.ranks.at(-1)?.episode === last ? p.ranks.at(-1).rank : Infinity;
  return [...profiles].sort((a,b) => rank(a) - rank(b)).slice(0, 2);
}

export function comparisonPlayers(profiles, defaults, query) {
  // A tighter episode limit can change the default pair. Keep an explicit
  // choice in its own slot when it becomes the other slot's new default.
  const selected = profiles.find(p => p.slug === query.secondCiv);
  const first = profiles.find(p => p.slug === query.firstCiv) ||
    (selected === defaults[0] ? defaults[1] : defaults[0]);
  const second = selected && selected !== first ? selected : defaults.find(p => p !== first);
  return [first, second].filter(Boolean);
}

export function metricEpisodes(profiles, metric) {
  const numbers = new Set();
  for (const profile of profiles) {
    const rows = metric === 'rank' ? profile.ranks : profile.territory;
    for (const row of rows) numbers.add(row.episode);
  }
  return [...numbers].sort((a,b) => a - b);
}

export function comparisonSeries(players, episodes, metric) {
  const ranking = metric === 'rank';
  const series = players.map(profile => {
    const values = new Map((ranking ? profile.ranks : profile.territory).map(row => [row.episode, row[metric]]));
    return episodes.map(episode => values.get(episode));
  });
  const minimum = ranking ? 1 : 0;
  const maximum = Math.max(minimum + 1, ...series.flat().filter(Number.isFinite));
  const span = episodes.at(-1) - episodes[0];
  const positions = episodes.map(number => span ? (number - episodes[0]) / span * 100 : 50);
  const paths = series.map(values => {
    const runs = [];
    values.forEach((value, i) => {
      if (!Number.isFinite(value)) return;
      if (!Number.isFinite(values[i - 1]) || episodes[i] - episodes[i - 1] > 1) runs.push([]);
      const y = (ranking ? value - minimum : maximum - value) / (maximum - minimum) * 100;
      runs.at(-1).push([positions[i], y]);
    });
    return runs;
  });
  const label = value => ranking ? '#' + value : value.toLocaleString();
  return { positions, paths, series, top: label(ranking ? minimum : maximum), bottom: label(ranking ? maximum : minimum) };
}
