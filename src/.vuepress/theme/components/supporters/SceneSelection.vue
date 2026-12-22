<template>
  <fieldset class="edit-panel scene-selection" :disabled="disabled">
    <legend class="edit-heading">
      {{ notes ? 'Collection entries' : 'Moments worth another look' }}
      <span class="edit-count">{{ scenes.length }} / {{ limit }}</span>
    </legend>
    <p class="edit-help">{{ notes ? 'Add scenes while reading or from your favourites. Use Save turn on the map to add a map turn. Drag entries to reorder them or use the arrows.' : 'Choose up to six starred or hearted scenes. Your other favourites stay private.' }}</p>

    <button type="button" class="browse" :aria-expanded="open" @click="togglePicker">
      <ReaderIcon name="star" /> {{ open ? 'Close favourites' : 'Choose from favourites' }}
    </button>
    <div v-if="open" class="picker">
      <p v-if="loading" role="status">Loading favourites…</p>
      <p v-else-if="failed" role="alert">Couldn’t load favourites. <button type="button" @click="$emit('load')">Try again</button></p>
      <p v-else-if="!favourites.length">Star a scene or give it a heart while reading to find it here.</p>
      <template v-else>
        <label class="find">
          <ReaderIcon name="search" />
          <input ref="search" v-model="query" type="search" aria-label="Find favourites"
            placeholder="Title, episode or scene" @keydown.enter.prevent @keydown.esc.stop="query = ''" />
        </label>
        <p v-if="!matches.length" role="status">No matching favourites. Try another title or episode number.</p>
        <div v-else class="choices">
          <button v-for="card in matches.slice(0, shown)" :key="card.id" type="button" class="choice"
            :aria-disabled="selected.has(card.id) || full" @click="add(card)">
            <span><strong>{{ card.title }}</strong><small>{{ source(card) }}</small></span>
            <span v-if="selected.has(card.id)" class="added"><ReaderIcon name="check" /> Added</span>
            <span v-else><ReaderIcon name="plus" /> Add</span>
          </button>
          <button v-if="matches.length > shown" type="button" @click="shown += 40">Show more favourites</button>
        </div>
      </template>
    </div>
    <p v-if="full" class="edit-help">Limit reached. Remove {{ notes ? 'an entry' : 'a scene' }} to add another.</p>
    <p v-else-if="!scenes.length && !open" class="edit-help">{{ notes ? 'This collection is empty.' : 'No scenes selected yet.' }}</p>
    <p v-if="activity" class="activity" :class="{ undoable: removed }" role="status">{{ activity }}
      <button v-if="removed && !full" type="button" @click="undo">Undo removal</button>
    </p>
    <ol v-if="scenes.length" class="scene-rows">
      <li v-for="(scene, index) in scenes" :key="collectionEntryKey(scene)" :class="{ target: dragTarget === index }"
        @dragover.prevent="dragTarget = dragged === null ? null : index" @dragleave="dragTarget = null"
        @drop.prevent="drop(index)">
        <div class="scene-line">
          <span class="position" :draggable="!disabled" title="Drag to reorder"
            @dragstart="dragStart($event, index)" @dragend="endDrag">{{ index + 1 }}</span>
          <router-link v-if="isMapTurn(scene)" :to="collectionMapLink(scene)" class="scene-title">
            <strong>Turn {{ scene.turn }}</strong>
            <small>Official map</small>
          </router-link>
          <router-link v-else :to="sceneKey(scene)" class="scene-title">
            <strong>{{ cards.get(sceneKey(scene))?.title || 'Scene ' + scene.number }}</strong>
            <small>{{ cards.has(sceneKey(scene)) ? source(cards.get(sceneKey(scene))) : scene.path }}</small>
          </router-link>
          <div class="row-actions">
            <button type="button" :aria-disabled="!index" :aria-label="`Move ${itemLabel} ${index + 1} up`"
              title="Move up" @click="move(index,index-1)"><ReaderIcon name="top" /></button>
            <button type="button" :aria-disabled="index === scenes.length-1" :aria-label="`Move ${itemLabel} ${index + 1} down`"
              title="Move down" @click="move(index,index+1)"><ReaderIcon name="down" /></button>
            <button type="button" class="danger" :aria-label="`Remove ${itemLabel} ${index + 1}`"
              title="Remove scene" @click="remove(index)"><ReaderIcon name="close" /></button>
          </div>
        </div>
        <details v-if="notes" class="note">
          <summary>{{ scene.note ? 'Curator’s note' : 'Add a note' }}<span v-if="scene.note">{{ scene.note }}</span></summary>
          <label><span class="edit-row">Curator’s note <small>{{ scene.note?.length || 0 }} / 400</small></span>
            <textarea v-model="scene.note" maxlength="400" rows="2" placeholder="What makes this moment worth revisiting?"></textarea>
          </label>
        </details>
      </li>
    </ol>
  </fieldset>
</template>

<script setup>
import { computed, ref, watch, nextTick } from 'vue';
import ReaderIcon from '../albums/ReaderIcon.vue';
import { sceneAlbumLabel } from '../spotlight/spotlightModel.mjs';
import { sceneCards, sceneKey } from './showcaseModel.mjs';
import { collectionEntryKey, collectionMapLink, isMapTurn, moveScene } from '../collections/collectionModel.mjs';

