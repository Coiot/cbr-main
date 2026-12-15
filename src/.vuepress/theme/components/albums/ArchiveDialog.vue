<template>
  <dialog ref="dialog" aria-labelledby="archive-dialog-title"
    @click.self="close" @cancel.prevent="close">
    <div class="dialog-body">
      <header>
        <div>
          <span class="eyebrow">{{ edition.navLabel }}</span>
          <h2 id="archive-dialog-title">Competitors</h2>
        </div>
        <button type="button" class="close" aria-label="Close" @click="close">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg>
        </button>
      </header>
      <div class="filter">
        <input v-model="query" type="search" aria-label="Search competitors" placeholder="Civilization, leader or author" autofocus />
        <span role="status">{{ competitors.length }} of {{ edition.competitors.length }}</span>
      </div>
      <ul v-if="competitors.length">
        <li v-for="civ in competitors" :key="civ.name">
          <router-link :to="historyPath(edition.id, civ.name)">
            <strong>{{ civ.name }}</strong>
            <SpoilerBadge placement="inset" label="Full civilization history may contain spoilers" />
            <span>{{ civ.leader }} · {{ civ.author }}</span>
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

const props = defineProps({ edition: { type: Object, required: true } });
const emit = defineEmits(['close']);
const dialog = ref(null);
const query = ref('');
const competitors = computed(() => {
  const terms = normalizeName(query.value).split(' ');
  return props.edition.competitors.filter(civ => {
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
  --pad: clamp(1rem, 4vw, 1.5rem);
  padding: 0;
  width: min(49rem, 100% - 1.75rem);
  max-height: 88dvh;
  color: var(--panel-text-color);
  border: 1px solid var(--panel-border-color);
  border-top: 3px solid var(--accent-color);
  border-radius: 1rem;
  box-shadow: 0 1rem 5rem #0008;
  background: var(--panel-bg-color);
  overscroll-behavior: contain;
}
dialog::backdrop { background: #000a; }
header, .filter { display: flex; align-items: center; justify-content: space-between; gap: .75rem; }
header { padding: var(--pad); }
.eyebrow { color: var(--archive-accent); font-size: .9rem; font-weight: 700; }
h2 { font-size: 1.55rem; margin: .2rem 0 0; padding: 0; }
.close {
  display: grid;
  place-items: center;
  align-self: flex-start;
  flex: none;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: 50%;
  border: 1px solid var(--panel-border-color);
  background: var(--panel-bg-soft-color);
}
.close:hover, .empty button, ul a:hover strong { color: var(--archive-accent); }
li span, .filter span { font-size: .9rem; color: var(--archive-muted); }
.dialog-body { display: flex; flex-direction: column; height: min(43rem, 84dvh); }
.filter { padding: 0 var(--pad) 1rem; border-bottom: 1px solid var(--panel-border-color); }
input {
  flex: 1;
  min-width: 0;
  height: 2.75rem;
  color: inherit;
  background: var(--panel-bg-soft-color);
  border: 1px solid var(--panel-border-color);
  border-radius: .6rem;
  padding: 0 .75rem;
  font: inherit;
}
ul {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(17.5rem, 100%), 1fr));
  padding: .6rem;
  margin: 0;
  overflow: auto;
  list-style: none;
}
li a { display: grid; gap: .22rem; padding: .75rem .9rem; color: inherit; border-radius: .6rem; }
li strong { color: inherit; font-weight: 700; }
li a:hover, li a:focus-visible { background: var(--archive-tint); }
.empty { padding-inline: var(--pad); }
</style>
