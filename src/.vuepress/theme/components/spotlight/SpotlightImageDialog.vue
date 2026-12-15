<template>
  <Teleport to="body">
    <dialog ref="modal" class="spotlight-viewer" :aria-label="title" @click.self="close" @close="emit('close')">
      <header>
        <div>
          <p>{{ label }}</p>
          <h2>{{ title }}</h2>
        </div>
        <button v-if="!failed" type="button" :aria-pressed="zoom" @click="zoom = !zoom">
          {{ zoom ? 'Fit image' : 'Zoom in' }}
        </button>
        <button type="button" autofocus @click="close">Close</button>
      </header>
      <div class="image-window" :class="{ zoom }" :tabindex="zoom ? 0 : -1">
        <img v-if="!failed" :src="source" :alt="title" @error="onError" />
        <p v-else role="status">Image unavailable</p>
      </div>
    </dialog>
  </Teleport>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';

const props = defineProps({
  title: String, label: String, src: String, fallback: String,
});
const emit = defineEmits(['close']);
const modal = ref(null);
const source = ref(props.src);
const failed = ref(false);
const zoom = ref(false);

function onError() {
  if (props.fallback && props.fallback !== source.value) source.value = props.fallback;
  else failed.value = true;
}
function close() { modal.value?.close(); }

onMounted(() => modal.value.showModal());
onBeforeUnmount(close);
</script>

<style scoped>
:global(body:has(.spotlight-viewer[open])) { overflow: hidden; }
.spotlight-viewer {
  width: min(96vw, 120rem);
  max-width: 100%;
  max-height: 96dvh;
  margin: auto;
  padding: 0;
  border: 1px solid var(--panel-border-color);
  border-radius: 1rem;
  color: var(--panel-text-color);
  background: var(--panel-bg-color);
  overscroll-behavior: contain;
}
.spotlight-viewer::backdrop { background: rgb(0 0 0 / 84%); }
header { display: flex; align-items: center; gap: .6rem; padding: .7rem 1rem; }
header div { flex: 1; min-width: 0; }
h2, p { margin: 0; color: inherit; }
h2 { font-size: 1.15rem; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
header p { font-size: .83rem; color: var(--field-label-color); }
button {
  background: var(--panel-bg-soft-color);
  color: inherit;
  border: 1px solid var(--panel-border-color);
  border-radius: .6rem;
  font: inherit;
  cursor: pointer;
  min-height: 44px;
  padding: .5rem .85rem;
}
button:hover { border-color: var(--field-label-color); }
:focus-visible { outline: 2px solid var(--field-label-color); outline-offset: -2px; }
.image-window { overflow: auto; background: #101010; max-height: calc(96dvh - 5rem); overscroll-behavior: contain; }
img { width: 100%; display: block; max-height: inherit; object-fit: contain; }
.zoom img { width: max(140%, 100rem); max-width: none; max-height: none; }
.image-window p { padding: 2rem; color: #fff; text-align: center; }
@media (max-width: 38rem) {
  header { flex-wrap: wrap; padding: .5rem .75rem; gap: .4rem; }
  header div { flex-basis: 100%; }
  button { flex: 1; font-size: .92rem; }
  .image-window { max-height: calc(96dvh - 7.5rem); }
}
</style>
