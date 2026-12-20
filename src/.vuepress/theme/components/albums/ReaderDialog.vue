<template>
  <dialog ref="panel" class="reader-dialog" :class="mode" aria-labelledby="reader-dialog-title"
    @click.self="close" @cancel.prevent="close" @keydown.stop>
    <div class="contents">
      <header>
        <span v-if="mode !== 'jump'" class="insignia" aria-hidden="true">
          <ReaderIcon :name="mode === 'keys' ? 'keyboard' : 'settings'" :size="22" />
        </span>
        <h2 id="reader-dialog-title">{{ titles[mode] }}</h2>
        <button type="button" class="close" aria-label="Close" @click="close"><ReaderIcon name="close" /></button>
      </header>
      <template v-if="mode === 'jump'">
        <label class="search">
          <ReaderIcon name="search" />
          <input ref="search" v-model="query" autofocus type="search" placeholder="Scene number, title or narration" aria-label="Search scenes" aria-controls="scene-results"
            @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" @keydown.enter.prevent="jump(results[cursor]?.number)" />
        </label>
        <div class="shortcuts">
          <button type="button" @click="jump(1)"><ReaderIcon name="first" :size="15" />Start</button>
          <button type="button" v-if="bookmark" @click="jump(bookmark)"><ReaderIcon name="bookmark" filled :size="15" />Bookmark · {{ bookmark }}</button>
          <button type="button" @click="jump(entries.length)">End<ReaderIcon name="last" :size="15" /></button>
        </div>
        <div class="summary">
          <span role="status">{{ results.length }} {{ query ? (results.length === 1 ? 'match' : 'matches') : (results.length === 1 ? 'scene' : 'scenes') }}</span>
          <small v-if="limited"><SpoilerBadge concealed placement="inline" label="Spoilers hidden" /> Through Scene {{ through }}</small>
        </div>
        <span class="current-match" role="status" v-if="results.length">
          Scene {{ results[cursor]?.number }} {{ results[cursor]?.title }}
        </span>
        <div id="scene-results" ref="list" class="results" role="group" aria-label="Scenes"
          @keydown.down.prevent="move(1, true)" @keydown.up.prevent="move(-1, true)">
          <button type="button" v-for="(item, index) of results" :key="item.number"
            :class="{ selected: cursor === index, concealed: item.hidden }" :aria-current="current === item.number ? 'step' : null"
            :tabindex="cursor === index ? 0 : -1" aria-keyshortcuts="ArrowUp ArrowDown"
            @click="jump(item.number)" @focus="cursor = index">
            <span class="placeholder" v-if="item.hidden || !item.image">
              <SpoilerBadge v-if="item.hidden" concealed placement="thumbnail" label="Unread scene" />
              <ReaderIcon v-else name="layers" />
            </span>
            <img v-else :src="$assetUrl(item.image)" alt="" loading="lazy" decoding="async" />
            <span class="match">
              <span class="eyebrow">Scene {{ item.number }}
                <ReaderIcon v-if="bookmark === item.number" name="bookmark" filled :size="13" />
                <span v-if="current === item.number"> · Current</span>
              </span>
              <strong v-if="item.title"><template v-for="(part,i) in searchHighlights(item.title,query)" :key="i"><mark v-if="part.match">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></strong>
              <small v-if="item.excerpt" class="excerpt"><template v-for="(part,i) in searchHighlights(item.excerpt,query)" :key="i"><mark v-if="part.match">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></small>
            </span>
            <ReaderIcon name="right" :size="16" />
          </button>
          <p v-if="!results.length">Try another word or a scene number from 1 to {{ entries.length }}.</p>
        </div>
        <footer>
          <span class="hint"><kbd>↑</kbd> <kbd>↓</kbd> Select &nbsp; <kbd>Enter</kbd> Go</span>
          <label v-if="through < entries.length" class="toggle">Include unread scenes<input type="checkbox" role="switch" v-model="includeUnread" /></label>
        </footer>
      </template>
      <template v-else-if="mode === 'settings'">
        <div class="setting"><strong>Text size</strong>
          <div class="segments">
            <button type="button" aria-label="Decrease text size" :disabled="size <= 14" @click="change('size',size - 1)"><ReaderIcon name="minus" /></button>
            <output>{{ size }} px</output>
            <button type="button" aria-label="Increase text size" :disabled="size >= 28" @click="change('size',size + 1)"><ReaderIcon name="plus" /></button>
          </div>
        </div>
        <div class="width" v-if="!fullscreen"><strong>Narration width</strong>
          <div class="segments" role="group" aria-label="Narration width">
            <button v-for="name in ['Narrow','Standard','Wide']" :key="name" type="button"
              :aria-pressed="name === prefs.width" @click="change('width',name)">{{ name }}</button>
          </div>
        </div>
        <label v-if="!fullscreen" class="setting toggle">
          <span><strong>Sticky controls and progress</strong><small>Keep the toolbar at the top while you read</small></span>
          <input type="checkbox" role="switch" :checked="prefs.sticky" @change="change('sticky', $event.target.checked)" />
        </label>
        <label class="setting toggle">
          <span><strong>Show slide thumbnails</strong><small>Show the preview strip in Slides and fullscreen</small></span>
          <input type="checkbox" role="switch" :checked="prefs.showThumbnails" @change="change('showThumbnails', $event.target.checked)" />
        </label>
        <label class="setting toggle">
          <span><strong>Hide spoilers</strong><small>Limit previews across CBR and hide unread scenes</small></span>
          <input type="checkbox" role="switch" :checked="prefs.spoilers" @change="change('spoilers', $event.target.checked)" />
        </label>
        <button type="button" class="help" @click="mode='keys'"><ReaderIcon name="keyboard" /> Keyboard shortcuts <ReaderIcon name="right" /></button>
      </template>
      <template v-else>
        <div class="setting" v-for="[label, ...keys] in shortcuts" :key="label">
          <span>{{ label }}</span><span><kbd v-for="key of keys" :key="key">{{ key }}</kbd></span>
        </div>
        <button type="button" class="help" @click="mode='settings'"><ReaderIcon name="back" /> Reading settings</button>
      </template>
    </div>
  </dialog>
