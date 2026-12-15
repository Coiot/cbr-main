// The local VuePress server serves the original CDN assets. Only the hosted
// site has Netlify's image transform route.
export function thumbnailUrl(source, production = import.meta.env?.PROD) {
  if (!production || !/^https:\/\/cdn\.civbattleroyale\.tv\/.+\.(png|jpe?g|webp)(?:\?.*)?$/i.test(source)) return source;
  return '/.netlify/images?url=' + encodeURIComponent(source) + '&w=600&q=78';
}

export function narrationPreview(text) {
  const plain = String(text || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ')
    .replace(/&(?:apos|#39|rsquo);/gi, '’').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ').trim();
  if (plain.length <= 200) return plain;
  return plain.slice(0, 198).replace(/\s+\S*$/, '') + '…';
}

// Don't reveal the map or final standings of an episode until the reader has
// finished every part of that episode.
export function completeThrough(episodes, limits) {
  let max = null;
  const partial = new Set();
  for (const episode of episodes) {
    if (limits && (!limits[episode.path] || limits[episode.path] < episode.scene_count)) partial.add(episode.number);
  }
  for (const episode of episodes) {
    if (!partial.has(episode.number) && (max === null || episode.number > max)) max = episode.number;
  }
  return max;
}

export function idsForCivilization(profile) {
  const ids = new Set(profile.rankings || []);
  for (const { path, scenes } of profile.appearances) {
    for (const scene of scenes) ids.add(path + '#scene-' + scene);
  }
  return ids;
}
