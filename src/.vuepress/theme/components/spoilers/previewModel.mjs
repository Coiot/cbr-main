import { albumSeason } from '../nav/search/sceneSearch.mjs';
import { readingStatus } from '../albums/library/readingLibrary.js';

// Preview access covers an album's title and cover only. Search and Spotlight
// must still limit individual scenes to actual reading progress.
export function previewIndex(pages) {
  const seasons = new Map();
  const standalone = [];
  for (const { path, frontmatter: meta } of pages) {
    if (!meta || meta.exclude || !/^\/albums\/[^/]+\/[^/]+\/$/.test(path)) continue;
    const entry = { path, count: Number(meta.scene_count || meta.scenes?.length) };
    const season = albumSeason(path);
    const parts = /\/(?:s\d+)?(?:episode|part|pr)(\d+(?:\.\d+)?)(?:part(\d+))?\/$/i.exec(path);
    if (!parts || !/^(s\d+|mk2)$/.test(season)) {
      standalone.push(entry);
      continue;
    }
    if (!seasons.has(season)) seasons.set(season, { episodes: [], rankings: [] });
    const series = seasons.get(season);
    const list = path.startsWith('/albums/pr/') ? series.rankings : series.episodes;
    list.push({ ...entry, number: Number(parts[1]), part: Number(parts[2] || 0) });
  }
  for (const { episodes } of seasons.values()) {
    episodes.sort((a, b) => a.number - b.number || a.part - b.part);
  }
  return { seasons, standalone };
}

export function reachedEnd(row, count) {
  const status = readingStatus(row);
  return status === 'finished' || (status === 'in_progress' && count > 0 &&
    (row.resume_scene >= count || row.completedCount >= count));
}

export function availablePreviews(index, records) {
  const visible = new Set();
  for (const entry of index.standalone) {
    if (reachedEnd(records[entry.path], entry.count)) visible.add(entry.path);
  }
  for (const { episodes, rankings } of index.seasons.values()) {
    const last = episodes.findLastIndex(entry => reachedEnd(records[entry.path], entry.count));
    // The optional introduction does not consume the first regular episode.
    const next = episodes.findIndex((entry, i) => i > last && entry.number > 0);
    episodes.forEach((entry, i) => {
      if (entry.number === 0 || i <= last || i === next) visible.add(entry.path);
    });
    // Rankings follow the last part of the matching episode. They never
    // advance or hold back the story, even when published out of order.
    const through = episodes[last]?.number;
    for (const entry of rankings) {
      if (reachedEnd(records[entry.path], entry.count) || (through !== undefined && entry.number <= through
        && entry.number !== episodes[last + 1]?.number)) visible.add(entry.path);
    }
  }
  return visible;
}

export function spoilerDestination(to, visible) {
  const path = typeof to === 'string' ? to.split(/[?#]/)[0] : to?.path;
  if (!path) return false;
  if (path === '/albums/') return to?.query?.edition === 'pr';
  if (/^\/albums\/[^/]+\/[^/]+\/$/.test(path)) return !visible.has(path);
  return /^\/(community-tile-map|civilizations|spotlight|collections|albums\/pr)\//.test(path);
}
