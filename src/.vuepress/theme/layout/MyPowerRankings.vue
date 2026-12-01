<template>
  <section class="supporter-page personal-rankings">
    <p class="supporter-eyebrow">Season 5 · Local Preview</p>
    <h1>My Power Rankings</h1>
    <div class="controls">
      <div class="episode-choice">
        <label for="rankings-episode">Episode</label>
        <select id="rankings-episode" v-model="episode">
          <option v-for="number in [0, 1, 2]" :key="number" :value="number">Episode {{ number }}</option>
        </select>
      </div>
      <button v-if="order.length" type="button" :aria-pressed="compare" @click="compare = !compare">
        {{ compare ? 'Hide Official Ranks' : 'Compare With Official Ranks' }}
      </button>
    </div>
    <p v-if="error" role="alert">{{ error }} <button type="button" @click="load">Retry</button></p>
    <p v-else-if="!order.length" role="status">Loading competitors…</p>
    <template v-else>
      <p>Strongest first. Drag a handle or choose a rank to move a civilization.</p>
      <div class="supporter-panel">
        <div class="row header"><span>Your rank</span><span>Civilization</span><span v-if="compare">Official</span></div>
        <Draggable :model-value="order" @update:model-value="save" tag="ol" :item-key="name => name"
          handle=".grip" ghost-class="drop-slot" :animation="reducedMotion ? 0 : 150"
          aria-label="Your civilization rankings">
          <template #item="{ element, index }">
            <li class="row">
              <select :value="index + 1" :aria-label="'Rank for ' + element" @change="move(index, Number($event.target.value) - 1)">
                <option v-for="rank in order.length" :key="rank" :value="rank">{{ rank }}</option>
              </select>
              <strong><span class="grip" aria-hidden="true">⠿</span>{{ element }}</strong>
              <span v-if="compare" class="official">#{{ official.indexOf(element) + 1 }}</span>
            </li>
          </template>
        </Draggable>
      </div>
    </template>
    <p role="status">{{ status }}</p>
    <router-link to="/labs/community-season/">Community Season Lab →</router-link>
  </section>
</template>

<script setup>
import { onMounted, ref, watch } from 'vue';
import Draggable from 'vuedraggable';
import '../components/supporters/supporterPages.css';

const episode = ref(1), official = ref([]), order = ref([]);
const compare = ref(false), error = ref(''), status = ref(''), reducedMotion = ref(false);
const key = number => 'cbr.localPowerRankings.v1.s5.' + number;
let request = 0;

async function load() {
  const id = ++request, number = episode.value;
  order.value = [];
  compare.value = false;
  error.value = '';
  status.value = '';
  try {
    // These three early rankings each contain all 61 competitors, weakest first.
    const response = await fetch(import.meta.env.BASE_URL + 'data/albums/pr/s5pr' + number + '.json');
    if (!response.ok) throw new Error();
    const { scenes } = await response.json();
    if (id !== request) return;
    const names = scenes.map(scene => scene.scene_title.trim()).reverse();
    if (names.length !== 61 || new Set(names).size !== names.length || names.includes('')) throw new Error();
    official.value = names;
    order.value = [...names].sort((a, b) => a.localeCompare(b, 'en'));
    const raw = localStorage.getItem(key(number));
    if (raw) {
      let saved;
      try { saved = JSON.parse(raw); } catch { /* Keep the alphabetical starting order. */ }
      if (Array.isArray(saved) && saved.length === names.length && new Set(saved).size === names.length && saved.every(name => names.includes(name))) {
        order.value = saved;
        status.value = 'Draft restored from this browser.';
      } else status.value = 'Saved draft could not be restored.';
    }
  } catch {
    if (id !== request) return;
    if (order.value.length) status.value = 'Browser storage is unavailable.';
    else error.value = 'Could not load the episode roster.';
  }
}
function save(next) {
  order.value = next;
  try {
    localStorage.setItem(key(episode.value), JSON.stringify(next));
    status.value = 'Draft saved in this browser.';
  } catch { status.value = 'Browser storage is unavailable. This draft is temporary.'; }
}
function move(from, to) {
  const next = [...order.value];
  next.splice(to, 0, next.splice(from, 1)[0]);
  save(next);
}
onMounted(() => {
  reducedMotion.value = matchMedia('(prefers-reduced-motion: reduce)').matches;
  load();
});
watch(episode, load, { flush: 'sync' });
</script>

<style scoped>
.personal-rankings { max-inline-size: 48rem; }
.episode-choice { display:grid; gap:.4rem; }
.controls { display:flex; flex-wrap:wrap; gap:1rem; align-items:end; }
.personal-rankings ol { list-style:none; margin:0; padding:0; }
.row { display:grid; grid-template-columns:5rem minmax(0,1fr) auto; gap:.7rem; align-items:center; padding:.35rem 0; border-bottom:1px solid var(--panel-border-color); }
.header { font-size:.8rem; color:var(--field-label-color); font-weight:800; }
.row strong { display:flex; align-items:center; }
.grip { display:inline-grid; place-items:center; min-width:36px; min-height:44px; cursor:grab; touch-action:none; color:var(--panel-muted-color); }
.drop-slot { background:color-mix(in srgb,var(--accent-color) 16%,var(--panel-bg-color)); }
.official {font-variant-numeric:tabular-nums;}
</style>
