import { readingStatus, readingTarget } from './readingLibrary.js';
import { guestProgress } from './readingStorage.js';

function albumPages(pages) {
  return new Map(pages.filter(page => page?.path?.startsWith('/albums/') &&
    !page.frontmatter?.exclude &&
    (Number(page.frontmatter?.scene_count) > 0 || page.frontmatter?.scenes?.length > 0))
    .map(page => [page.path, page]));
}

function candidate(page, row, label, score) {
  const to = readingTarget(page, row);
  const scene = to.hash.slice('#scene-'.length);
  return { label, to, score: Number.isFinite(score) ? score : 0,
    meta: `${page.frontmatter.title || page.title} · Scene ${scene}` };
}

export function cloudReadingReturn(pages, records) {
  const albums = albumPages(pages);
  return Object.values(records).filter(row => albums.has(row.page_path) && readingStatus(row) === 'in_progress')
    .map(row => candidate(albums.get(row.page_path), row, 'Continue Reading', Date.parse(row.updated_at)))
    .sort((a, b) => b.score - a.score)[0] || null;
}

// Continue Reading can point to an unread episode or a recent reread.
// The map should only advance as far as the reader has actually reached.
export function furthestEpisode(entries, records) {
  let furthest = null;
  for (const entry of entries) {
    if (entry.number != null && (furthest === null || entry.number > furthest) && readingStatus(records[entry.path]) !== 'not_started') {
      furthest = entry.number;
    }
  }
  return furthest;
}

export function readingMarker(markers, reached) {
  const limit = Math.max(1, reached ?? 0);
  return markers.findLast(marker => Number(marker.episode) <= limit);
}

export function archiveMapEpisode(entries, records, markers) {
  return readingMarker(markers, furthestEpisode(entries, records))?.episode || '1';
}

// For a sequential archive, a reader who finished the opening installments
// should land on the first gap, even if they also read ahead.
export function archiveReadingReturn(entries, records) {
  const inProgress = cloudReadingReturn(entries.map(entry => entry.post), records);
  if (inProgress) return inProgress;
  const series = entries.filter(entry => !entry.intro && /^\/albums\/(?:s\d+|mk2)\//.test(entry.path));
  const first = series[0];
  if (!first || readingStatus(records[first.path]) !== 'finished') return null;
  const next = series.find(entry => readingStatus(records[entry.path]) !== 'finished');
  return {
    label: next ? 'Continue Reading' : 'Read again',
    to: readingTarget((next || first).post, null),
    fromStart: true,
  };
}

export function guestReadingReturn(pages, records) {
  const candidates = [];
  for (const [path, page] of albumPages(pages)) {
    const row = records[path];
    if (!row) continue;
    const date = Date.parse(page.frontmatter.date || page.frontmatter.release_date || '');
    if (row.resume_scene) candidates.push(candidate(page, row, 'Continue Reading', row.resumeTime || date));
    if (row.bookmark_scene) candidates.push(candidate(page, { bookmark_scene: row.bookmark_scene },
      'Return to Bookmark', row.bookmarkTime || date));
  }
  return candidates.sort((a, b) => b.score - a.score)[0] || null;
}

export function localReadingReturn(pages, storage) {
  try {
    return guestReadingReturn(pages, guestProgress(storage));
  } catch {
    return null;
  }
}
