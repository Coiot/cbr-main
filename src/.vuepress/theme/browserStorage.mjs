// Both the storage getter and individual operations can throw. Keep failed writes
// in this tab only, including removals of values still present in read-only storage.
function browserStorage(name) {
  const pending = new Map();

  function write(key, value) {
    if (typeof window === 'undefined') return;
    try {
      if (value === null) window[name].removeItem(key);
      else window[name].setItem(key, value);
      pending.delete(key);
    } catch {
      pending.set(key, value);
    }
  }

  return {
    getItem(key) {
      if (typeof window === 'undefined') return null;
      if (pending.has(key)) return pending.get(key);
      try { return window[name].getItem(key); } catch { return null; }
    },
    setItem(key, value) { write(key, String(value)); },
    removeItem(key) { write(key, null); },
    keys() {
      if (typeof window === 'undefined') return [];
      const keys = new Set();
      try {
        for (const key of Object.keys(window[name])) keys.add(key);
      } catch { /* Only in-memory values are available. */ }
      for (const [key, value] of pending) {
        if (value === null) keys.delete(key);
        else keys.add(key);
      }
      return [...keys];
    },
    matchesArea(area) {
      try { return Boolean(area) && area === window[name]; } catch { return false; }
    },
  };
}

export const safeLocalStorage = browserStorage('localStorage');
export const safeSessionStorage = browserStorage('sessionStorage');
