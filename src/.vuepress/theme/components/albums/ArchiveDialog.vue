<template>
  <dialog ref="dialog" aria-labelledby="archive-dialog-title"
    @click.self="close" @cancel.prevent="close">
    <div class="dialog-body">
      <header>
        <div class="identity">
          <span class="eyebrow">{{ edition.navLabel }}</span>
          <h2 id="archive-dialog-title">Competitors</h2>
        </div>
        <button type="button" class="close" aria-label="Close" @click="close">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg>
        </button>
      </header>
      <div class="filter">
        <label class="find">
          <ReaderIcon name="search" />
          <input v-model="query" type="search" aria-label="Search competitors" placeholder="Civilization, leader or author" autofocus />
        </label>
        <span role="status">{{ competitors.length }} of {{ edition.competitors.length }}</span>
      </div>
      <ul v-if="competitors.length">
        <li v-for="civ in competitors" :key="civ.name">
          <router-link :to="civ.history">
            <span class="crest" :style="civ.crest" aria-hidden="true">{{ civ.initials }}</span>
            <span class="details">
              <strong>{{ civ.name }}</strong>
              <span>{{ civ.leader }}</span>
              <small v-if="civ.author">Created by {{ civ.author }}</small>
            </span>
            <SpoilerBadge placement="inline" label="Full civilization history may contain spoilers" />
            <ReaderIcon class="more" name="right" />
          </router-link>
        </li>
      </ul>
      <p v-else class="empty">No competitors found. <button type="button" @click="query = ''">Clear search</button></p>
    </div>
  </dialog>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { aliases, historyPath, normalizeName } from '../../../data/historyLinks.mjs';
import ReaderIcon from './ReaderIcon.vue';
import emblems from '@temp/quickJumpEmblems.js';
import { rosterEmblem } from '../voting/rosterEmblem.js';

const props = defineProps({ edition: { type: Object, required: true } });
const emit = defineEmits(['close']);
const dialog = ref(null);
const query = ref('');
const roster = computed(() => props.edition.competitors.map(civ => {
  const history = historyPath(props.edition.id, civ.name.trim());
  const emblem = emblems[history];
  const initials = emblem ? '' : civ.name.trim().replace(/^The /, '').split(/[- ]/).slice(0, 2).map(word => word[0]).join('');
  return { ...civ, history, initials, crest: emblem ? rosterEmblem(...emblem) : null };
}));
const competitors = computed(() => {
  const terms = normalizeName(query.value).split(' ');
  return roster.value.filter(civ => {
    const names = aliases[props.edition.id]?.[civ.name.trim()] || [];
    const text = normalizeName([civ.name, ...names, civ.leader, civ.author].join(' '));
    return terms.every(term => text.includes(term));
  });
});
function close() {
  dialog.value.close();
  emit('close');
}
onMounted(() => dialog.value.showModal());
</script>

<style scoped>
:global(body:has(.album-archive dialog[open])) { overflow: hidden; }
dialog {
  --pad: clamp(.9rem, 3vw, 1.35rem);
  padding: 0;
  width: min(51rem, 100% - 1.5rem);
  max-height: 90dvh;
  color: var(--panel-text-color);
  border: 1px solid #a58857;
  border-radius: 1rem;
  box-shadow: 0 1rem 5rem #0008;
  background: var(--panel-bg-color);
  overscroll-behavior: contain;
}
dialog::backdrop { background: #000a; backdrop-filter: blur(3px); }
.dialog-body { display: flex; flex-direction: column; height: min(44rem, 86dvh); }
header, .filter, .find { display: flex; align-items: center; gap: .75rem; }
header, .filter { justify-content: space-between; padding: 1rem var(--pad); }
header {
  color: #fff6e3;
  background: linear-gradient(98deg, #291c33 5%, #442541ed 34%, #793e5722 88%),
    url('../history/palmette.svg') right center / 4.8rem auto, linear-gradient(125deg, #412042, #894758);
}
.eyebrow { display: block; color: #ffda93; font-size: .73rem; text-transform: uppercase; letter-spacing: .14em; font-weight: 800; }
h2 { color: inherit; font-size: 1.6rem; line-height: 1.15; margin: .25rem 0 0; padding: 0; }
.close {
  display: grid;
  place-items: center;
  flex: none;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 50%;
  border: 1px solid #ffda9388;
  background: #2b132eb0;
  color: #ffda93;
}
.close:hover { color: #2a1725; background: #ffda93; }
.filter { padding-block: .82rem; border-bottom: 1px solid var(--panel-border-color); }
.filter span { font-size: .9rem; white-space: nowrap; color: var(--archive-muted); font-variant-numeric: tabular-nums; }
.find {
  flex: 1;
  min-width: 0;
  padding-inline: .8rem;
  gap: .55rem;
  color: var(--archive-accent);
  background: var(--panel-bg-soft-color);
  border: 1px solid var(--panel-border-color);
  border-radius: .65rem;
}
.find:focus-within { border-color: var(--archive-accent); box-shadow: 0 0 0 1px var(--archive-accent); }
.find svg, .close svg { stroke-width: 2.4; }
.find input[type=search] {
  width: 100%;
  min-width: 0;
  height: 2.75rem;
  color: var(--panel-text-color);
  background: transparent;
  border: 0;
  outline: none;
  padding: 0;
  font: inherit;
  font-size: max(16px, .95rem);
}
:global(html[data-theme="light"] .album-list dialog .find input) { color-scheme: light; }
.find input::placeholder { color: var(--archive-muted); }
ul {
  display: grid;
  align-content: start;
  grid-template-columns: repeat(auto-fit, minmax(min(18.5rem, 100%), 1fr));
  gap: .55rem;
  padding: .75rem;
  margin: 0;
  overflow: auto;
  scrollbar-width: thin;
  list-style: none;
}
li a {
  display: grid;
  grid-template-columns: auto minmax(0,1fr) 1.25rem;
  align-items: center;
  gap: .78rem;
  padding: .72rem;
  height: 100%;
  border-radius: .72rem;
  background: var(--panel-bg-soft-color);
  border: 1px solid var(--archive-edge);
  color: inherit;
}
.crest {
  display: grid;
  place-items: center;
  width: 2.75rem;
  aspect-ratio: 1;
  border-radius: 50%;
  box-shadow: 0 0 0 1px #bd995d;
  color: var(--archive-accent);
  font-weight: 800;
}
.details { display: grid; gap: .08rem; }
.details strong { line-height: 1.2; font-size: 1.08rem; color: inherit; }
.details span { font-size: .93rem; color: var(--archive-accent); }
.details small { font-size: .82rem; color: var(--archive-muted); }
.more { color: var(--archive-accent); }
li a:has(.spoiler-badge) .more { display: none; }
li a:is(:hover,:focus-visible) { background: var(--archive-tint); border-color: var(--archive-accent); }
.empty { padding-inline: var(--pad); }
.empty button { color: var(--archive-accent); }
@media (max-width: 460px) {
  dialog { width: 100%; max-width: none; margin: auto 0 0; border-radius: 1rem 1rem 0 0; }
  .dialog-body { height: 86dvh; padding-bottom: env(safe-area-inset-bottom); }
  .filter { gap: .55rem; }
  .find { padding-inline: .55rem; gap: .4rem; }
}
</style>
