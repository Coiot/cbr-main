<template>
  <section id="album-bookmarks" class="bookmarks" role="dialog" aria-labelledby="bookmarks-heading">
    <div class="tools">
      <div class="heading">
        <ReaderIcon name="bookmark" class="panel-symbol" :size="25" />
        <h2 id="bookmarks-heading">Bookmarks</h2>
        <span class="count" v-if="items.length">{{ items.length }}</span>
        <button ref="close" type="button" class="close" aria-label="Close bookmarks" @click="$emit('close', $event)">
          <ReaderIcon name="close" :size="20" />
        </button>
      </div>
      <div v-if="showSearch" class="search">
        <ReaderIcon name="search" :size="17" />
        <input ref="search" v-model="query" type="search" aria-label="Search bookmarks"
          placeholder="Search season, episode or scene" @keydown.esc="clearOnEscape" />
        <button v-if="query" type="button" aria-label="Clear search" @click="clearSearch"><ReaderIcon name="close" /></button>
      </div>
      <div v-if="items.length > 1" class="sort" role="group" aria-label="Sort bookmarks">
        <button type="button" :aria-pressed="sort === 'recent'" @click="sort = 'recent'">
          <ReaderIcon name="clock" :size="15" /> Recently saved
        </button>
        <button type="button" :aria-pressed="sort === 'season'" @click="sort = 'season'">
          <ReaderIcon name="list" :size="15" /> Season &amp; episode
        </button>
      </div>
    </div>
    <div ref="results" class="results">
      <ul v-if="visible.length">
        <li v-for="item in visible" :key="item.path" :class="{ current: $route.path === item.path }">
          <router-link class="entry" :to="{ path:item.path, hash:'#scene-' + item.scene }"
            :aria-current="$route.path === item.path ? 'page' : null" @click="$emit('open', item, $event)">
            <SpoilerBadge v-if="$spoilers.warns(item.path)" placement="thumbnail" />
            <BookmarkPreview v-else :key="item.scene" :item="item" />
            <span class="copy">
              <span class="episode">{{ item.caption }}</span>
              <strong v-if="$spoilers.warns(item.path)">Title hidden</strong>
              <strong v-else :title="item.title">{{ item.title }}</strong>
              <span class="scene"><ReaderIcon name="next" :size="15" /> Scene {{ item.scene }} of {{ item.total }}</span>
            </span>
          </router-link>
          <button type="button" class="remove" title="Remove bookmark"
            :aria-label="`Remove bookmark for ${item.caption}, ${$spoilers.warns(item.path) ? 'Scene ' + item.scene : item.title}`" :aria-disabled="busy"
            @click="changeItem(item, false)">
            <svg width="16" height="16" viewBox="0 0 640 640" fill="currentColor" aria-hidden="true">
              <path d="M232.7 69.9L224 96L128 96C110.3 96 96 110.3 96 128C96 145.7 110.3 160 128 160L512 160C529.7 160 544 145.7 544 128C544 110.3 529.7 96 512 96L416 96L407.3 69.9C402.9 56.8 390.7 48 376.9 48L263.1 48C249.3 48 237.1 56.8 232.7 69.9zM512 208L128 208L149.1 531.1C150.7 556.4 171.7 576 197 576L443 576C468.3 576 489.3 556.4 490.9 531.1L512 208z" />
            </svg>
          </button>
        </li>
      </ul>
      <p v-else-if="loading" class="empty" role="status">Loading bookmarks…</p>
      <div v-else-if="query" class="empty" role="status">
        <strong>No matching bookmarks</strong>
        <button type="button" @click="clearSearch">Clear search</button>
      </div>
      <div v-else class="empty">
        <img src="../../assets/navigator.png" width="599" height="562" alt="" />
        <strong>Save your place</strong>
        <p>Select the bookmark icon on a scene to find it here later.</p>
        <p class="hint">Press <kbd>B</kbd> while reading to bookmark the current scene.</p>
      </div>
    </div>
    <div v-if="notice" class="notice">
      <span role="status">{{ notice }}</span>
      <button v-if="removed" ref="undo" type="button" :aria-disabled="busy" @click="changeItem(removed, true)">Undo</button>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import BookmarkPreview from './BookmarkPreview.vue';
import { SEARCH_THRESHOLD, visibleBookmarks } from './bookmarkModel.mjs';

