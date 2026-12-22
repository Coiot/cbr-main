<template>
  <details class="edit-panel" id="showcase-recap" @toggle="openRecap">
    <summary>Showcase recap card <span v-if="data?.pinned" class="edit-count">Pinned</span></summary>
    <div class="recap-editor">
      <p v-if="loading" role="status">Loading your recap…</p>
      <p v-else-if="error" role="alert">{{ error }} <button type="button" @click="load">Try again</button></p>
      <template v-else-if="data">
        <template v-if="canBuild">
          <p v-if="!identity.favorite_civ">Choose a favourite civilization in <button type="button" @click="$emit('account')">Account preferences</button>.</p>
          <template v-else>
            <p v-if="predictionsError" role="status">{{ predictionsError }}</p>
            <p v-if="favouritesLoading" role="status">Loading favourite scenes…</p>
            <p v-else-if="favouritesError" role="alert">Favourite scenes could not be loaded. <button type="button" @click="$emit('load-favourites')">Try again</button></p>
            <label v-else-if="favourites.length" class="recap-choice">Favourite scene
              <select v-model="selection" :disabled="!!busy || disabled">
                <option value="">Choose a starred or hearted scene</option>
                <option v-for="item in favourites" :key="item.id" :value="item.id">{{ item.title }} · {{ sceneAlbumLabel(item, true) }} · Scene {{ item.sceneNumber }}</option>
              </select>
            </label>
            <p v-else>Star or heart a scene while reading to add it to your recap.</p>
            <template v-if="draft">
              <ShowcaseRecapCard :recap="draft" :name="identity.display_name" :scene="scene" preview />
              <p class="edit-help">{{ published ? 'Pinning shares this card on your public showcase.' : 'Pinning adds the card to your draft. Publish your showcase to share it.' }}</p>
              <div class="recap-actions">
                <button type="button" :disabled="!!busy || disabled" @click="download">{{ busy === 'download' ? 'Creating PNG…' : 'Download PNG' }}</button>
                <button type="button" class="supporter-primary" :disabled="!!busy || disabled" @click="pin(scene)">{{ busy === 'pin' ? 'Pinning…' : data.pinned ? 'Update pinned recap' : 'Pin to my showcase' }}</button>
              </div>
            </template>
          </template>
        </template>
        <p v-else>Creating and downloading recap cards is a supporter perk.</p>
        <button v-if="data.pinned" type="button" :disabled="!!busy || disabled" @click="pin(null)">Unpin recap</button>
        <p v-if="message" role="status">{{ message }}</p>
      </template>
    </div>
  </details>
</template>

<script setup>
import { computed, getCurrentInstance, onBeforeUnmount, ref, watch } from 'vue';
import { withBase } from 'vuepress/client';
import FavoriteCivAtlas from '../voting/s5FinalMap.json';
import { favoriteCivSlot } from '../account/favoriteCivSlot.js';
import { sceneAlbumLabel } from '../spotlight/spotlightModel.mjs';
import ShowcaseRecapCard from './ShowcaseRecapCard.vue';
import { showcaseRecapImage } from './showcaseRecap.mjs';
import { drawRecap, downloadRecapPng } from './recapPng.mjs';
import { getMyShowcaseRecap, refreshLocalPredictionRecap, setShowcaseRecap } from './showcaseRecapApi.mjs';

const props = defineProps({
  client: Object, userId: String, identity: Object, published: Boolean, disabled: Boolean, editable: Boolean,
  favourites: { type: Array, default: () => [] }, favouritesError: Boolean, favouritesLoading: Boolean,
});
const emit = defineEmits(['account', 'load-favourites', 'pinned']);
const instance = getCurrentInstance();
const data = ref(null), loading = ref(false), busy = ref('');
const error = ref(''), predictionsError = ref(''), message = ref(''), selection = ref('');
let active = true, refresh;
const canBuild = computed(() => props.editable && data.value?.allowed);
const scene = computed(() => props.favourites.find(item => item.id === selection.value));
const draft = computed(() => scene.value && props.identity.favorite_civ ? {
  civ: props.identity.favorite_civ, prediction_record: data.value?.predictions,
} : null);

