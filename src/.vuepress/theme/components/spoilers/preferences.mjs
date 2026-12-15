export const spoilerKey = 'cbr.hideSpoilers.v1';
const keys = [spoilerKey, 'cbr.home.hideSpoilers', 'cbr.search.hideSpoilers.v1'];

export function readSpoilerChoice(storage) {
  for (const key of keys) {
    const value = storage.getItem(key);
    if (value === 'true' || value === 'false') return value === 'true';
  }
  return null;
}

// Run before the stylesheet so saved protection also covers static HTML.
// Use the same priority as the client when older page preferences disagree.
export const spoilerHeadScript = `try {
  for (const key of ${JSON.stringify(keys)}) {
    const value = window.localStorage.getItem(key);
    if (value === "true") document.documentElement.setAttribute("data-hide-spoilers", "");
    if (value === "true" || value === "false") break;
  }
} catch {}`;