const props = defineProps({ items: Array, change: Function, busy: Boolean, loading: Boolean });
defineEmits(['open', 'close']);
const sort = ref('recent'), query = ref(''), notice = ref(''), removed = ref(null);
const search = ref(), results = ref(), close = ref(), undo = ref();
// Keep the search field mounted when removing a result takes the list below the threshold.
const showSearch = ref(false);
watch(() => props.items.length, count => {
  if (count >= SEARCH_THRESHOLD) showSearch.value = true;
}, { immediate: true });
const visible = computed(() => visibleBookmarks(props.items, sort.value, query.value));
onMounted(() => close.value.focus({ preventScroll: true }));
watch([sort, query], () => { results.value.scrollTop = 0; });
function clearSearch() {
  query.value = '';
  (search.value || close.value).focus();
}
function clearOnEscape(event) {
  if (!query.value) return;
  event.stopPropagation();
  event.preventDefault();
  clearSearch();
}
async function changeItem(item, restore) {
  if (props.busy) return;
  try {
    const changed = await props.change(item, restore);
    if (!changed) {
      notice.value = 'This bookmark changed elsewhere.';
      removed.value = null;
    } else {
      notice.value = restore ? 'Bookmark restored' : 'Bookmark removed';
      removed.value = restore ? null : item;
    }
    await nextTick();
    if (restore && changed && results.value) {
      const index = visible.value.findIndex(entry => entry.path === item.path);
      const link = results.value.querySelectorAll('.entry')[index];
      if (link) { link.focus({ preventScroll: true }); link.scrollIntoView({ block: 'nearest' }); return; }
    }
    (undo.value || close.value)?.focus({ preventScroll: true });
  } catch {
    notice.value = restore ? 'Couldn’t restore this bookmark. Try again.' : 'Couldn’t remove this bookmark. Try again.';
  }
}
</script>