</template>
<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { searchHighlights } from '../nav/search/sceneSearch.mjs';
import { sceneResults } from './readerModel.mjs';
import ReaderIcon from './ReaderIcon.vue';
const props = defineProps({
  initial: String, entries: Array, current: Number, through: Number, bookmark: Number,
  prefs: Object, fullscreen: Boolean,
});
const emit = defineEmits(['close','go','change']);
const panel = ref(), list = ref(), search = ref();
const mode = ref(props.initial);
function fitJumpPanel() {
  // A mobile keyboard can shrink the visual viewport without changing dvh.
  const viewport = window.visualViewport;
  if (!list.value) return;
  const height = viewport?.scale === 1 ? viewport.height : window.innerHeight;
  const bottom = viewport?.scale === 1 ? Math.max(0, window.innerHeight - height - viewport.offsetTop) : 0;
  panel.value.style.setProperty('--jump-height', `${Math.floor(height * .94)}px`);
  panel.value.style.bottom = `${bottom}px`;
  panel.value.classList.toggle('short', height <= 520);
  reveal();
}
const titles = { jump: 'Jump to Scene', settings: 'Reading settings', keys: 'Keyboard shortcuts' };
const shortcuts = [
  ['Previous scene','←','K'], ['Next scene','→','J'], ['Jump to scene','G'],
  ['First or last scene','Home','End'], ['Resume reading','R'], ['Toggle bookmark','B'],
  ['Copy scene link','C'], ['Switch between Scroll and Slides','T'], ['Fullscreen','F'], ['Close panel','Esc'],
];
const mobile = ref(false);
const size = computed(() => props.prefs.size || (mobile.value ? 16 : 18));
const query = ref(''), cursor = ref(props.current - 1);
const includeUnread = ref(!props.prefs.spoilers);
const limited = computed(() => !includeUnread.value && props.through < props.entries.length);
const results = computed(() => sceneResults(props.entries, query.value, limited.value ? props.through : props.entries.length));
function change(key, value) { emit('change', { ...props.prefs, [key]: value }); }
function reveal() {
  // Scroll inside the list only. Moving the whole sheet hides its controls.
  const listEl = list.value;
  const row = listEl?.children[cursor.value];
  if (!row) return;
  const bounds = listEl.getBoundingClientRect();
  const item = row.getBoundingClientRect();
  if (item.top < bounds.top || item.height >= bounds.height) listEl.scrollTop += item.top - bounds.top;
  else if (item.bottom > bounds.bottom) listEl.scrollTop += item.bottom - bounds.bottom;
}
function move(delta, focusRow = false) {
  cursor.value = Math.max(0, Math.min(results.value.length - 1, cursor.value + delta));
  if (focusRow) list.value.children[cursor.value]?.focus({ preventScroll: true });
  reveal();
}
watch(mode, () => nextTick(() => {
  panel.value.scrollTop = 0;
  panel.value.querySelector('.close')?.focus({ preventScroll: true });
}));
watch(() => props.prefs.spoilers, hide => { includeUnread.value = !hide; });
watch([query, includeUnread], () => {
  cursor.value = query.value ? 0 : props.current - 1;
  nextTick(reveal);
});
function close() { panel.value?.close(); emit('close'); }
function jump(number) {
  if (!number) return;
  close();
  emit('go', number);
}
onMounted(() => {
  mobile.value = window.matchMedia('(max-width:700px)').matches;
  panel.value.showModal();
  search.value?.focus({ preventScroll: true });
  if (list.value) {
    fitJumpPanel();
    window.visualViewport?.addEventListener('resize', fitJumpPanel);
    window.visualViewport?.addEventListener('scroll', fitJumpPanel);
  }
});
onBeforeUnmount(() => {
  window.visualViewport?.removeEventListener('resize', fitJumpPanel);
  window.visualViewport?.removeEventListener('scroll', fitJumpPanel);
  panel.value?.close();
});
</script>

