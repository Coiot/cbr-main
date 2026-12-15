import { activeEditionId, isPublishedAlbum } from '../../../../shared/seasons.mjs';

export function releases(pages, editionId) {
  const prefix = '/albums/' + editionId + '/';
  return pages.filter(page => page?.path?.startsWith(prefix) && /^\/albums\/[^/]+\/[^/]+\/$/.test(page.path)
    && !page.frontmatter?.exclude && isPublishedAlbum(page.path)
    && Number.isFinite(Date.parse(page.frontmatter?.date || '')))
    .sort((a, b) => Date.parse(b.frontmatter.date) - Date.parse(a.frontmatter.date));
}

export function latestEpisode(pages) {
  return releases(pages, activeEditionId)[0] || null;
}