<style scoped>
.bookmarks {
  --muted: color-mix(in srgb, var(--panel-text-color) 74%, var(--panel-bg-color));
  position: absolute;
  z-index: 20;
  inset-block-start: calc(100% + .8rem);
  inset-inline-end: 0;
  display: flex;
  flex-direction: column;
  width: 28rem;
  max-height: min(37rem, calc(100dvh - var(--navbar-height) - 1.5rem));
  overflow: hidden;
  box-sizing: border-box;
  border: 1px solid #a88950;
  border-radius: .95rem;
  background: var(--panel-bg-color);
  box-shadow: 0 10px 32px #0004;
  color: var(--panel-text-color);
  text-align: start;
  text-shadow: none;
  font-weight: 400;
  line-height: 1.35;
  white-space: normal;
  overflow-wrap: anywhere;
}
.bookmarks :is(input,button) { font: inherit; background: transparent; border: 0; color: inherit; padding: 0; }
.bookmarks button { display: inline-flex; align-items: center; justify-content: center; gap: .4rem; font-weight: 700; cursor: pointer; border-radius: .55rem; }
.bookmarks button[aria-disabled=true] { cursor: wait; opacity: .5; }
.bookmarks :is(button,a):focus-visible { outline: 2px solid var(--field-label-color); outline-offset: -2px; }
.tools { --pad: 1rem; display: grid; gap: .7rem; padding: 0 var(--pad) .75rem; }
.heading {
  position: relative;
  margin-inline: calc(-1 * var(--pad));
  padding: .65rem var(--pad);
  color: #fff7e8;
  background: linear-gradient(110deg, #30213d, #533344 65%, #74414a);
}
.heading, .notice, .search, .bookmarks .scene { display: flex; align-items: center; gap: .55rem; }
.heading h2 { margin: 0; font-size: 1.38rem; font-weight: 800; color: inherit; }
.heading .count { border-radius: 2rem; color: #ffda93; background: #25162699; font-weight: 700; font-size: .85rem; padding: .1rem .5rem; }
.bookmarks .close { margin-left: auto; color: #ffe1a5; border: 1px solid #ffda9388; width: 44px; height: 44px; border-radius: 50%; background: #25162699; }
.bookmarks .close svg, .scene svg, .search svg { stroke-width: 2.4; }
.bookmarks .close:focus-visible { outline-color: #fff; }
.bookmarks .close:hover { background: #ffda93; color: #251626; }
.search button:hover { color: var(--field-label-color); border-color: currentColor; }
.search, .sort { border: 1px solid var(--panel-border-color); background: var(--panel-bg-soft-color); border-radius: .68rem; }
.search { padding-inline: .7rem .25rem; color: var(--muted); }
.search:focus-within { border-color: var(--field-label-color); }
.search input { font-size: 16px; width: 100%; min-width: 0; height: 40px; outline: none; color: var(--panel-text-color); }
.search input::placeholder { color: var(--muted); }
.search input::-webkit-search-cancel-button { display: none; }
.search button { flex: 0 0 34px; height: 34px; }
.sort { display: grid; grid-template-columns: 1fr 1fr; padding: 3px; gap: 3px; }
.sort button { min-height: 40px; font-size: .88rem; }
.sort button[aria-pressed=true] { background: var(--accent-color); color: #191919; }
.sort button[aria-pressed=false]:hover { color: var(--field-label-color); }
.results { min-height: 0; overflow-y: auto; scrollbar-width: thin; overscroll-behavior: contain; padding: 0 1rem .95rem; }
.results ul { margin: 0; padding: 0; list-style: none; display: grid; gap: .55rem; }
.results li { background: var(--panel-bg-soft-color); display: flex; align-items: center; border: 1px solid var(--panel-border-color); border-radius: .75rem; overflow: hidden; }
.results .current { background: color-mix(in srgb,var(--accent-color) 7%,transparent); border-color: color-mix(in srgb,var(--accent-color) 55%,var(--panel-border-color)); }
.results li:has(.entry:hover) { border-color: var(--field-label-color); background: color-mix(in srgb,var(--accent-color) 10%,transparent); }
.bookmarks .entry {
  flex: 1; min-width: 0; display: grid; align-items: center; grid-template-columns: 5.75rem minmax(0,1fr);
  gap: .85rem; padding: .8rem; border-radius: .7rem 0 0 .7rem; text-decoration: none; color: inherit;
}
.bookmarks .copy { display: grid; gap: .22rem; }
.episode { color: var(--field-label-color); font-size: .73rem; text-transform: uppercase; letter-spacing: .055em; font-weight: 800; }
.copy strong { color: var(--panel-text-color); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; font-size: 1.04rem; font-weight: 700; line-height: 1.24; }
.bookmarks .scene { gap: .28rem; color: var(--muted); font-size: .85rem; font-variant-numeric: tabular-nums; }
.bookmarks .scene svg { color: var(--field-label-color); }
.bookmarks .remove {
  flex: 0 0 max(44px, 3rem);
  min-height: 44px;
  align-self: stretch;
  box-sizing: border-box;
  border-inline-start: 1px solid color-mix(in srgb, var(--panel-border-color), var(--panel-text-color) 10%);
  border-radius: 0;
  background: var(--panel-bg-color);
  color: var(--muted);
}
.bookmarks .remove:hover { background: color-mix(in srgb, #d95555 14%,transparent); color: color-mix(in srgb, #d95555 75%,var(--panel-text-color)); }
.notice { justify-content: space-between; min-height: 44px; border-top: 1px solid var(--panel-border-color); padding: .3rem 1rem; background: var(--panel-bg-soft-color); }
.notice button, .empty button { min-height: 40px; color: var(--field-label-color); padding-inline: .5rem; }
.empty { margin: 0; padding: 1.3rem .5rem; text-align: center; display: grid; justify-items: center; gap: .5rem; color: var(--muted); }
.empty strong { color: var(--panel-text-color); font-size: 1.12rem; }
.empty img { display: block; width: min(7.75rem, 21dvh); height: auto; margin-bottom: .25rem; }
.empty p { margin: 0; max-width: 31ch; line-height: 1.45; }
.empty .hint { font-size: .85rem; margin-top: .3rem; }
.hint kbd { border: 1px solid var(--panel-border-color); background: var(--panel-bg-soft-color); padding: .06rem .3rem; border-radius: .25rem; font: inherit; font-weight: 700; }
@media (max-width: 799px) {
  .bookmarks { max-height: calc(100dvh - var(--navbar-height) - 1.2rem); position: fixed; inset-block-start: calc(var(--navbar-height) + .4rem); inset-inline: .65rem; width: auto; max-width: 28rem; margin-left: auto; }
  .tools { --pad: .8rem; padding-bottom: .65rem; gap: .6rem; }
  .results { padding-inline: .8rem; }
  .bookmarks .entry { grid-template-columns: 4.4rem minmax(0,1fr); padding: .7rem .6rem; gap: .65rem; }
  .copy strong { font-size: 1rem; }
}
@media (max-width: 390px) {
  .sort button { font-size: .8rem; }
  .sort svg { display: none; }
  .bookmarks .entry { grid-template-columns: 3.6rem minmax(0,1fr); gap: .5rem; }
  .episode { font-size: .68rem; }
}
@media (max-height: 420px) {
  .empty img { display: none; }
  .tools { gap: .35rem; padding-bottom: .35rem; }
  .bookmarks { overflow-y: auto; }
  .results { min-height: 6.5rem; }
}
</style>
