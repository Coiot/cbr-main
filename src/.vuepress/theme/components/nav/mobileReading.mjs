import { activeEditionId, isPublishedAlbum } from '../../../../shared/seasons.mjs';
import { sceneImage } from '../albums/albumImages.mjs';
import { readingStatus } from '../albums/library/readingLibrary.js';
import { shortDate } from '../albums/archiveModel.mjs';
import { episodeHeading } from '../albums/readerModel.mjs';
import { releases } from '../home/latestEpisode.js';

const sceneCount = page => Number(page.frontmatter.scene_count || page.frontmatter.scenes?.length);

function mostRecent(pages, records, bookmark) {
  let latest;
  for (const page of pages) {
    const row = records[page.path];
    const scene = bookmark ? row?.bookmark_scene : row?.resume_scene;
    if (!Number.isSafeInteger(scene) || scene < 1 || scene > sceneCount(page)) continue;
    if (!bookmark && (readingStatus(row) !== 'in_progress' || scene === sceneCount(page))) continue;
    const time = (bookmark ? row.bookmarkTime : row.resumeTime) || Date.parse(row.updated_at)
      || Date.parse(page.frontmatter.date) || 0;
    if (!latest || time > latest.time) latest = { page, scene, time };
  }
  return latest;
}

// A bookmark can point to a different scene in the album being read. Keep
// both shortcuts in that case, but never repeat the album as a latest release.
export function mobileReadingLinks(pages, records, warns, now = Date.now()) {
  const albums = pages.filter(page => page.path?.startsWith('/albums/') && isPublishedAlbum(page.path)
    && page.frontmatter && !page.frontmatter.exclude && sceneCount(page) > 0
    && !(Date.parse(page.frontmatter.date) > now));
  const links = [];
  function add(id, kicker, page, scene) {
    if (!page || links.some(link => link.to.path === page.path && (!scene || link.scene === scene))) return;
    const { edition, label, title } = episodeHeading(page);
    const hidden = warns(page.path);
    const total = sceneCount(page);
    const ranking = page.path.startsWith('/albums/pr/');
    const caption = [edition, label].filter(Boolean).join(' · ');
    const detail = scene ? `Scene ${scene} of ${total}` : shortDate(page.frontmatter.release_date);
    const useCaption = hidden || ranking || !title;
    links.push({
      id, kicker, scene, total, hidden,
      to: { path: page.path, hash: scene ? '#scene-' + scene : '' },
      title: useCaption ? caption || 'Album' : title,
      meta: [!useCaption && caption.replace(/^Season /, 'S').replace('Episode ', 'Ep. '),
        ranking && scene && 'Power Rankings', detail].filter(Boolean).join(' · '),
      image: hidden ? null : scene ? sceneImage(page.frontmatter.scenes, scene) : page.frontmatter.image,
      dataUrl: !hidden && scene ? page.frontmatter.scene_data_url : null,
    });
  }
  const resume = mostRecent(albums, records, false);
  const bookmark = mostRecent(albums, records, true);
  add('resume', 'Continue reading', resume?.page, resume?.scene);
  add('bookmark', 'Latest bookmark', bookmark?.page, bookmark?.scene);
  add('episode', 'Latest episode', releases(albums, activeEditionId)[0]);
  add('rankings', 'Latest power rankings', releases(albums, 'pr')[0]);
  return links;
}
