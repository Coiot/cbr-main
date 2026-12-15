<template>
  <section aria-label="Collection library">
    <div class="library-bar">
      <div class="collection-segments" role="group" aria-label="Browse collections">
        <button v-for="tab in tabs" :key="tab.label" :aria-pressed="mine === tab.mine"
          @click="switchLibrary(tab.mine)">{{ tab.label }}</button>
      </div>
      <button v-if="mine && state?.allowed" class="action primary" :disabled="busy || state.rows.length >= 20"
        :aria-expanded="creating" @click="begin">New collection</button>
      <span v-else-if="!mine" class="hint">Collection titles and descriptions may contain spoilers.</span>
    </div>

    <div v-if="error || (mine && state?.error)" class="notice" role="alert">
      {{ error || state.error }} <button class="action" @click="emit('retry')">Try again</button>
    </div>
    <p v-else-if="loading || (mine && state?.loading)" class="hint" role="status">Loading collections…</p>
    <div v-else-if="mine && !state?.user" class="empty">
      <h2>My collections</h2>
      <p>Sign in to read and manage your collections.</p>
      <button class="action primary" @click="emit('open-account')">Sign in</button>
    </div>
    <template v-else>
      <template v-if="mine">
        <form v-if="creating && state.allowed" @submit.prevent="emit('create', title.trim())">
          <label>Collection title
            <input ref="titleInput" v-model="title" maxlength="80" placeholder="Legendary blunders" required />
          </label>
          <button class="action primary" :disabled="busy || !title.trim()">Create private collection</button>
          <button class="action" type="button" :disabled="busy" @click="creating = false">Cancel</button>
        </form>
        <p v-if="!state.allowed" class="hint">
          {{ state.accessError ? 'Your supporter access could not be checked.' : state.expired ?
            'Your supporter access has ended. You can still read your collections, make them private or delete them.' :
            'Supporters can create and edit collections.' }}
          <router-link to="/support/">See supporter perks</router-link>
        </p>
        <p v-else-if="state.rows.length >= 20" class="hint">You have reached the limit of 20 collections.</p>
      </template>
      <div v-if="entries.length" class="collection-grid" :class="{ single: entries.length === 1 }">
        <article v-for="row in entries" :key="row.id" class="collection-card">
          <div class="cover" aria-hidden="true">
            <svg viewBox="0 0 140 110" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
              <g transform="rotate(-12 66 70)"><rect x="18" y="20" width="86" height="61" rx="7" fill="var(--panel-bg-color)"/></g>
              <g transform="rotate(-4 66 70)"><rect x="25" y="26" width="86" height="61" rx="7" fill="var(--panel-bg-color)"/></g>
              <g transform="rotate(5 66 70)">
                <rect x="34" y="32" width="86" height="61" rx="7" fill="var(--panel-bg-color)"/>
                <path d="M35 79 60 57 76 72 94 53 119 76V86Q119 92 113 92H41Q35 92 35 86Z" fill="currentColor" fill-opacity=".18"/>
                <circle cx="77" cy="50" r="5" fill="currentColor"/>
              </g>
            </svg>
          </div>
          <div class="body">
            <p class="byline">{{ size(row) }} {{ size(row) === 1 ? 'scene' : 'scenes' }} ·
              {{ mine ? (row.is_hidden ? 'Hidden' : row.published ? 'Public' : 'Private') : row.display_name || 'CBR reader' }}
              <span v-if="mine && row.featured"> · Featured</span>
            </p>
            <h2><router-link :to="target({id:row.id})">{{ row.title }}<SpoilerBadge placement="inset" /></router-link></h2>
            <p v-if="row.description" class="description">{{ row.description }}</p>
            <div class="actions">
              <span class="read" aria-hidden="true">Open collection</span>
              <router-link v-if="mine" class="manage" :to="target({id:row.id, edit:'1'})"
                :aria-label="'Manage ' + row.title">Manage</router-link>
            </div>
          </div>
        </article>
      </div>
      <div v-else-if="!creating" class="empty">
        <h2>{{ search ? 'No matching collections' : mine ? 'No collections yet' : 'No public collections yet' }}</h2>
        <p v-if="search">Try a different collection title.</p>
        <p v-else-if="mine && state.allowed">Create a private collection or add scenes while reading.</p>
        <router-link v-if="search || offset" :to="target({search:null,offset:null})">Show all collections</router-link>
      </div>
      <nav v-if="!mine && (total > 24 || offset)" aria-label="Collection pages">
        <button class="action" :disabled="!offset" @click="page(-24)">Previous</button>
        <span>{{ offset + 1 }}–{{ offset + entries.length }} of {{ total }}</span>
        <button class="action" :disabled="offset + 24 >= total" @click="page(24)">Next</button>
      </nav>
    </template>
  </section>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { collectionRoute } from '../spotlight/collectionRoutes.mjs';

