import { activeEditionId, openingEpisodePath } from '../../../../shared/seasons.mjs';
import { archiveEntry } from '../albums/archiveModel.mjs';
import { episodeHeading } from '../albums/readerModel.mjs';
import { readingStatus, readingTarget } from '../albums/library/readingLibrary.js';
import { cloudReadingReturn, guestReadingReturn } from '../albums/library/readingReturn.js';
import { readingStoragePrefix } from '../albums/library/readingStorage.js';
import { albumSeason } from '../nav/search/sceneSearch.mjs';
import { recentVisits } from '../nav/search/readingSearch.mjs';
import { releases } from './latestEpisode.js';
import { reachedEnd } from '../spoilers/previewModel.mjs';

export function homeFeed(pages) {
  const episodes = releases(pages, activeEditionId).map(post => archiveEntry(post, { id: activeEditionId }));
  const latest = episodes[0];
  const recent = episodes.slice(1, 5);
  const opening = episodes.find(entry => entry.path === openingEpisodePath) || episodes.at(-1);
  const intro = episodes.find(entry => entry.intro);
  const post = releases(pages, 'pr')[0];
  const ranking = post && archiveEntry(post, { id: 'pr' });
  const rankedEpisode = ranking?.number == null ? null : episodes.find(entry =>
    entry.season === ranking.season && entry.number === ranking.number);
  return {
    episodes, latest, recent, opening, intro, ranking, rankedEpisode,
    cover: intro?.post.frontmatter.image,
    visiblePaths: [latest, ...recent, ranking].filter(Boolean).map(entry => entry.path),
  };
}

// Keep the opening teaser short enough to leave room for the reading link on phones.
export function openingExcerpt(description) {
  const text = (description || '').trim();
  if (text.length <= 160) return text;
  const lead = text.slice(0, 159);
  const sentence = lead.match(/^.*[.!?](?=\s|$)/);
  return sentence ? sentence[0] : lead.replace(/\s+\S*$/, '') + '…';
}

export function homeCard(entry, records, hidden, fresh) {
  if (!entry) return null;
  const row = records[entry.path];
  const status = readingStatus(row);
  const target = row?.bookmarkTime > (row?.resumeTime || 0) ? { bookmark_scene: row.bookmark_scene } : row;
  const to = status === 'in_progress' ? readingTarget(entry.post, target) : entry.path;
  return {
    ...entry, status, to, scene: to.hash ? Number(to.hash.slice('#scene-'.length)) : null,
    hidden: hidden && status !== 'finished',
    isNew: fresh.includes(entry.path) && status === 'not_started',
  };
}

export function homeReading(pages, episodes, records, userId) {
  const resume = userId ? cloudReadingReturn(pages, records) : guestReadingReturn(pages, records);
  const post = resume && pages.find(page => page.path === resume.to.path);
  const scenes = post && (post.frontmatter.scene_count || post.frontmatter.scenes.length);
  const series = episodes.filter(entry => !entry.intro).reverse();
  const finished = entry => reachedEnd(records[entry.path], entry.scenes);
  const last = series.findLastIndex(finished);
  const hasStoryProgress = last >= 0 || episodes.some(entry => entry.intro && finished(entry));
  // A completed ranking can return the reader to the story, but cannot advance it.
  const atEnd = hasStoryProgress && resume?.label === 'Continue Reading'
    && albumSeason(post.path) === activeEditionId && records[post.path]?.resume_scene >= scenes;
  if (resume && !atEnd) {
    const { edition, label, title } = episodeHeading(post);
    return {
      label: resume.label, title, to: resume.to,
      detail: [edition, post.frontmatter.pr && 'Power Rankings', label].filter(Boolean).join(' · '),
      scene: Number(resume.to.hash.slice('#scene-'.length)),
      scenes,
    };
  }

  // Follow the archive's first unread gap when the reader started at the beginning.
  if (!hasStoryProgress) return null;
  const start = atEnd || !series.length || !finished(series[0]) ? last + 1 : 0;
  const unread = series.slice(start).filter(entry => !finished(entry));
  if (!unread.length) return { caughtUp: true };
  const next = unread[0];
  return {
    label: 'Up next', title: next.title, detail: next.label, to: next.path, remaining: unread.length,
  };
}

// The first visit establishes a baseline. Keep badges on subsequent visits until
// the album is opened, even when the reader has yet to save a scene.
export function newReleases(paths, records, userId, storage) {
  const key = readingStoragePrefix('cbr.home.releases.v1', userId);
  const saved = storage.getItem(key);
  let previous;
  try { previous = JSON.parse(saved); } catch { /* Discard corrupt local data. */ }
  const visited = recentVisits(storage, userId).map(path => path.split('#')[0]);
  const fresh = Array.isArray(previous?.paths) && Array.isArray(previous.fresh)
    ? paths.filter(path => (!previous.paths.includes(path) || previous.fresh.includes(path))
        && !visited.includes(path) && readingStatus(records[path]) === 'not_started')
    : [];
  const value = JSON.stringify({ paths, fresh });
  if (value !== saved) storage.setItem(key, value);
  return fresh;
}
