// Existing unscoped keys stay available for signed-out reading sessions.
export function readingStoragePrefix(prefix, userId) {
  return userId ? `cbr.reading:${userId}:${prefix}` : prefix;
}

// Only unscoped positions belong to a guest. Never use another account’s reading data.
export function guestProgress(storage) {
  const records = {};
  const keys = typeof storage?.keys === 'function' ? storage.keys() : Object.keys(storage || {});
  for (const key of keys) {
    const match = /^albums(Resume|Bookmark):(\/albums\/.+)$/.exec(key);
    if (!match) continue;
    const [, kind, path] = match;
    const scene = Number(storage.getItem(key));
    if (!Number.isSafeInteger(scene) || scene < 1) continue;
    const updated = Number(storage.getItem(`albums${kind}Updated:${path}`)) || 0;
    const record = records[path] ||= {};
    if (kind === 'Resume') {
      const completed = Number(storage.getItem('albumsCompletedCount:' + path));
      if (Number.isSafeInteger(completed) && completed > 0) record.completedCount = completed;
    }
    record[kind === 'Resume' ? 'resume_scene' : 'bookmark_scene'] = scene;
    record[kind === 'Resume' ? 'resumeTime' : 'bookmarkTime'] = updated;
  }
  return records;
}