const props = defineProps({ mine: Boolean, rows: Array, state: Object, busy: Boolean,
  total: Number, offset: Number, loading: Boolean, error: String });
const emit = defineEmits(['create', 'open-account', 'retry']);
const route = useRoute(), router = useRouter();
const tabs = [{ label: 'Community', mine: false }, { label: 'My collections', mine: true }];
const title = ref(''), titleInput = ref(null), creating = ref(false);
const search = computed(() => String(route.query.search || '').trim().toLowerCase());
const entries = computed(() => props.mine
  ? (props.state?.rows || []).filter(row => row.title.toLowerCase().includes(search.value)) : props.rows);
const size = row => row.scene_count ?? row.scenes.length;
const target = patch => collectionRoute(route.query, patch);
function switchLibrary(mine) {
  if (mine !== props.mine) router.push(target({ library: mine ? 'mine' : null, offset: null, search: null }));
}
function page(delta) {
  router.push(target({ offset: String(Math.max(0, props.offset + delta)) }));
}
function begin() {
  creating.value = !creating.value;
  if (creating.value) nextTick(() => titleInput.value?.focus());
}
watch([() => props.mine, () => props.state?.user?.id], () => {
  creating.value = false;
  title.value = '';
});
</script>

<style scoped>
.library-bar, .actions, form, nav { display:flex; align-items:center; gap:.8rem; flex-wrap:wrap; }
.library-bar { justify-content:space-between; margin-bottom:1.1rem; }
p, h2 { padding:0; margin:0; }
.hint { color:var(--soft); font-size:.9rem; }
a { color:var(--gold); }
nav { margin-top:1.25rem; }
nav { justify-content:center; font-size:.9rem; }
.action, input {
  background:var(--panel-bg-color); color:inherit; font:inherit; padding:.45rem .85rem;
  font-size:.95rem; border:var(--line); min-height:2.55rem; border-radius:.65rem;
}
.action { cursor:pointer; }
.action:disabled { opacity:.55; cursor:default; }
.action:hover:enabled, input:focus-visible { border-color:var(--gold); }
.primary, .read { background:var(--accent-color); color:#201b13; font-weight:700; }
:is(button, input, a):focus-visible { outline:2px solid var(--gold); outline-offset:3px; }
form { align-items:end; margin:1rem 0; }
form label { display:grid; flex:1 1 18rem; font-size:.9rem; gap:.35rem; min-width:0; }
form input { min-width:0; font-size:1rem; }
.collection-grid { display:grid; gap:1rem; grid-template-columns:repeat(3,minmax(0,1fr)); margin-top:1rem; }
.collection-grid.single { grid-template-columns:1fr; }
.collection-card, .empty, .notice { background:var(--panel-bg-color); border:var(--line); border-radius:1rem; }
.empty, .notice { padding:2.25rem 1rem; text-align:center; }
.empty h2 { font-size:1.5rem; }
.empty p { margin:.6rem 0 1rem; color:var(--soft); }
.collection-card { position:relative; display:flex; flex-direction:column; min-width:0; }
.collection-card:hover, .collection-card:focus-within { border-color:var(--gold); }
.cover {
  display:grid; place-items:center; min-height:9rem; border-radius:1rem 1rem 0 0;
  background:radial-gradient(ellipse at 50% 75%,color-mix(in srgb,var(--gold) 13%,transparent),transparent 72%),
    var(--page-background-image),var(--panel-bg-soft-color);
}
.cover svg { width:7rem; color:var(--gold); }
.body { flex:1; display:flex; flex-direction:column; gap:.65rem; padding:1.25rem; overflow-wrap:anywhere; }
.byline { color:var(--gold); text-transform:uppercase; font-size:.79rem; letter-spacing:.075em; font-weight:700; }
h2 { font-size:1.33rem; line-height:1.22; }
h2 a { position:static; color:var(--panel-text-color); text-decoration:none; }
h2 a::after { content:''; position:absolute; inset:0; border-radius:1rem; }
.description { hyphens:none; color:var(--soft); font-size:.98rem; max-width:65ch; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:3; overflow:hidden; }
.actions { margin-top:auto; padding-top:.4rem; justify-content:space-between; }
.read { display:inline-block; padding:.62rem 1.05rem; border-radius:2rem; font-size:.91rem; cursor:pointer; }
.manage { position:relative; z-index:1; padding:.5rem; font-size:.9rem; }
@media (max-width:950px) { .collection-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }
@media (max-width:620px) { .collection-grid { grid-template-columns:1fr; } }
@media (min-width:700px) {
  .single .collection-card { flex-direction:row; }
  .single .cover { flex:0 0 31%; border-radius:1rem 0 0 1rem; }
  .single svg { width:clamp(8rem,13vw,11rem); }
  .single .body { padding:clamp(1.3rem,2.3vw,2rem); gap:.85rem; }
  .single h2 { font-size:clamp(1.5rem,2.25vw,1.95rem); }
}
</style>