const scenes = defineModel({ type: Array, required: true });
const props = defineProps({
  episodes: Array, favourites: Array, limit: Number, disabled: Boolean, notes: Boolean,
  loading: Boolean, failed: Boolean,
});
const emit = defineEmits(['load']);
const open = ref(false), query = ref(''), search = ref(null), shown = ref(40);
const dragged = ref(null), dragTarget = ref(null), removed = ref(null), activity = ref('');
const selected = computed(() => new Set(scenes.value.map(collectionEntryKey)));
const full = computed(() => scenes.value.length >= props.limit);
const itemLabel = computed(() => props.notes ? 'entry' : 'scene');
const cards = computed(() => new Map(sceneCards(props.episodes, scenes.value).map(c => [c.id, c])));
const source = card => sceneAlbumLabel(card, true) + ' · Scene ' + card.sceneNumber;
const matches = computed(() => {
  const words = query.value.trim().toLowerCase().split(/\s+/);
  return props.favourites.filter(card => {
    const text = [card.title, card.episodeTitle, source(card)].join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  });
});
watch(query, () => { shown.value = 40; });
function togglePicker() {
  open.value = !open.value;
  if (!open.value) return;
  emit('load');
  nextTick(() => search.value?.focus());
}
function add(card) {
  if (props.disabled || full.value || selected.value.has(card.id)) return;
  scenes.value.push({ path: card.path, number: card.sceneNumber, ...(props.notes ? { note: '' } : {}) });
  activity.value = 'Added ' + card.title + '.';
  removed.value = null;
}
function move(from, to) {
  if (props.disabled || to < 0 || to >= scenes.value.length || from === to) return;
  scenes.value = moveScene(scenes.value, from, to);
  activity.value = `Moved ${itemLabel.value} ${from + 1} to position ${to + 1}.`;
  removed.value = null;
}
function dragStart(event, index) {
  dragged.value = index;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', String(index));
}
function endDrag() { dragged.value = dragTarget.value = null; }
function drop(index) {
  if (dragged.value !== null) move(dragged.value, index);
  endDrag();
}
function remove(index) {
  removed.value = { index, scene: scenes.value.splice(index, 1)[0] };
  activity.value = `Removed ${itemLabel.value} ${index + 1}.`;
}
function undo() {
  if (full.value || !removed.value) return;
  const { index, scene } = removed.value;
  scenes.value.splice(index, 0, scene);
  removed.value = null;
  activity.value = props.notes ? 'Entry restored.' : 'Scene restored.';
}
</script>

<style scoped>
.scene-selection { container: scene-choices / inline-size; }
.scene-selection .browse { margin-block:.8rem; }
.picker { padding:.7rem; background:var(--panel-bg-soft-color); border-radius:.8rem; }
.picker .find { position:relative; display:flex; align-items:center; }
.find svg { position:absolute; left:.7rem; color:var(--color-text-muted); }
.find input { padding-left:2.3rem; }
.choices { display:grid; grid-auto-rows:max-content; grid-template-columns:minmax(0,1fr); max-height:min(21rem,45dvh); overflow:auto; margin-top:.4rem; padding:.25rem; }
.choices .choice { justify-content:space-between; text-align:left; padding:.6rem; border:0; background:transparent; }
.choice > span:last-child { flex:none; display:flex; gap:.2rem; align-items:center; font-size:.85rem; }
.choice:hover:not([aria-disabled=true]) { background:var(--panel-bg-color); }
.choice .added, .activity { color:var(--field-label-color); }
.activity.undoable { position:sticky; top:calc(var(--navbar-height) + .5rem); z-index:1; display:flex; align-items:center; flex-wrap:wrap; justify-content:space-between; gap:.5rem; background:var(--panel-bg-soft-color); border-radius:.75rem; padding:.6rem; }
.choice[aria-disabled=true], .row-actions [aria-disabled=true] { cursor:default; }
.choice[aria-disabled=true] > span:first-child, .row-actions [aria-disabled=true] { opacity:.55; }
.scene-rows { list-style:none; padding:0; margin:0; }
.scene-rows li { border-top:1px solid var(--panel-border-color); padding-block:.75rem; }
.scene-rows .target { border-top-color:var(--field-label-color); }
.scene-line { display:grid; align-items:center; grid-template-columns:2rem minmax(0,1fr) auto; gap:.65rem; }
.position { cursor:grab; background:var(--panel-bg-soft-color); color:var(--field-label-color); border-radius:.5rem; line-height:2rem; text-align:center; font-weight:bold; font-variant-numeric:tabular-nums; }
.scene-title { color:inherit; text-decoration:none; }
.scene-title:hover strong { text-decoration:underline; }
small { display:block; font-size:.86rem; color:var(--color-text-muted); font-weight:400; }
.row-actions { display:flex; gap:.25rem; }
.row-actions button { width:44px; padding:0; }
.note { margin-left:2.65rem; }
.note summary { color:var(--field-label-color); cursor:pointer; padding:.4rem 0; font-size:.92rem; }
.note summary span { display:block; color:var(--color-text-muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.note[open] summary span { display:none; }
@container scene-choices (max-width: 27rem) {
  .row-actions { grid-column:2; }
  .note { margin:0; }
  .choice .added svg { display:none; }
}
</style>
