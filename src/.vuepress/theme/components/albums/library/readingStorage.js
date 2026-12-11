// Existing unscoped keys stay available for signed-out reading sessions.
export function readingStoragePrefix(prefix, userId) {
  return userId ? `cbr.reading:${userId}:${prefix}` : prefix;
}
