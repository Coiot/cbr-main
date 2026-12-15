import { computed, reactive, ref, shallowRef } from 'vue';
import { safeLocalStorage } from '../../browserStorage.mjs';
import { readingLibrary } from '../albums/library/readingLibrary.js';
import { furthestEpisode } from '../albums/library/readingReturn.js';
import { guestProgress } from '../albums/library/readingStorage.js';
import { readSpoilerChoice, spoilerKey } from './preferences.mjs';
import { availablePreviews, previewIndex, spoilerDestination } from './previewModel.mjs';

const guestEvents = ['albums-bookmark-updated', 'albums-bookmarks-cache-updated', 'albums-reading-progress-updated'];

export function createSpoilers(pages, library = readingLibrary.state, storage = safeLocalStorage) {
  const choice = ref(null);
  const ready = ref(false);
  const guest = shallowRef({});
  const records = computed(() => !ready.value || !library.authReady ? {}
    : library.userId ? library.records : guest.value);
  const index = computed(() => previewIndex(pages));
  const visible = computed(() => availablePreviews(index.value, records.value));
  function refreshGuest() { guest.value = guestProgress(storage); }
  function refresh() {
    choice.value = readSpoilerChoice(storage);
    refreshGuest();
  }
  function start() {
    refresh();
    ready.value = true;
    window.addEventListener('storage', refresh);
    for (const event of guestEvents) window.addEventListener(event, refreshGuest);
    return () => {
      window.removeEventListener('storage', refresh);
      for (const event of guestEvents) window.removeEventListener(event, refreshGuest);
    };
  }
  return reactive({
    choice, ready, records, start,
    progressReady: computed(() => ready.value && library.authReady && (!library.userId || library.loaded || !!library.error)),
    reached: computed(() => Object.fromEntries(Array.from(index.value.seasons,
      ([season, series]) => [season, furthestEpisode(series.episodes, records.value)]))),
    hidden: computed(() => choice.value === true),
    setHidden(value) {
      choice.value = Boolean(value);
      storage.setItem(spoilerKey, String(choice.value));
    },
    warns(to) {
      return choice.value === true && (!to || spoilerDestination(to, visible.value));
    },
  });
}