watch([() => props.favourites, () => data.value?.pinned], ([items, pinned]) => {
  if (selection.value || !items.length) return;
  const previous = pinned && items.find(item => item.path === pinned.scene_path && item.sceneNumber === pinned.scene_number);
  selection.value = previous?.id || (items.length === 1 ? items[0].id : '');
});

onBeforeUnmount(() => { active = false; refresh?.abort(); });

function openRecap(event) {
  if (!event.target.open) return;
  emit('load-favourites');
  if (!data.value) load();
}

async function load() {
  if (loading.value || !props.userId) return;
  loading.value = true;
  error.value = '';
  predictionsError.value = '';
  const userId = props.userId;
  const current = () => active && props.userId === userId;
  const controller = new AbortController();
  refresh = controller;
  try {
    const own = await getMyShowcaseRecap(props.client);
    if (!current()) return;
    data.value = own;
    if (own.allowed) {
      try {
        const record = await refreshLocalPredictionRecap(props.client, userId, controller.signal);
        if (current() && record) data.value.predictions = record;
      } catch (failure) {
        if (current()) predictionsError.value = failure.message;
      }
    }
  } catch (failure) {
    if (current()) error.value = failure.message;
  } finally {
    if (current()) loading.value = false;
  }
}

async function pin(selected) {
  if (busy.value || props.disabled || (selected && !canBuild.value)) return;
  busy.value = selected ? 'pin' : 'unpin';
  message.value = '';
  const userId = props.userId;
  const current = () => active && props.userId === userId;
  try {
    const result = await setShowcaseRecap(props.client, selected);
    if (!current()) return;
    data.value.pinned = result.recap;
    if (result.recap) data.value.predictions = result.recap.prediction_record;
    if (result.showcase) emit('pinned', result.showcase);
    message.value = result.recap ? 'Recap pinned to your showcase.' : 'Recap unpinned.';
  } catch (failure) {
    if (current()) message.value = failure.message;
  } finally {
    if (current()) busy.value = '';
  }
}

async function exportImage(source) {
  if (!source) return null;
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = source;
  let timeout;
  try {
    return await Promise.race([image.decode().then(() => image, () => null),
      new Promise(resolve => { timeout = setTimeout(() => resolve(null), 3000); })]);
  } finally { clearTimeout(timeout); }
}

async function download() {
  if (busy.value || props.disabled || !draft.value || !canBuild.value) return;
  busy.value = 'download';
  message.value = '';
  const userId = props.userId, chosen = scene.value;
  const card = showcaseRecapImage(props.identity.display_name, draft.value, chosen);
  const current = () => active && props.userId === userId;
  try {
    const [sprite, sceneImage] = await Promise.all([
      exportImage(withBase('/voting/s5/roster-emblems.webp')),
      exportImage(chosen.previewUrl && instance.proxy.$assetUrl(chosen.previewUrl)),
      document.fonts?.load('32px Futura').catch(() => null),
    ]);
    if (!current()) return;
    const canvas = document.createElement('canvas');
    drawRecap(canvas, card, { sprite, sceneImage, atlas: FavoriteCivAtlas, favoriteCivSlot });
    if (await downloadRecapPng(canvas, 'cbr-showcase-recap.png', current)) message.value = 'Recap PNG downloaded.';
  } catch {
    if (current()) message.value = 'The PNG could not be created. Try again.';
  } finally {
    if (current()) busy.value = '';
  }
}
</script>

<style scoped>
.recap-editor { display: grid; justify-items: start; gap: .85rem; padding-block-start: .75rem; }
.recap-editor p { margin: 0; }
.recap-editor .showcase-recap-card { inline-size: 100%; }
.recap-choice { display: grid; gap: .35rem; inline-size: 100%; min-width: 0; font-weight: 700; }
.recap-choice select { inline-size: 100%; min-width: 0; min-height: 44px; }
.recap-actions { display: flex; gap: .55rem; flex-wrap: wrap; }
</style>
