<template>
  <div v-if="failed" class="image-retry" role="status">
    <span>Scene image couldn’t load.</span>
    <button type="button" @click="failed = false"><ReaderIcon name="retry" /> Retry image</button>
  </div>
  <component v-else :is="zoom ? 'button' : 'div'" v-bind="$attrs" class="media-frame"
    :type="zoom ? 'button' : null" :aria-label="zoom ? 'Enlarge image: ' + alt : null"
    :aria-haspopup="zoom ? 'dialog' : null" @click="openViewer">
    <img :src="src" :alt="alt" decoding="async" :loading="eager ? 'eager' : 'lazy'"
      draggable="false" :class="{ reserved: !loaded }" @error="failed = true" @load="loaded = true" />
    <Teleport v-if="viewing" to="body">
      <dialog ref="viewer" class="scene-viewer" aria-label="Enlarged image"
        @click.stop="viewer.close()" @keydown.stop @close="viewing = false">
        <img :src="src" :alt="alt" draggable="false" />
        <button type="button" aria-label="Close image" autofocus><ReaderIcon name="close" :size="24" /></button>
      </dialog>
    </Teleport>
  </component>
</template>
<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import ReaderIcon from './ReaderIcon.vue';
defineOptions({ inheritAttrs: false });
const props = defineProps({ src: String, alt: String, zoom: Boolean, eager: Boolean });
const failed = ref(false), loaded = ref(false);
const viewer = ref(null), viewing = ref(false);
watch(() => props.src, () => {
  viewer.value?.close();
  failed.value = loaded.value = false;
});
onBeforeUnmount(() => viewer.value?.close());
async function openViewer() {
  if (!props.zoom || viewing.value) return;
  viewing.value = true;
  await nextTick();
  viewer.value?.showModal();
}
</script>
<style scoped>
.media-frame { display: block; border: 0; margin: 0; padding: 0; background: transparent; }
button.media-frame { cursor: zoom-in; }
button.media-frame:focus-visible { outline-offset: -4px; }
.media-frame > img, .scene-viewer img { display: block; width: 100%; height: 100%; object-fit: contain; }
img.reserved { aspect-ratio: 16 / 9; background: var(--panel-bg-soft-color); }
:global(html:has(.scene-viewer[open])) { overflow: hidden; }
.scene-viewer {
  position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none;
  margin: 0; padding: 0; border: 0; background: transparent; cursor: zoom-out;
}
.scene-viewer::backdrop { background: rgb(10 10 10 / 94%); }
.scene-viewer button {
  position: absolute; top: calc(.85rem + env(safe-area-inset-top)); right: calc(.85rem + env(safe-area-inset-right));
  display: grid; place-items: center; width: 44px; height: 44px; padding: 0;
  border-radius: 50%; border: 1px solid #ffffff70; background: #111e; color: white; cursor: pointer;
}
.scene-viewer button:is(:hover, :focus-visible) { border-color: var(--accent-color); color: var(--accent-color); }
.scene-viewer button:focus-visible { outline: 2px solid var(--accent-color); outline-offset: 3px; }
.image-retry { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1rem; background: var(--panel-bg-soft-color); color: var(--panel-text-color); width: 100%; aspect-ratio: 16 / 9; max-height: 100%; }
.image-retry button { display: flex; align-items: center; gap: .5rem; min-height: 44px; padding-inline: 1rem; cursor: pointer; border-radius: .6rem; border: 1px solid var(--field-label-color); background: var(--panel-bg-color); color: var(--field-label-color); font: inherit; font-weight: 700; }
</style>