<style scoped>
:global(html:has(dialog.reader-dialog[open])) { overflow: hidden; }
.reader-dialog {
  color: var(--panel-text-color);
  background: var(--panel-bg-color);
  width: min(38rem, calc(100vw - 2rem));
  max-width: 100vw;
  max-height: 94dvh;
  box-sizing: border-box;
  border: 1px solid #a88950;
  border-radius: 1rem;
  padding: 0;
  box-shadow: 0 16px 64px #0008;
  overscroll-behavior: contain;
  text-shadow: none;
  font: inherit;
  line-height: 1.35;
}
dialog::backdrop { background: #0008; backdrop-filter: blur(2px); }
.contents { --gutter: 1.25rem; padding-inline: var(--gutter); }
.jump .contents { display: flex; flex-direction: column; box-sizing: border-box; max-height: calc(var(--jump-height, 94dvh) - 4px); }
.jump .contents > :not(.results) { flex-shrink: 0; }
.current-match { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.setting strong, .width strong { color: var(--field-label-color); }
header, .search, .shortcuts, .summary, footer, .setting, .toggle, .segments, button { display: flex; align-items: center; gap: .55rem; }
header, .summary, footer, .setting, .toggle { justify-content: space-between; }
header {
  margin-inline: calc(-1 * var(--gutter));
  padding: .88rem var(--gutter);
  color: #fff7e8;
  background:
    linear-gradient(110deg, #132730 5%, #193a44ec 58%, #23506126),
    repeating-linear-gradient(55deg, transparent 0 25px, #eec78026 25px 27px),
    repeating-linear-gradient(-55deg, transparent 0 25px, #eec78026 25px 27px), #204857;
}
.insignia {
  flex: none;
  display: grid;
  place-items: center;
  width: 2.3rem;
  aspect-ratio: 1;
  color: #172c36;
  background: linear-gradient(120deg,#ffe3a3,#e9b359);
  clip-path: polygon(24% 0,76% 0,76% 10%,90% 10%,90% 24%,100% 24%,100% 76%,90% 76%,90% 90%,76% 90%,76% 100%,24% 100%,24% 90%,10% 90%,10% 76%,0 76%,0 24%,10% 24%,10% 10%,24% 10%);
}
.insignia svg, .search svg, .shortcuts svg, .close svg { stroke-width: 2.4; }
h2 { flex: 1; color: inherit; margin: 0; font-size: 1.5rem; line-height: 1.15; }
button {
  background: transparent; color: inherit; font: inherit; font-size: .93rem; cursor: pointer;
  border: 1px solid var(--panel-border-color); border-radius: .6rem; justify-content: center; min-height: 38px; padding: .3rem .8rem;
}
button:focus-visible, .toggle input:focus-visible { outline: 2px solid var(--field-label-color); outline-offset: 1px; }
button:hover:enabled, button.selected { border-color: var(--field-label-color); background: color-mix(in srgb, var(--accent-color) 8%, transparent); }
.close { border-radius: 50%; width: 44px; min-height: 44px; padding: 0; color: #ffda93; background: #0b19278c; border-color: #ffda9388; }
.close:hover:enabled { background: #ffda93; color: #141f2d; }
.close:focus-visible { outline-color: white; }
.search { margin-block: 1rem .75rem; padding-inline: .8rem; border: 1px solid var(--panel-border-color); border-radius: .65rem; background: var(--panel-bg-soft-color); }
.search:focus-within { border-color: var(--field-label-color); box-shadow: 0 0 0 1px var(--field-label-color); }
.search svg { flex: none; color: var(--field-label-color); }
:global(html[data-theme="light"] .reader-dialog .search input) { color-scheme: light; }
.search input::placeholder { color: color-mix(in srgb, var(--panel-text-color) 70%, transparent); }
.search input { background: transparent; color: inherit; font: inherit; width: 100%; min-width: 0; font-size: 16px; padding: 0; height: 48px; border: 0; outline: 0 !important; }
.shortcuts { flex-wrap: wrap; }
.shortcuts button { font-weight: bold; min-height: 40px; background: var(--panel-bg-soft-color); }
.shortcuts svg, .eyebrow, .help { color: var(--field-label-color); }
.summary { margin-block: .9rem .5rem; font-size: .96rem; flex-wrap: wrap; }
.summary > span { font-weight: 700; }
.summary small { display: flex; align-items: center; gap: .45rem; }
small, .hint, .results p { font-size: .86rem; color: color-mix(in srgb,var(--panel-text-color) 74%, transparent); }
.results { min-height: 4rem; max-height: min(43dvh, 26rem); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; padding: .2rem; }
.results button { width: 100%; display: grid; grid-template-columns: 6.25rem minmax(0,1fr) 1rem; text-align: left; padding: .7rem; gap: .9rem; border-color: transparent; }
.results button.selected { background: color-mix(in srgb, var(--accent-color) 10%, var(--panel-bg-color)); border-color: var(--field-label-color); }
.results button > svg { color: var(--field-label-color); stroke-width: 2.4; }
.results button.concealed { padding-block: .3rem; }
.results button.concealed:not(.selected) .eyebrow { color: var(--panel-text-color); }
.results button:not(.concealed) + button:not(.concealed) { margin-top: .22rem; }
.results img, .placeholder { display: block; width: 100%; aspect-ratio: 16/9; border-radius: .35rem; object-fit: cover; }
.placeholder { display: grid; place-items: center; background: var(--panel-bg-soft-color); color: var(--panel-muted-color); }
.concealed .placeholder { --preview-eye-size: 18px; aspect-ratio: auto; min-height: 2.2rem; }
.match { overflow-wrap: anywhere; }
.eyebrow { font-size: .72rem; font-weight: 800; text-transform: uppercase; letter-spacing: .1em; }
.match strong, small { display: block; }
.match strong { color: inherit; margin-block: .12rem; font-size: 1rem; }
mark { background: color-mix(in srgb,var(--accent-color) 25%, transparent); color: inherit; }
footer { padding-block: .7rem; border-top: 1px solid var(--panel-border-color); margin-top: .45rem; font-size: .88rem; }
kbd { display: inline-block; padding: .14rem .45rem; font: inherit; font-size: .83rem; margin-inline-start: .2rem; border: 1px solid var(--panel-border-color); border-radius: .35rem; background: var(--panel-bg-soft-color); }
.reader-dialog.settings, .reader-dialog.keys { width: min(25rem, calc(100vw - 2rem)); max-height: 89dvh; }
@media (min-width: 701px) {
  .reader-dialog.settings { margin-right: max(1rem,(100vw - var(--content-width)) / 2); margin-top: min(6rem, 9vh); }
}
.setting { padding-block: .95rem; }
.keys .setting { padding-block: .72rem; }
.keys .setting span:last-child { flex: none; color: var(--field-label-color); font-weight: 700; }
.settings .setting strong, .settings .width strong { color: var(--panel-text-color); }
.settings output { color: var(--field-label-color); font-weight: bold; }
.setting + .setting, .width + .setting, .help { border-top: 1px solid var(--panel-border-color); }
.setting small { margin-top: .25rem; max-width: 30ch; }
.segments { gap: 2px; padding: 3px; background: var(--panel-bg-soft-color); border: 1px solid var(--panel-border-color); border-radius: .65rem; }
.segments button { min-width: 36px; flex: 1; border: 0; padding: 0 .3rem; min-height: 35px; }
.segments button:disabled { opacity: .4; cursor: default; }
.segments button[aria-pressed=true] { background: var(--accent-color); color: #151515; font-weight: 700; }
output { min-width: 48px; text-align: center; font-size: .9rem; }
.width { padding-bottom: 1rem; }
.width .segments { margin-top: .5rem; }
.toggle, .toggle input { cursor: pointer; }
.toggle input { appearance: none; flex: none; width: 43px; height: 25px; margin: 0; border: 1px solid var(--panel-border-color); border-radius: 99px; background: #606060; }
.toggle input::before { content: ""; display: block; border-radius: 50%; width: 17px; height: 17px; background: #fff; margin: 3px; }
.toggle input:checked { background: var(--accent-color); }
.toggle input:checked::before { background: #161616; transform: translateX(18px); }
.help { width: 100%; padding: .4rem .75rem; min-height: 46px; justify-content: start; font-weight: 700; background: var(--panel-bg-soft-color); margin-block: .25rem 1rem; }
.help svg:last-child { margin-inline-start: auto; }
@media (max-width: 700px) {
  .reader-dialog, .reader-dialog.settings, .reader-dialog.keys { margin: auto 0 0; width: 100%; border-radius: 1rem 1rem 0 0; }
  .contents { --gutter: 1rem; padding-bottom: env(safe-area-inset-bottom); }
  header { padding-block: .7rem; }
  h2 { font-size: clamp(1.19rem, 6vw, 1.45rem); }
  .close { min-width: 44px; min-height: 44px; }
  .segments button { min-width: 44px; min-height: 40px; }
  .hint { display: none; }
  footer .toggle { width: 100%; }
  .shortcuts { gap: .35rem; }
  .shortcuts button { font-size: .82rem; padding: .26rem .45rem; gap: .2rem; }
  .results button { grid-template-columns: 4rem minmax(0,1fr) 1rem; gap: .65rem; padding-inline: .25rem; }
}
.jump.short header { padding-block: .25rem; }
.short .insignia { width: 1.95rem; }
.short .shortcuts button { min-height: 32px; }
@media (max-width: 405px) {
  .shortcuts:has(:nth-child(3)) button { flex: 1; line-height: 1.15; }
  .shortcuts:has(:nth-child(3)) button svg { display: none; }
}
@media (max-width: 360px) {
  .summary small { font-size: .79rem; }
  .segments button { font-size: .85rem; }
  .keys .setting { font-size: .9rem; }
}
.short h2 { font-size: 1.15rem; }
.short .search { margin-block: .4rem; }
.short .search input { height: 40px; }
.short .summary { margin-block: .4rem .15rem; }
.short .results button { grid-template-columns: 4rem minmax(0,1fr) 1rem; padding-block: .3rem; }
@media (max-width: 700px), (max-height: 520px) {
  .excerpt { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
}
.short footer { padding-block: .35rem; margin-top: .2rem; min-height: 32px; }
.short footer:empty { display: none; }
</style>
